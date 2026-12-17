"use client";

// Raise chat, shared by students (/student/tutor) and teachers (/teacher/raise). Both keep their chats
// in tutor_sessions under their own uid (the field is named studentId for history; the rules only
// check it is the caller). RAISE_VARIANTS holds what differs: endpoint, copy, starters, modes.
import { authenticatedFetch } from "@/lib/authenticated-fetch";

import * as React from "react";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { useAuth } from "@/contexts/auth-context";
import { JoinClassForm } from "@/components/student/join-class-form";
import { ChatApp } from "@/components/agents/chat-app";
import {
  AnimatedSidebar,
  AnimatedSidebarContent,
  AnimatedSidebarGroup,
  AnimatedSidebarGroupContent,
  AnimatedSidebarGroupLabel,
  AnimatedSidebarInset,
  AnimatedSidebarMenu,
  AnimatedSidebarMenuButton,
  AnimatedSidebarMenuItem,
  AnimatedSidebarRail,
  AnimatedSidebarTrigger,
  useAnimatedSidebar,
} from "@/components/motion/animated-sidebar";
import { ChatContainerContent, ChatContainerRoot } from "@/components/prompt-kit/chat-container";
import {
  Message as PromptMessage,
  MessageAction,
  MessageActions,
  MessageContent,
} from "@/components/prompt-kit/message";
import { ScrollButton } from "@/components/prompt-kit/scroll-button";
import {
  MESSAGE_POP_UP,
  RAISE_RISE,
  RAISE_RISE_REDUCED,
  RaiseAvatar,
  RaiseComposer,
  RaiseContourBackdrop,
  RaiseFollowUpPills,
  RaiseModePill,
  RaiseStarterPill,
  RaiseThinking,
  RaiseUserBubble,
} from "@/components/raise/raise-primitives";
import { EASE_OUT } from "@/lib/ease";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { RaiseImpactNote } from "@/components/student/raise-impact-note";
import { RaiseImpactNotice } from "@/components/raise/raise-impact-notice";
import { hideOpenDiagramBlock } from "@/lib/diagram/blocks";
import { cn } from "@/lib/utils";
import { Organization } from "@/lib/types";
import { db } from "@/lib/firebase";
import {
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  collection,
  query,
  where,
  deleteDoc,
  addDoc,
} from "firebase/firestore";
import { toast } from "@/lib/toast";
import {
  Activity,
  FileQuestion,
  ListChecks,
  Edit2,
  LineChart,
  MessageSquare,
  MessageSquarePlus,
  Move,
  PanelLeft,
  Search,
  Trash2,
  Triangle,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { CheckIcon as AnimatedCheck } from "@animateicons/react/lucide/check-icon";
import { EllipsisIcon as AnimatedEllipsis } from "@animateicons/react/lucide/ellipsis-icon";
import { PencilIcon as AnimatedPencil } from "@animateicons/react/lucide/pencil-icon";
import { TrashIcon as AnimatedTrash } from "@animateicons/react/lucide/trash-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";

// Typewriter effect for fresh assistant responses
// The reveal takes a set time, not a set speed: about 2.5 ms a character, between 0.4 s and 1.5 s.
// (It used to add one character every 8 ms and re-render the markdown each time, so a long reply
// took a minute or more.)
function revealMs(length: number): number {
  return Math.min(1500, Math.max(400, length * 2.5));
}

function Typewriter({ text, onDone }: { text: string; onDone?: () => void }) {
  const [displayed, setDisplayed] = useState("");
  // The parent passes a new onDone on every render; keep it in a ref so a re-render (a save landing,
  // the session list updating) does not restart the reveal from the start.
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!text) return;
    const duration = revealMs(text.length);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplayed(text.slice(0, Math.ceil(progress * text.length)));
      if (progress < 1) frame = requestAnimationFrame(step);
      else onDoneRef.current?.();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [text]);

  // A diagram appears whole once its block has finished typing.
  return <MarkdownRenderer>{hideOpenDiagramBlock(displayed)}</MarkdownRenderer>;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  type?: "concept" | "problem";
}

interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

function groupSessionsByPeriod(sessions: ChatSession[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOf7Days = startOfToday - 6 * 86400000;
  const startOf30Days = startOfToday - 29 * 86400000;

  const groups: { period: string; conversations: ChatSession[] }[] = [
    { period: "Today", conversations: [] },
    { period: "Yesterday", conversations: [] },
    { period: "Last 7 days", conversations: [] },
    { period: "Last 30 days", conversations: [] },
    { period: "Older", conversations: [] },
  ];

  sessions.forEach((session) => {
    const time = session.updatedAt || session.createdAt || 0;
    if (time >= startOfToday) {
      groups[0].conversations.push(session);
    } else if (time >= startOfYesterday) {
      groups[1].conversations.push(session);
    } else if (time >= startOf7Days) {
      groups[2].conversations.push(session);
    } else if (time >= startOf30Days) {
      groups[3].conversations.push(session);
    } else {
      groups[4].conversations.push(session);
    }
  });

  return groups.filter((g) => g.conversations.length > 0);
}

// Each example asks for something Raise can draw (a graph, the forces on an object, a setup), so a
// first reply shows a diagram and not only text. They use Concept mode: in Problem mode Raise asks
// the student to draw their own free-body diagram.
const STARTER_PROMPTS = [
  {
    tag: "Motion graph",
    icon: LineChart,
    prompt:
      "Show me a velocity–time graph for a ball thrown straight up, and explain what the slope and the area tell me.",
  },
  {
    tag: "Forces",
    icon: Move,
    prompt: "Draw the forces on a box sliding down a rough 30° ramp and explain each one.",
  },
  {
    tag: "Setup",
    icon: Triangle,
    prompt:
      "Sketch a cart on a table tied over a pulley to a hanging mass, and explain why they share one acceleration.",
  },
  {
    tag: "Oscillation",
    icon: Activity,
    prompt:
      "Graph position against time for a mass on a spring and show where amplitude and period appear on it.",
  },
];

const FOLLOW_UPS = [
  "Can you show that as a diagram?",
  "Give me a worked example.",
  "Quiz me on this.",
];

// Teachers get full answers, so the starters are lesson-prep jobs; two still ask for a diagram.
const TEACHER_STARTERS = [
  {
    tag: "Practice set",
    icon: FileQuestion,
    prompt: "Write 3 AP Physics 1 problems on projectile motion, easy to hard, with an answer key.",
  },
  {
    tag: "Motion graph",
    icon: LineChart,
    prompt:
      "Draw a velocity–time graph for a ball thrown straight up and caught at the same height.",
  },
  {
    tag: "Forces",
    icon: Move,
    prompt:
      "Draw a free-body diagram for a block sliding down a rough 30° incline, and solve for its acceleration.",
  },
  {
    tag: "Misconceptions",
    icon: ListChecks,
    prompt:
      "What misconceptions do students usually have about Newton's third law, and how do I address each?",
  },
];

const TEACHER_FOLLOW_UPS = [
  "Make it harder.",
  "Write 3 more like this.",
  "Turn this into a short quiz.",
];

export type RaiseVariant = "student" | "teacher";

const RAISE_VARIANTS = {
  student: {
    endpoint: "/api/student/tutor",
    home: "/student",
    badge: "Physics tutor",
    modes: true,
    starters: STARTER_PROMPTS,
    followUps: FOLLOW_UPS,
    heading: (name?: string) =>
      name ? `Hi ${name}, what are you stuck on?` : "What are you stuck on?",
    intro:
      "Raise is constrained specifically to protect human reasoning — it explains, draws diagrams, and gives hints, but refuses to think for you.",
    placeholder: "Ask about a physics concept…",
  },
  teacher: {
    endpoint: "/api/teacher/raise",
    home: "/teacher",
    badge: "Lesson prep",
    modes: false,
    starters: TEACHER_STARTERS,
    followUps: TEACHER_FOLLOW_UPS,
    heading: (name?: string) =>
      name ? `Hi ${name}, what are you preparing?` : "What are you preparing?",
    intro:
      "Reasoning belongs to the student and teacher. Draft practice sets, answer keys, rubrics, and diagrams here — students still see Raise constrained to hints only.",
    placeholder: "Ask for a practice set, a worked solution, a diagram…",
  },
};

/** A short chat title from the student's first question, cut at a word. */
function titleFromQuestion(question: string): string {
  const text = question.replace(/\s+/g, " ").trim();
  if (text.length <= 42) return text || "New chat";
  const cut = text.slice(0, 42);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : 42)}…`;
}

const MODES = [
  { value: "concept" as const, label: "Concept", hint: "Explain an idea" },
  { value: "problem" as const, label: "Problem", hint: "Work through a problem with hints" },
] as const;

/** Inside <ChatApp>, binds Cmd+K to open the sidebar + search box. */
function RaiseSidebarBridge({
  onSearchShortcut,
  openRef,
}: {
  onSearchShortcut: () => void;
  openRef: React.MutableRefObject<() => void>;
}) {
  const { setOpen, setOpenMobile, isMobile } = useAnimatedSidebar();
  useEffect(() => {
    openRef.current = () => {
      if (isMobile) setOpenMobile(true);
      else setOpen(true);
    };
  }, [isMobile, openRef, setOpen, setOpenMobile]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openRef.current();
        onSearchShortcut();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSearchShortcut, openRef]);

  return null;
}

export function RaiseChat({ variant }: { variant: RaiseVariant }) {
  const cfg = RAISE_VARIANTS[variant];
  const router = useRouter();
  const { user, profile } = useAuth();
  const reducedMotion = useReducedMotion();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const openedNewest = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"concept" | "problem">("concept");
  const [typingId, setTypingId] = useState<string | null>(null);

  // Sidebar search state (open/close is managed by beUI's ChatApp / AnimatedSidebar)
  const openSidebarRef = useRef<() => void>(() => {});
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [showSearchInput, setShowSearchInput] = useState(false);

  // Rename modal / inline state
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState("");

  // Delete modal state
  const [sessionToDelete, setSessionToDelete] = useState<ChatSession | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<{ stop: () => void; start: () => void } | null>(null);

  // Plan check & usage state
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const [orgData, setOrgData] = useState<Organization | null>(null);

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll when messages change or loading
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, isLoading]);

  // Plan verification
  useEffect(() => {
    async function checkPlan() {
      const studentProfile = profile as (typeof profile & { teacherId?: string }) | null;
      let organizationId = studentProfile?.organizationId;

      if (!organizationId && studentProfile?.teacherId) {
        try {
          const teacherDoc = await getDoc(doc(db, "users", studentProfile.teacherId));
          if (teacherDoc.exists()) {
            organizationId = teacherDoc.data()?.organizationId;
          }
        } catch (e) {
          console.error("Error fetching teacher org", e);
        }
      }

      if (!organizationId) return;

      try {
        const orgSnap = await getDoc(doc(db, "organizations", organizationId));
        if (orgSnap.exists()) {
          const data = orgSnap.data() as Organization;
          setOrgData(data);
        }
      } catch (e) {
        console.error("Error checking plan:", e);
      }
    }
    if (profile) checkPlan();
  }, [profile]);

  // Load all sessions from Firestore
  useEffect(() => {
    if (!user || user.uid === "loading") return;

    const sessionsRef = collection(db, "tutor_sessions");
    const q = query(sessionsRef, where("studentId", "==", user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const loaded: ChatSession[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title || "Untitled Chat",
            messages: data.messages || [],
            createdAt:
              data.createdAt?.toMillis?.() ??
              (data.createdAt?.seconds ? data.createdAt.seconds * 1000 : 0),
            updatedAt:
              data.updatedAt?.toMillis?.() ??
              (data.updatedAt?.seconds ? data.updatedAt.seconds * 1000 : 0),
          };
        });

        loaded.sort((a, b) => b.updatedAt - a.updatedAt);
        setSessions(loaded);

        // Open the newest conversation once, when the page loads. Later changes to the list (a
        // delete, a rename, a save from another tab) must not pull the student out of New Chat.
        if (!openedNewest.current) {
          openedNewest.current = true;
          setActiveSessionId((curr) => curr ?? loaded[0]?.id ?? null);
        }
      },
      (error) => {
        console.error("Sessions listener error:", error);
      },
    );

    return () => unsubscribe();
  }, [user]);

  // Load active session messages from Firestore
  useEffect(() => {
    // Every place that clears the active session also clears the messages.
    if (!user || !activeSessionId) return;

    const sessionRef = doc(db, "tutor_sessions", activeSessionId);
    const unsubscribe = onSnapshot(
      sessionRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setMessages(data.messages || []);
        }
      },
      (error) => {
        console.error("Active session listener error:", error);
      },
    );

    return () => unsubscribe();
  }, [user, activeSessionId]);

  // Switch session
  const switchSession = useCallback((session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    setRateLimitError(null);
    setTypingId(null);
  }, []);

  // Create new session
  const createNewSession = useCallback(async () => {
    setActiveSessionId(null);
    setMessages([]);
    setPrompt("");
    setRateLimitError(null);
    setTypingId(null);
  }, []);

  // Delete chat session
  const handleDeleteSession = useCallback(
    async (session: ChatSession) => {
      if (!user) return;
      try {
        await deleteDoc(doc(db, "tutor_sessions", session.id));
        toast.success(`Deleted "${session.title}"`);

        if (activeSessionId === session.id) {
          const remaining = sessions.filter((s) => s.id !== session.id);
          if (remaining.length > 0) {
            setActiveSessionId(remaining[0].id);
            setMessages(remaining[0].messages);
          } else {
            setActiveSessionId(null);
            setMessages([]);
          }
        }
      } catch (err) {
        console.error("Delete session error:", err);
        toast.error("Failed to delete chat");
      }
    },
    [user, activeSessionId, sessions],
  );

  // Rename session
  const handleRename = useCallback(
    async (sessionId: string, newTitle: string) => {
      if (!user || !newTitle.trim()) {
        setEditingTitleId(null);
        return;
      }
      try {
        await updateDoc(doc(db, "tutor_sessions", sessionId), {
          title: newTitle.trim(),
          updatedAt: serverTimestamp(),
        });
        setEditingTitleId(null);
        toast.success("Chat renamed");
      } catch (e) {
        console.error("Rename error:", e);
        toast.error("Failed to rename chat");
      }
    },
    [user],
  );

  // Delete single message
  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      const updated = messages.filter((m) => m.id !== messageId);
      setMessages(updated);

      if (activeSessionId) {
        try {
          await updateDoc(doc(db, "tutor_sessions", activeSessionId), {
            messages: updated,
            updatedAt: serverTimestamp(),
          });
          toast.success("Message deleted");
        } catch (e) {
          console.error("Error deleting message:", e);
          toast.error("Failed to delete message from history");
        }
      }
    },
    [messages, activeSessionId],
  );

  // Edit / Reprompt user message
  const handleEditMessage = useCallback((content: string) => {
    setPrompt(content);
  }, []);

  // Keyboard shortcut: Cmd+N / Ctrl+N for new chat (Cmd+B is built into AnimatedSidebar; Cmd+K is in RaiseSidebarBridge)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        createNewSession();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createNewSession]);

  // Voice recording toggle
  const toggleVoiceRecording = useCallback(() => {
    if (typeof window === "undefined") return;

    const windowWithSpeech = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onstart: () => void;
        onresult: (event: {
          results: { [key: number]: { [key: number]: { transcript: string } } };
        }) => void;
        onerror: (event: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onstart: () => void;
        onresult: (event: {
          results: { [key: number]: { [key: number]: { transcript: string } } };
        }) => void;
        onerror: (event: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRecognitionClass =
      windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      toast.error("Voice input is not supported by your browser");
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsRecording(true);
        toast.info("Listening... Speak your physics question");
      };

      recognition.onresult = (event: {
        results: { [key: number]: { [key: number]: { transcript: string } } };
      }) => {
        const transcript = event.results[0]?.[0]?.transcript;
        if (transcript) {
          setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onerror = (event: { error: string }) => {
        console.error("Speech recognition error:", event.error);
        setIsRecording(false);
        toast.error("Voice recognition failed. Please try typing.");
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Voice start error:", err);
      setIsRecording(false);
      toast.error("Could not start voice input");
    }
  }, [isRecording]);

  // Submit chat prompt
  const handleSubmit = async (textToSubmit?: string) => {
    const inputContent = (textToSubmit || prompt).trim();
    if (!inputContent || isLoading) return;

    setRateLimitError(null);

    if (!user || user.uid === "loading") {
      toast.error("Please wait... loading user profile");
      return;
    }

    setPrompt("");
    setIsLoading(true);

    const newUserMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: inputContent,
      type: mode,
    };

    // Create session in Firestore if none active. It starts with the question in it: the session
    // listener replaces the messages with the saved ones, and an empty list would hide the question
    // until the reply arrives.
    let sessionId = activeSessionId;
    const createdForThisMessage = !sessionId;
    if (!sessionId) {
      try {
        const newRef = await addDoc(collection(db, "tutor_sessions"), {
          studentId: user.uid,
          title: inputContent.slice(0, 35) || "New Physics Chat",
          messages: [newUserMessage],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        sessionId = newRef.id;
        setActiveSessionId(sessionId);
      } catch (err) {
        console.error("Error creating session:", err);
        toast.error("Failed to initialize conversation");
        setIsLoading(false);
        return;
      }
    }

    const updatedMessages = [...messages, newUserMessage];
    setMessages(updatedMessages);

    try {
      const chatHistory = messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      const res = await authenticatedFetch(cfg.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          variant === "student"
            ? { message: inputContent, userId: user.uid, role: "student", mode, chatHistory }
            : { message: inputContent, userId: user.uid, chatHistory },
        ),
      });

      const data = await res.json();
      // A plain 500 says only "Internal server error"; the generic text below reads better. Other
      // statuses (budget limits, 502/503 "please try again") carry a message meant for students.
      if (!res.ok) throw new Error(res.status === 500 ? "" : data.error || "");

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.response,
        type: mode,
      };

      const finalMessages = [...updatedMessages, assistantMessage];
      setMessages(finalMessages);
      setTypingId(assistantMessage.id);

      // Title the chat after its first question. (The title endpoint is a placeholder that answers
      // "Physics conversation" for everything, which made every chat in the list look the same.)
      const newTitle = finalMessages.length === 2 ? titleFromQuestion(inputContent) : undefined;

      if (sessionId) {
        await updateDoc(doc(db, "tutor_sessions", sessionId), {
          messages: finalMessages,
          updatedAt: serverTimestamp(),
          ...(newTitle ? { title: newTitle } : {}),
        });
      }
    } catch (error: unknown) {
      console.error("Error getting response:", error);
      // Server errors carry a friendly message (budget, 502/503 "please try again"); network and JSON
      // failures do not, so they get the generic text.
      const errMessage =
        error instanceof Error &&
        !(error instanceof TypeError) &&
        !(error instanceof SyntaxError) &&
        error.message
          ? error.message
          : "Sorry, I encountered an error answering your question. Please try again.";

      // A failed turn is never stored as an assistant message (RT-17, F-003): drop it from the chat, give the
      // text back to the input so the student can resend, and show the error in the banner instead.
      setMessages(messages);
      setTypingId(null);
      setPrompt(inputContent);
      setRateLimitError(errMessage);
      // A conversation created just for this message would stay in the list with nothing in it.
      if (createdForThisMessage && sessionId) {
        setActiveSessionId(null);
        deleteDoc(doc(db, "tutor_sessions", sessionId)).catch((e) =>
          console.error("Could not remove the empty conversation:", e),
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Filtered sessions for sidebar
  const filteredSessions = useMemo(() => {
    if (!sidebarSearch.trim()) return sessions;
    const queryStr = sidebarSearch.toLowerCase();
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(queryStr) ||
        s.messages.some((m) => m.content.toLowerCase().includes(queryStr)),
    );
  }, [sessions, sidebarSearch]);

  // Grouped history
  const groupedSessions = useMemo(
    () => groupSessionsByPeriod(filteredSessions),
    [filteredSessions],
  );

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  // Not in a class yet: the API would refuse the first message, so say so before they type one.
  if (variant === "student" && profile && !profile.organizationId && !profile.teacherId) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-background p-4">
        <Card className="w-full max-w-md shadow-none">
          <CardContent className="space-y-4 pt-8 pb-8">
            <div className="space-y-2">
              <CardTitle className="text-xl font-semibold tracking-tight">
                Raise opens once you’re in a class
              </CardTitle>
              <CardDescription className="leading-relaxed">
                Raise is the tutor that gives hints on your class’s work. Enter the class code from
                your teacher and it will be ready here.
              </CardDescription>
            </div>
            <JoinClassForm />
          </CardContent>
        </Card>
      </div>
    );
  }

  // The counter is per calendar month; one left over from an earlier month counts as zero.
  const usageProfile = profile as
    (typeof profile & { tutorUsageCurrent?: number; usageMonth?: string }) | null;
  const usageIsCurrent =
    !usageProfile?.usageMonth || usageProfile.usageMonth === new Date().toISOString().slice(0, 7);
  const tutorUsage = usageIsCurrent ? usageProfile?.tutorUsageCurrent || 0 : 0;
  const tutorLimit = orgData?.aiTutorLimitPerStudent ?? 0;
  const firstName = profile?.displayName?.split(" ")[0];
  const riseVariant = reducedMotion ? RAISE_RISE_REDUCED : RAISE_RISE;

  const usageMeter = (
    <div className="mt-2 flex items-center justify-between gap-3 px-2 text-[11px] text-muted-foreground">
      {variant === "teacher" ? (
        <span>Uses your department&apos;s AI budget</span>
      ) : tutorLimit > 0 ? (
        <div
          className="flex items-center gap-2"
          title="Your teacher's department sets this monthly allowance"
        >
          <div
            role="progressbar"
            aria-label="Raise messages used this month"
            aria-valuemin={0}
            aria-valuemax={tutorLimit}
            aria-valuenow={Math.min(tutorUsage, tutorLimit)}
            className="h-1.5 w-24 overflow-hidden rounded-full bg-muted"
          >
            <motion.div
              className={cn(
                "h-full rounded-full",
                tutorUsage / tutorLimit > 0.8 ? "bg-amber-500" : "bg-primary",
              )}
              initial={false}
              animate={{ width: `${Math.min(100, (tutorUsage / tutorLimit) * 100)}%` }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            />
          </div>
          <span>
            <span className="font-medium tabular-nums text-foreground">
              {tutorUsage} of {tutorLimit}
            </span>{" "}
            messages used this month
          </span>
        </div>
      ) : (
        <span>
          <span className="font-medium tabular-nums text-foreground">{tutorUsage}</span>{" "}
          {tutorUsage === 1 ? "message" : "messages"} used this month
        </span>
      )}
      <span className="hidden sm:inline opacity-75">
        Enter to send · Shift + Enter for a new line
      </span>
    </div>
  );

  const composer = (
    <RaiseComposer
      value={prompt}
      onValueChange={setPrompt}
      onSubmit={() => handleSubmit()}
      isLoading={isLoading}
      placeholder={
        !cfg.modes || mode === "concept"
          ? cfg.placeholder
          : "Describe the problem and what you’ve tried…"
      }
      leftSlot={
        cfg.modes ? <RaiseModePill options={MODES} value={mode} onChange={setMode} /> : undefined
      }
      isRecording={isRecording}
      onToggleVoice={toggleVoiceRecording}
    />
  );

  const rateLimitBanner = (
    <AnimatePresence>
      {rateLimitError && (
        <motion.div
          key="rate-limit-banner"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="mx-auto w-full max-w-3xl shrink-0 px-4 py-2"
        >
          <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-xs text-destructive">
            <span>{rateLimitError}</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 rounded-md px-2 text-xs text-destructive hover:bg-destructive/15 cursor-pointer"
              onClick={() => setRateLimitError(null)}
            >
              Dismiss
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const showWelcome = messages.length === 0 && !isLoading;

  return (
    <MotionConfig reducedMotion="user">
      <ChatApp
        sidebarWidth="17rem"
        className="flex min-h-0 flex-1 rounded-none border-0 bg-background text-foreground"
      >
        <RaiseSidebarBridge
          openRef={openSidebarRef}
          onSearchShortcut={() => setShowSearchInput(true)}
        />
        <RaiseImpactNotice context={variant} />

        {/* ========================================================================= */}
        {/* SIDEBAR: beUI AnimatedSidebar (exact same chrome as AppSidebar)           */}
        {/* ========================================================================= */}
        <AnimatedSidebar
          ariaLabel="Chat history"
          collapsible="offcanvas"
          className="min-h-0"
          panelClassName="h-full bg-background"
        >
          <AnimatedSidebarContent className="gap-4 overflow-hidden px-2 py-3">
            {/* Top Actions: New chat & Search */}
            <AnimatedSidebarGroup className="shrink-0 px-1 py-0">
              <AnimatedSidebarGroupContent>
                <AnimatedSidebarMenu className="gap-0.5">
                  <AnimatedSidebarMenuItem>
                    <AnimatedSidebarMenuButton
                      icon={<MessageSquarePlus className="size-4 text-primary" />}
                      onSelect={createNewSession}
                      className="cursor-pointer font-medium"
                    >
                      New chat
                    </AnimatedSidebarMenuButton>
                  </AnimatedSidebarMenuItem>
                  <AnimatedSidebarMenuItem>
                    <AnimatedSidebarMenuButton
                      icon={<Search className="size-4" />}
                      isActive={showSearchInput}
                      closeOnSelect={false}
                      onSelect={() => setShowSearchInput((v) => !v)}
                      className="cursor-pointer font-normal"
                    >
                      Search
                    </AnimatedSidebarMenuButton>
                  </AnimatedSidebarMenuItem>
                </AnimatedSidebarMenu>

                <AnimatePresence initial={false}>
                  {showSearchInput && (
                    <motion.div
                      key="sidebar-search"
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="relative flex items-center pt-2 px-1">
                        <Search className="absolute left-3.5 size-3.5 text-muted-foreground pointer-events-none" />
                        <Input
                          placeholder="Search chats…"
                          value={sidebarSearch}
                          onChange={(e) => setSidebarSearch(e.target.value)}
                          className="h-8 pl-8 pr-7 text-xs rounded-lg border-border/80 bg-background shadow-none focus-visible:ring-1 focus-visible:ring-foreground/20"
                          autoFocus
                        />
                        {sidebarSearch && (
                          <button
                            type="button"
                            aria-label="Clear search"
                            className="absolute right-3 text-muted-foreground hover:text-foreground cursor-pointer"
                            onClick={() => setSidebarSearch("")}
                          >
                            <ClickIcon icon={AnimatedX} className="size-3" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>

            {/* Conversation History */}
            <AnimatedSidebarGroup className="min-h-0 flex-1 px-1 py-0">
              <AnimatedSidebarGroupContent className="relative min-h-0 flex-1 overflow-hidden">
                <div className="h-full overflow-y-auto overscroll-contain pb-8 space-y-3 [overflow-anchor:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {groupedSessions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                      <MessageSquare className="size-5 text-muted-foreground/35 mb-2 stroke-[1.5]" />
                      <p className="text-xs font-medium text-muted-foreground">
                        {sidebarSearch ? "No matching chats" : "No chats yet"}
                      </p>
                      <p className="text-[11px] text-muted-foreground/65 mt-0.5">
                        {sidebarSearch
                          ? "Try a different search"
                          : "Past conversations appear here"}
                      </p>
                    </div>
                  ) : (
                    groupedSessions.map((group) => (
                      <div key={group.period} className="space-y-0.5">
                        <AnimatedSidebarGroupLabel className="mb-0.5 h-7 px-2 text-xs font-medium normal-case tracking-normal text-muted-foreground/75">
                          {group.period}
                        </AnimatedSidebarGroupLabel>
                        <AnimatedSidebarMenu className="gap-0.5">
                          {group.conversations.map((conversation) => {
                            const isActive = conversation.id === activeSessionId;
                            const isEditing = editingTitleId === conversation.id;

                            if (isEditing) {
                              return (
                                <AnimatedSidebarMenuItem key={conversation.id}>
                                  <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1 px-1.5">
                                    <Input
                                      value={editingTitleText}
                                      onChange={(e) => setEditingTitleText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter")
                                          handleRename(conversation.id, editingTitleText);
                                        if (e.key === "Escape") setEditingTitleId(null);
                                      }}
                                      className="h-7 text-xs px-1.5 bg-transparent border-none shadow-none focus-visible:ring-0"
                                      autoFocus
                                      maxLength={50}
                                    />
                                    <Button
                                      aria-label="Save conversation title"
                                      size="icon"
                                      variant="ghost"
                                      className="size-6 rounded-md text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                                      onClick={() =>
                                        handleRename(conversation.id, editingTitleText)
                                      }
                                    >
                                      <ClickIcon icon={AnimatedCheck} className="size-3.5" />
                                    </Button>
                                    <Button
                                      aria-label="Cancel renaming"
                                      size="icon"
                                      variant="ghost"
                                      className="size-6 rounded-md text-muted-foreground hover:bg-muted cursor-pointer"
                                      onClick={() => setEditingTitleId(null)}
                                    >
                                      <ClickIcon icon={AnimatedX} className="size-3.5" />
                                    </Button>
                                  </div>
                                </AnimatedSidebarMenuItem>
                              );
                            }

                            return (
                              <AnimatedSidebarMenuItem
                                key={conversation.id}
                                className="group/item relative"
                              >
                                <AnimatedSidebarMenuButton
                                  isActive={isActive}
                                  onSelect={() => switchSession(conversation)}
                                  className={cn(
                                    "cursor-pointer pr-8 font-normal",
                                    isActive &&
                                      "font-medium text-primary dark:text-accent-foreground [&>span:first-child]:bg-primary/12",
                                  )}
                                >
                                  <span className="truncate">{conversation.title}</span>
                                </AnimatedSidebarMenuButton>

                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className={cn(
                                        "absolute right-1.5 top-1/2 -translate-y-1/2 z-10 size-6 rounded-md transition-opacity md:opacity-0 md:group-hover/item:opacity-100 md:group-focus-within/item:opacity-100 hover:bg-foreground/[0.08] cursor-pointer",
                                        isActive && "opacity-100",
                                      )}
                                      aria-label={`Options for ${conversation.title}`}
                                    >
                                      <ClickIcon icon={AnimatedEllipsis} className="size-3.5" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-36">
                                    <DropdownMenuItem
                                      className="gap-2 cursor-pointer text-xs"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingTitleId(conversation.id);
                                        setEditingTitleText(conversation.title);
                                      }}
                                    >
                                      <Edit2 className="size-3.5" /> Rename
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="gap-2 cursor-pointer text-xs text-destructive focus:text-destructive focus:bg-destructive/10"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSessionToDelete(conversation);
                                        setDeleteDialogOpen(true);
                                      }}
                                    >
                                      <Trash2 className="size-3.5" /> Delete
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </AnimatedSidebarMenuItem>
                            );
                          })}
                        </AnimatedSidebarMenu>
                      </div>
                    ))
                  )}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-background to-transparent"
                />
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>
          </AnimatedSidebarContent>
          <AnimatedSidebarRail />
        </AnimatedSidebar>

        {/* ========================================================================= */}
        {/* MAIN CHAT CONTENT AREA (beUI AnimatedSidebarInset)                        */}
        {/* ========================================================================= */}
        <AnimatedSidebarInset
          aria-label="Raise conversation"
          className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
        >
          {/* Minimal Header — matches beUI ChatApp */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <AnimatedSidebarTrigger className="cursor-pointer text-muted-foreground hover:bg-muted hover:text-foreground">
                <PanelLeft className="size-4" />
              </AnimatedSidebarTrigger>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {activeSession?.title || "New chat"}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">Raise · {cfg.badge}</p>
              </div>
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-1.5">
              <span className="hidden sm:inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                {cfg.modes ? (mode === "concept" ? "Concept" : "Problem") : cfg.badge}
              </span>
              {variant === "student" && <RaiseImpactNote linkToSustainability />}

              {activeSession && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      aria-label="Conversation options"
                    >
                      <ClickIcon icon={AnimatedEllipsis} className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer text-xs"
                      onClick={() => {
                        openSidebarRef.current();
                        setEditingTitleId(activeSession.id);
                        setEditingTitleText(activeSession.title);
                      }}
                    >
                      <Edit2 className="size-3.5" /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer text-xs text-destructive focus:text-destructive focus:bg-destructive/10"
                      onClick={() => {
                        setSessionToDelete(activeSession);
                        setDeleteDialogOpen(true);
                      }}
                    >
                      <Trash2 className="size-3.5" /> Delete Chat
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                aria-label="Back to dashboard"
                onClick={() => router.push(cfg.home)}
              >
                <ClickIcon icon={AnimatedArrowLeft} className="size-3.5" />
                <span className="hidden sm:inline">Dashboard</span>
              </Button>
            </div>
          </header>

          <AnimatePresence mode="wait" initial={false}>
            {showWelcome ? (
              <motion.div
                key="welcome"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10"
              >
                <RaiseContourBackdrop />
                <motion.div
                  key={activeSessionId ?? "new"}
                  className="relative z-10 flex w-full max-w-2xl flex-col items-center"
                  initial="hidden"
                  animate="shown"
                  variants={{
                    shown: { transition: { staggerChildren: reducedMotion ? 0 : 0.04 } },
                  }}
                >
                  <motion.div
                    variants={riseVariant}
                    className="flex items-center justify-center gap-3"
                  >
                    <RaiseAvatar size="lg" />
                    <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                      {cfg.heading(firstName)}
                    </h2>
                  </motion.div>

                  <motion.p
                    variants={riseVariant}
                    className="mt-2.5 max-w-lg text-center text-sm leading-relaxed text-muted-foreground"
                  >
                    {cfg.intro}
                  </motion.p>

                  <motion.div variants={riseVariant} className="mt-7 w-full">
                    {composer}
                  </motion.div>
                  {rateLimitBanner}

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {cfg.starters.map((item) => (
                      <RaiseStarterPill
                        key={item.prompt}
                        tag={item.tag}
                        icon={item.icon}
                        prompt={item.prompt}
                        onClick={() => {
                          setMode("concept");
                          setPrompt(item.prompt);
                          handleSubmit(item.prompt);
                        }}
                      />
                    ))}
                  </div>

                  <motion.div variants={riseVariant} className="mt-5 w-full opacity-75">
                    {usageMeter}
                  </motion.div>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                key="conversation"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                {/* Scrollable messages */}
                <ChatContainerRoot
                  ref={chatContainerRef}
                  className="flex-1 min-h-0 overflow-y-auto relative w-full"
                >
                  <ChatContainerContent className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-6">
                    {messages.map((message, index) => {
                      const isAssistant = message.role === "assistant";
                      const isLastMessage = index === messages.length - 1;
                      const isTyping = isAssistant && isLastMessage && message.id === typingId;

                      return (
                        <motion.div
                          // older saved messages may have no id
                          key={message.id || `m${index}`}
                          initial={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }
                          }
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={reducedMotion ? { duration: 0.14 } : MESSAGE_POP_UP}
                        >
                          <PromptMessage
                            className={cn(
                              "flex w-full flex-col gap-2",
                              isAssistant ? "items-start" : "items-end",
                            )}
                          >
                            {isAssistant ? (
                              /* Assistant Message */
                              <div className="group flex w-full flex-col gap-1.5">
                                <div className="flex items-center gap-2">
                                  <RaiseAvatar size="sm" />
                                  <span className="text-sm font-semibold text-foreground">
                                    Raise
                                  </span>
                                </div>

                                <MessageContent
                                  className="prose dark:prose-invert max-w-none bg-transparent p-0 pl-6.5 text-[15px] leading-relaxed"
                                  markdown={!isTyping}
                                >
                                  {isTyping ? (
                                    <Typewriter
                                      text={message.content}
                                      onDone={() => setTypingId(null)}
                                    />
                                  ) : (
                                    message.content
                                  )}
                                </MessageContent>

                                {/* Assistant Actions */}
                                <MessageActions
                                  className={cn(
                                    "pl-5.5 flex gap-0.5 pt-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
                                    isLastMessage && "opacity-100",
                                  )}
                                >
                                  <MessageAction tooltip="Copy message">
                                    <CopyButton
                                      text={message.content}
                                      label="Copy message"
                                      iconOnly
                                      iconClassName="size-3.5"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                                    />
                                  </MessageAction>

                                  <MessageAction tooltip="Delete message">
                                    <Button
                                      aria-label="Delete message"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 rounded-md text-muted-foreground hover:text-destructive cursor-pointer"
                                      onClick={() => handleDeleteMessage(message.id)}
                                    >
                                      <ClickIcon icon={AnimatedTrash} className="size-3.5" />
                                    </Button>
                                  </MessageAction>
                                </MessageActions>
                              </div>
                            ) : (
                              /* User Message */
                              <div className="group flex flex-col items-end gap-1 max-w-[85%] sm:max-w-[75%]">
                                <RaiseUserBubble>{message.content}</RaiseUserBubble>

                                {/* User Actions */}
                                <MessageActions className="flex gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 pr-0.5">
                                  <MessageAction tooltip="Edit prompt">
                                    <Button
                                      aria-label="Edit message"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                                      onClick={() => handleEditMessage(message.content)}
                                    >
                                      <ClickIcon icon={AnimatedPencil} className="size-3.5" />
                                    </Button>
                                  </MessageAction>

                                  <MessageAction tooltip="Copy text">
                                    <CopyButton
                                      text={message.content}
                                      label="Copy message"
                                      iconOnly
                                      iconClassName="size-3.5"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                                    />
                                  </MessageAction>

                                  <MessageAction tooltip="Delete prompt">
                                    <Button
                                      aria-label="Delete message"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 rounded-md text-muted-foreground hover:text-destructive cursor-pointer"
                                      onClick={() => handleDeleteMessage(message.id)}
                                    >
                                      <ClickIcon icon={AnimatedTrash} className="size-3.5" />
                                    </Button>
                                  </MessageAction>
                                </MessageActions>
                              </div>
                            )}
                          </PromptMessage>
                        </motion.div>
                      );
                    })}

                    <AnimatePresence>
                      {isLoading && <RaiseThinking key="thinking" />}
                    </AnimatePresence>

                    {/* Quick replies once Raise has finished answering */}
                    {!isLoading &&
                      !typingId &&
                      messages.length > 0 &&
                      messages[messages.length - 1].role === "assistant" && (
                        <RaiseFollowUpPills
                          items={cfg.followUps}
                          onSelect={(text) => handleSubmit(text)}
                          className="pl-6.5"
                        />
                      )}

                    <div ref={messagesEndRef} />
                  </ChatContainerContent>

                  {/* Floating Scroll to Bottom Button */}
                  <div className="sticky bottom-4 right-4 flex justify-end px-6 pointer-events-none">
                    <div className="pointer-events-auto">
                      <ScrollButton containerRef={chatContainerRef} />
                    </div>
                  </div>
                </ChatContainerRoot>

                {rateLimitBanner}

                {/* Clean Composer Dock (beUI ChatApp) */}
                <div className="shrink-0 border-t border-border bg-background p-3">
                  <div className="mx-auto max-w-3xl">
                    {composer}
                    {usageMeter}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </AnimatedSidebarInset>

        {/* ========================================================================= */}
        {/* CONFIRM DELETE DIALOG                                                     */}
        {/* ========================================================================= */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle className="text-base">Delete Conversation</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Are you sure you want to delete &quot;{sessionToDelete?.title}&quot;? This action
                cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => setDeleteDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  if (sessionToDelete) {
                    handleDeleteSession(sessionToDelete);
                  }
                  setDeleteDialogOpen(false);
                  setSessionToDelete(null);
                }}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </ChatApp>
    </MotionConfig>
  );
}
