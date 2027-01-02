"use client";

import { RouteLoading } from "@/components/route-loading";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { defaultNotebookId } from "@/lib/notebook-ids";

import * as React from "react";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useStudentAi } from "@/contexts/student-ai-context";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/firebase";
import type { Organization } from "@/lib/types";
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  updateDoc,
  serverTimestamp,
  type Timestamp,
  collection,
  query,
  where,
  deleteDoc,
} from "firebase/firestore";
import { WorkspaceHeader } from "@/components/ui/workspace";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { RaiseLogo } from "@/components/ui/raise-logo";
import { saveState, StatefulButton, useSavedFlash } from "@/components/ui/stateful-button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import {
  PenLine,
  Trash2,
  BookMarked,
  Lock,
  Crown,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Download,
  Copy,
  Check,
  FileText,
  MoreHorizontal,
  Plus,
  ListPlus,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { EllipsisVerticalIcon as AnimatedEllipsisVertical } from "@animateicons/react/lucide/ellipsis-vertical-icon";
import { EyeIcon as AnimatedEye } from "@animateicons/react/lucide/eye-icon";
import { Maximize2Icon as AnimatedMaximize2 } from "@animateicons/react/lucide/maximize-2-icon";
import { Minimize2Icon as AnimatedMinimize2 } from "@animateicons/react/lucide/minimize-2-icon";
import { PlusIcon as AnimatedPlus } from "@animateicons/react/lucide/plus-icon";
import { RotateCcwIcon as AnimatedRotateCcw } from "@animateicons/react/lucide/rotate-ccw-icon";
import { SaveIcon as AnimatedSave } from "@animateicons/react/lucide/save-icon";
import { SendIcon as AnimatedSend } from "@animateicons/react/lucide/send-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { ZoomInIcon as AnimatedZoomIn } from "@animateicons/react/lucide/zoom-in-icon";
import { ZoomOutIcon as AnimatedZoomOut } from "@animateicons/react/lucide/zoom-out-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RaiseImpactNote } from "@/components/student/raise-impact-note";

interface Notebook {
  id: string;
  title: string;
  content: string;
  studentId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

interface Message {
  role: "user" | "assistant";
  content: string;
}

const RichTextEditor = dynamic(
  () => import("@/components/rich-text-editor").then((mod) => mod.RichTextEditor),
  {
    ssr: false,
    loading: () => <RouteLoading layout="reader" label="Loading editor…" />,
  },
);

const STUDY_TEMPLATES: { id: string; label: string; description: string; body: string }[] = [
  {
    id: "lecture",
    label: "Lecture Notes",
    description: "Topic, key concepts, examples & summary",
    body: `# Lecture Topic\n\n**Date:** ${new Date().toLocaleDateString()}\n\n## Key Concepts\n- Main concept or definition\n- Supporting detail\n\n## Examples & Formulas\n- Example problem or equation\n\n## Questions to Follow Up\n- Question to ask in class\n\n## Summary\nWrite a 2–3 sentence takeaway here.`,
  },
  {
    id: "cornell",
    label: "Cornell Notes",
    description: "Cues, detailed notes & bottom recap",
    body: `# Cornell Notes\n\n## Cues & Key Questions\n- What is the main idea?\n- How does this connect to prior topics?\n\n## Detailed Notes\n- Key point 1\n- Key point 2\n\n## Summary\nSummarize the big picture in your own words.`,
  },
  {
    id: "problem-set",
    label: "Lab / Problem Set",
    description: "Objective, equations, steps & takeaways",
    body: `# Problem Set / Lab\n\n## Objective\nState what you are solving or testing.\n\n## Given & Formulas\n- Known values and equations\n\n## Work & Observations\n1. First step or observation\n2. Second step or calculation\n\n## Takeaways\n- Common mistake to avoid`,
  },
  {
    id: "exam-review",
    label: "Exam Study Guide",
    description: "Core topics, common pitfalls & checklist",
    body: `# Exam Study Guide\n\n## Must-Know Topics\n- Topic 1\n- Topic 2\n\n## Key Definitions & Equations\n- Term or formula\n\n## Common Pitfalls\n- Watch out for units and sign errors\n\n## Practice Checklist\n- Review lecture notes\n- Redo missed homework problems\n- Self-quiz without notes`,
  },
];

const QUICK_PROMPTS = [
  { label: "Summarize my notes", prompt: "Can you summarize my current notes into key takeaways?" },
  { label: "Quiz me on this", prompt: "Quiz me with 3 practice questions based on my notes." },
  {
    label: "Explain key concepts",
    prompt: "Explain the most important concepts in my notes simply.",
  },
  {
    label: "Find gaps to study",
    prompt: "What gaps or follow-up questions should I study next based on these notes?",
  },
];

function countWords(text: string): number {
  const plain = text.replace(/[#*_`~>\-\[\]()]/g, " ").trim();
  if (!plain) return 0;
  return plain.split(/\s+/).length;
}

function formatUpdatedAt(ts: Timestamp | null): string {
  if (!ts) return "";
  try {
    const date = ts.toDate();
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function NotebookPage() {
  const { user } = useAuth();
  return <NotebookWorkspace key={user?.uid ?? "signed-out"} />;
}

function NotebookWorkspace() {
  const { user } = useAuth();
  // Raise help shows only where the teacher has turned Raise on for the class.
  const aiOn = useStudentAi() === true;

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("Untitled Notebook");
  const [isEditing, setIsEditing] = useState(true);
  const [editorMode, setEditorMode] = useState<"markdown" | "rich-text">("rich-text");
  const [notebookToDelete, setNotebookToDelete] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [orgData, setOrgData] = useState<Partial<Organization> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [studentUsage, setStudentUsage] = useState<number>(0);
  const [showCopilot, setShowCopilot] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  // Use onSnapshot for real-time usage tracking from the user document
  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (userSnap) => {
      if (userSnap.exists()) {
        setStudentUsage(userSnap.data().aiUsageCount || 0);
      }
    });
    return () => unsubscribe();
  }, [user]);

  const notebookAiLimit = orgData?.aiNotebookLimitPerStudent ?? 0;
  const isAiDisabled =
    ((orgData?.aiBudgetLimit ?? 0) > 0 &&
      (orgData?.aiUsageCurrent || 0) >= (orgData?.aiBudgetLimit || 0)) ||
    (notebookAiLimit > 0 && studentUsage >= (orgData?.aiNotebookLimitPerStudent || 0));

  const scrollRef = useRef<HTMLDivElement>(null);
  const helpPanelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (showCopilot && window.matchMedia("(max-width: 1279px)").matches) {
      helpPanelRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [showCopilot]);

  // Fetch List of Notebooks & Org Settings
  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    let settingUp = false;
    let listFound = false;
    const firstNotebookId = defaultNotebookId(user.uid);
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setLoading(false);
      setLoadError(
        "Your notebook is taking longer than expected to load. Check your connection and try again.",
      );
    }, 12_000);
    const unsubscribers: Array<() => void> = [];

    async function fetchOrgSettings() {
      try {
        const userDoc = await getDoc(doc(db, "users", user!.uid));
        if (cancelled) return;
        const userData = userDoc.data();
        const orgId = userData?.organizationId;

        if (orgId) {
          unsubscribers.push(
            onSnapshot(doc(db, "organizations", orgId), (orgSnap) => {
              if (cancelled) return;
              if (orgSnap.exists()) {
                const data = orgSnap.data();
                setOrgData(data);
                if (data?.notebookLimit === 0) setIsLocked(true);
              }
            }),
          );
        }
      } catch (err) {
        console.error("Access config failed:", err);
      }
    }

    fetchOrgSettings();

    const q = query(collection(db, "notebooks"), where("studentId", "==", user.uid));
    unsubscribers.push(
      onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snapshot) => {
          // A local create appears in the list before the server can authorize a direct
          // document listener. Wait for the write acknowledgement before selecting it.
          if (cancelled || snapshot.metadata.hasPendingWrites) return;
          const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Notebook);

          if (!list.length) {
            // An empty offline cache is not evidence that the student has no notebooks.
            if (snapshot.metadata.fromCache || settingUp) return;
            if (listFound) {
              listFound = false;
              setNotebooks([]);
              setActiveNotebookId(null);
            }
            settingUp = true;
            void (async () => {
              try {
                const oldSnap = await getDoc(doc(db, "notebooks", user.uid));
                if (cancelled || listFound) return;
                const oldData = oldSnap.data();
                if (oldData?.studentId) {
                  setLoading(false);
                  setLoadError("Your notebook could not be opened. Try loading it again.");
                  window.clearTimeout(timeout);
                  return;
                }
                // The rules prohibit updating createdAt. A server timestamp here makes this
                // create fail safely if a concurrent attempt has already created the stable id.
                // The legacy document (including its original timestamps) is left intact.
                await setDoc(doc(db, "notebooks", firstNotebookId), {
                  title: oldSnap.exists() ? "Initial Notebook" : "My Research Notebook",
                  content: oldData?.content || "",
                  studentId: user.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch (err) {
                if (cancelled || listFound) return;
                console.error("Notebook setup failed:", err);
                window.clearTimeout(timeout);
                setLoading(false);
                setLoadError("We could not set up your notebook. Try again.");
              } finally {
                settingUp = false;
              }
            })();
            return;
          }

          listFound = true;
          list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
          setNotebooks(list);
          setActiveNotebookId((prev) => (list.some((nb) => nb.id === prev) ? prev : list[0].id));
          window.clearTimeout(timeout);
          setLoadError(null);
          setLoading(false);
        },
        (error) => {
          if (cancelled) return;
          console.error("Snapshot error:", error);
          window.clearTimeout(timeout);
          setLoading(false);
          setLoadError("Couldn’t load your notebooks. Check your connection and try again.");
        },
      ),
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [user, loadAttempt]);

  const retryNotebooks = () => {
    setLoadError(null);
    setLoading(true);
    setLoadAttempt((attempt) => attempt + 1);
  };

  // A write can be acknowledged after more typing, especially on reconnect.
  // Only the exact edit we sent may clear the unsaved indicator and autosave timer.
  const pendingEdit = useRef<{ notebookId: string | null } | null>(null);
  const markEdited = () => {
    pendingEdit.current = { notebookId: activeNotebookId };
    setHasUnsavedChanges(true);
  };

  // Sync content and message history with active notebook
  useEffect(() => {
    if (!activeNotebookId || !user) return;

    const docRef = doc(db, "notebooks", activeNotebookId);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (pendingEdit.current?.notebookId !== activeNotebookId) {
          pendingEdit.current = null;
          setHasUnsavedChanges(false);
          setContent(data.content || "");
          setTitle(data.title || "Untitled");
          setLastSavedAt(data.updatedAt?.toDate() || null);
          if (data.messages && Array.isArray(data.messages)) {
            setMessages(data.messages);
          } else {
            setMessages([]);
          }
        }
      }
    });

    return () => unsubscribe();
  }, [activeNotebookId, user]);

  const saved = useSavedFlash(isSaving, hasUnsavedChanges);

  const saveNotebook = useCallback(async () => {
    const edit = pendingEdit.current;
    if (!user || !activeNotebookId || !hasUnsavedChanges || edit?.notebookId !== activeNotebookId)
      return;

    setIsSaving(true);
    try {
      const docRef = doc(db, "notebooks", activeNotebookId);
      await updateDoc(docRef, {
        content,
        title,
        updatedAt: serverTimestamp(),
      });
      if (pendingEdit.current !== edit) return;
      pendingEdit.current = null;
      setLastSavedAt(new Date());
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Save failed:", error);
      toast.error("Sync failed.");
    } finally {
      setIsSaving(false);
    }
  }, [user, activeNotebookId, hasUnsavedChanges, content, title]);

  // Auto-save logic
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const timeoutId = setTimeout(async () => {
      await saveNotebook();
    }, 3000);

    return () => clearTimeout(timeoutId);
  }, [hasUnsavedChanges, saveNotebook]);

  // Keyboard shortcuts: Cmd/Ctrl+S to save, Esc to exit focus view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (hasUnsavedChanges && !isSaving) {
          saveNotebook();
        }
      } else if (e.key === "Escape" && isFullScreen) {
        setIsFullScreen(false);
        setZoomLevel(100);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasUnsavedChanges, isSaving, saveNotebook, isFullScreen]);

  const createNewNotebook = async () => {
    if (!user) return;

    const limit = orgData?.notebookLimitPerStudent || 1;
    if (notebooks.length >= limit) {
      toast.error(`Allowance exceeded. Limited to ${limit} notebooks.`);
      return;
    }

    try {
      if (hasUnsavedChanges) {
        await saveNotebook();
        if (pendingEdit.current) return;
      }
      const newRef = doc(collection(db, "notebooks"));
      await setDoc(newRef, {
        title: "New Notebook",
        content: "",
        studentId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (pendingEdit.current) return;
      setContent("");
      setTitle("New Notebook");
      setMessages([]);
      setActiveNotebookId(newRef.id);
      toast.success("New notebook created.");
    } catch {
      toast.error("Notebook creation failed.");
    }
  };

  const deleteNotebook = async (id: string) => {
    if (!id || notebooks.length <= 1) {
      toast.error("At least one notebook is required.");
      return;
    }

    setNotebookToDelete(id);
  };

  const handleConfirmDelete = async () => {
    if (!notebookToDelete) return;

    try {
      await deleteDoc(doc(db, "notebooks", notebookToDelete));
      if (activeNotebookId === notebookToDelete) {
        const remaining = notebooks.filter((n) => n.id !== notebookToDelete);
        setActiveNotebookId(remaining[0]?.id || null);
      }
      toast.success("Notebook deleted.");
    } catch {
      toast.error("Deletion failed.");
    } finally {
      setNotebookToDelete(null);
    }
  };

  const handleMarkdownChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    if (val !== content) {
      setContent(val);
      markEdited();
    }
  };

  const handleRichTextChange = (md: string) => {
    if (md !== content) {
      setContent(md);
      markEdited();
    }
  };

  const applyTemplate = (templateBody: string, templateLabel: string) => {
    const nextContent = content.trim()
      ? `${content.trimEnd()}\n\n---\n\n${templateBody}`
      : templateBody;
    setContent(nextContent);
    markEdited();
    setIsEditing(true);
    toast.success(`Added ${templateLabel} template.`);
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Notes copied as Markdown.");
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleDownloadMarkdown = () => {
    const safeName = (title || "notebook")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const blob = new Blob([`# ${title || "Notebook"}\n\n${content}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeName || "notebook"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAppendAiToNotes = (aiText: string) => {
    const nextContent = content.trim()
      ? `${content.trimEnd()}\n\n---\n\n${aiText.trim()}`
      : aiText.trim();
    setContent(nextContent);
    markEdited();
    toast.success("Added to your notes.");
  };

  const handleCopyMessage = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      toast.error("Could not copy message.");
    }
  };

  const handleClearChat = async () => {
    setMessages([]);
    if (activeNotebookId) {
      try {
        await updateDoc(doc(db, "notebooks", activeNotebookId), {
          messages: [],
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal
      }
    }
  };

  const handleSendMessage = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? inputValue).trim();
    if (!text || !user || isLoading) return;

    if (isAiDisabled) {
      toast.error(
        studentUsage >= (orgData?.aiNotebookLimitPerStudent || 0) &&
          (orgData?.aiNotebookLimitPerStudent || 0) > 0
          ? "Monthly interaction limit reached. Contact your instructor to increase your quota."
          : "Network monthly AI budget reached.",
      );
      return;
    }

    const userMessage: Message = { role: "user", content: text };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    if (!overridePrompt) setInputValue("");
    setIsLoading(true);

    if (activeNotebookId) {
      updateDoc(doc(db, "notebooks", activeNotebookId), {
        messages: newMessages,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      const response = await authenticatedFetch("/api/notebook/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages,
          notebookContent: content,
          studentId: user.uid,
        }),
      });

      const data = await response.json();

      if (!response.ok || data.error || typeof data.content !== "string") {
        toast.error(data.error || "Raise help is unavailable right now. Please try again.");
        return;
      }

      setMessages((prev) => {
        const updatedMessages = [...prev, { role: "assistant" as const, content: data.content }];
        if (activeNotebookId) {
          const notebookRef = doc(db, "notebooks", activeNotebookId);
          updateDoc(notebookRef, {
            messages: updatedMessages,
            updatedAt: serverTimestamp(),
          });
        }
        return updatedMessages;
      });
    } catch {
      toast.error("Connection error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const filteredNotebooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notebooks;
    return notebooks.filter(
      (nb) =>
        (nb.title || "").toLowerCase().includes(q) || (nb.content || "").toLowerCase().includes(q),
    );
  }, [notebooks, searchQuery]);

  const wordCount = useMemo(() => countWords(content), [content]);
  const notebookLimit = orgData?.notebookLimitPerStudent || 1;

  if (isLocked) {
    return (
      <div className="flex min-h-[55dvh] flex-col items-center justify-center space-y-5 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-border bg-muted text-primary">
          <Lock className="size-7" />
        </div>
        <div className="max-w-md space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Access Restricted
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your instructor has not enabled Digital Notebook access for this class yet. Ask your
            teacher to activate it for your account.
          </p>
        </div>
        <Button variant="outline" onClick={() => window.history.back()}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  if (!activeNotebookId) {
    return (
      <div className="space-y-4">
        <WorkspaceHeader
          title="Notebook"
          description="Keep class notes, study guides, and questions in one place."
        />
        {loading ? (
          <RouteLoading layout="reader" label="Opening your notebook…" />
        ) : (
          <div
            role={loadError ? "alert" : undefined}
            className="space-y-3 rounded-2xl border border-border bg-card p-5"
          >
            <h2 className="font-semibold">
              {loadError ? "Notebook unavailable" : "Open your notebook"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {loadError ?? "Your first notebook is created automatically when you open this page."}
            </p>
            <Button onClick={retryNotebooks} variant="outline">
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 p-3 text-sm"
        >
          <span>{loadError}</span>
          <Button variant="outline" onClick={retryNotebooks}>
            Try again
          </Button>
        </div>
      )}
      {/* FULL-SCREEN FOCUS / ZEN MODE (supports both Edit and Preview) */}
      {isFullScreen && (
        <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-background text-foreground">
          <header className="z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BookMarked className="size-4" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight">
                  {title || "Untitled"}
                </h1>
                <p className="text-xs text-muted-foreground">
                  Focus mode · {wordCount} {wordCount === 1 ? "word" : "words"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Edit / Preview switch inside focus mode */}
              <div className="inline-flex items-center rounded-full border border-border bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                    isEditing
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PenLine className="size-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                    !isEditing
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <ClickIcon icon={AnimatedEye} className="size-3.5" />
                  Preview
                </button>
              </div>

              {!isEditing && (
                <div className="flex items-center rounded-full border border-border bg-muted p-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-full"
                    aria-label="Zoom out"
                    onClick={() => setZoomLevel((prev) => Math.max(70, prev - 10))}
                  >
                    <ClickIcon icon={AnimatedZoomOut} className="size-3.5" />
                  </Button>
                  <span className="min-w-[46px] text-center font-mono text-xs font-medium tabular-nums">
                    {zoomLevel}%
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-full"
                    aria-label="Zoom in"
                    onClick={() => setZoomLevel((prev) => Math.min(160, prev + 10))}
                  >
                    <ClickIcon icon={AnimatedZoomIn} className="size-3.5" />
                  </Button>
                  <div className="mx-0.5 h-3.5 w-px bg-border" />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-full"
                    aria-label="Reset zoom"
                    onClick={() => setZoomLevel(100)}
                  >
                    <ClickIcon icon={AnimatedRotateCcw} className="size-3.5" />
                  </Button>
                </div>
              )}

              <StatefulButton
                size="sm"
                onClick={saveNotebook}
                disabled={!hasUnsavedChanges || isSaving}
                state={saveState(isSaving, saved)}
                loadingText="Saving…"
                icon={<ClickIcon icon={AnimatedSave} className="size-4" />}
              >
                Save
              </StatefulButton>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsFullScreen(false);
                  setZoomLevel(100);
                }}
              >
                <ClickIcon icon={AnimatedMinimize2} className="size-3.5" />
                Exit focus
              </Button>
            </div>
          </header>

          <div className="flex-1 overflow-hidden">
            {isEditing ? (
              editorMode === "rich-text" ? (
                <RichTextEditor content={content} onChange={handleRichTextChange} />
              ) : (
                <div className="h-full w-full bg-card">
                  <textarea
                    aria-label="Markdown notes editor"
                    value={content}
                    onChange={handleMarkdownChange}
                    placeholder={
                      "# Start your notes here…\n\nUse Markdown for headings, lists, and math."
                    }
                    className="mx-auto block h-full w-full max-w-3xl resize-none border-0 bg-transparent px-6 py-8 font-mono text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:outline-none sm:px-10"
                  />
                </div>
              )
            ) : (
              <div className="h-full overflow-y-auto px-6 py-10 sm:px-10">
                <div
                  className="mx-auto max-w-3xl origin-top transition-transform duration-200"
                  style={{
                    transform: `scale(${zoomLevel / 100})`,
                  }}
                >
                  <MarkdownRenderer className="prose-base pb-32">
                    {content || "*Start typing to capture your class notes.*"}
                  </MarkdownRenderer>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <WorkspaceHeader
        title="Notebook"
        description="Keep class notes, study guides, and questions in one place."
      >
        {/* Mode segmented control */}
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex items-center rounded-full border border-border bg-muted p-0.5"
        >
          <button
            type="button"
            aria-pressed={isEditing}
            onClick={() => setIsEditing(true)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              isEditing
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <PenLine className="size-3.5" />
            Edit
          </button>
          <button
            type="button"
            aria-pressed={!isEditing}
            onClick={() => setIsEditing(false)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              !isEditing
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ClickIcon icon={AnimatedEye} className="size-3.5" />
            Preview
          </button>
        </div>

        {isEditing && (
          <Select
            value={editorMode}
            onValueChange={(value: "rich-text" | "markdown") => setEditorMode(value)}
          >
            <SelectTrigger size="sm" aria-label="Editor format" className="h-8 rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="rich-text">Rich text</SelectItem>
              <SelectItem value="markdown">Markdown</SelectItem>
            </SelectContent>
          </Select>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsFullScreen(true)}
          title="Open distraction-free focus mode"
        >
          <ClickIcon icon={AnimatedMaximize2} className="size-3.5" />
          Focus
        </Button>

        {aiOn && (
          <Button
            variant={showCopilot ? "secondary" : "outline"}
            size="sm"
            aria-pressed={showCopilot}
            onClick={() => setShowCopilot(!showCopilot)}
          >
            <RaiseLogo size={14} className="text-primary" />
            Raise help
          </Button>
        )}

        <StatefulButton
          size="sm"
          onClick={saveNotebook}
          disabled={!hasUnsavedChanges || isSaving}
          state={saveState(isSaving, saved)}
          loadingText="Saving…"
          icon={<ClickIcon icon={AnimatedSave} className="size-4" />}
        >
          Save
        </StatefulButton>
      </WorkspaceHeader>

      {/* MAIN WORKSPACE SHELL */}
      <div
        className={cn(
          "grid overflow-hidden rounded-2xl border border-border bg-card shadow-xs lg:h-[calc(100dvh-12rem)] lg:min-h-[540px]",
          sidebarOpen
            ? aiOn && showCopilot
              ? "lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_21rem]"
              : "lg:grid-cols-[15rem_minmax(0,1fr)]"
            : aiOn && showCopilot
              ? "xl:grid-cols-[minmax(0,1fr)_21rem]"
              : "grid-cols-1",
        )}
      >
        {/* NOTEBOOKS LIBRARY SIDEBAR */}
        {sidebarOpen && (
          <section
            aria-labelledby="notebook-library"
            className="flex min-h-0 min-w-0 flex-col border-b border-border bg-muted/20 lg:border-b-0 lg:border-r"
          >
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <h2
                id="notebook-library"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                My notebooks
              </h2>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                aria-label="New notebook"
                title="New notebook"
                onClick={createNewNotebook}
              >
                <ClickIcon icon={AnimatedPlus} className="size-3.5" />
              </Button>
            </div>

            {notebooks.length > 2 && (
              <div className="border-b border-border px-2.5 py-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter notebooks…"
                    aria-label="Filter notebooks"
                    className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
            )}

            <div className="max-h-40 flex-1 overflow-y-auto p-2 lg:max-h-none">
              {filteredNotebooks.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                  {searchQuery ? "No matching notebooks." : "Your notebooks will appear here."}
                </p>
              ) : (
                <div className="space-y-1">
                  {filteredNotebooks.map((nb) => {
                    const isActive = activeNotebookId === nb.id;
                    const updatedLabel = formatUpdatedAt(nb.updatedAt);
                    return (
                      <div
                        key={nb.id}
                        className={cn(
                          "group relative flex items-center justify-between rounded-xl border px-2 py-1.5 transition-colors",
                          isActive
                            ? "border-primary/20 bg-accent text-accent-foreground shadow-2xs"
                            : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary"
                          />
                        )}
                        <div className="flex min-w-0 flex-1 items-center pl-1.5">
                          {editingTitleId === nb.id ? (
                            <input
                              autoFocus
                              aria-label="Rename notebook"
                              className="w-full border-b border-primary bg-transparent py-0.5 text-sm font-medium text-foreground outline-none"
                              defaultValue={nb.title}
                              onBlur={async (e) => {
                                const newTitle = e.target.value.trim() || "Untitled";
                                setEditingTitleId(null);
                                if (newTitle !== nb.title) {
                                  await updateDoc(doc(db, "notebooks", nb.id), { title: newTitle });
                                  if (activeNotebookId === nb.id) setTitle(newTitle);
                                }
                              }}
                              onKeyDown={async (e) => {
                                if (e.key === "Enter") {
                                  const target = e.target as HTMLInputElement;
                                  const newTitle = target.value.trim() || "Untitled";
                                  setEditingTitleId(null);
                                  if (newTitle !== nb.title) {
                                    await updateDoc(doc(db, "notebooks", nb.id), {
                                      title: newTitle,
                                    });
                                    if (activeNotebookId === nb.id) setTitle(newTitle);
                                  }
                                } else if (e.key === "Escape") {
                                  setEditingTitleId(null);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <button
                              type="button"
                              className="min-w-0 flex-1 rounded-sm py-0.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
                              aria-current={isActive ? "true" : undefined}
                              onClick={async () => {
                                if (activeNotebookId === nb.id) return;
                                if (hasUnsavedChanges) await saveNotebook();
                                if (!pendingEdit.current) setActiveNotebookId(nb.id);
                              }}
                            >
                              <div className="truncate text-sm font-medium leading-snug">
                                {nb.title || "Untitled"}
                              </div>
                              {updatedLabel && (
                                <div className="truncate text-xs text-muted-foreground">
                                  {updatedLabel}
                                </div>
                              )}
                            </button>
                          )}
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "size-7 shrink-0 transition-opacity",
                                isActive
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                              )}
                              aria-label={`Options for ${nb.title || "Untitled"}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ClickIcon icon={AnimatedEllipsisVertical} className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-36">
                            <DropdownMenuItem
                              className="cursor-pointer text-xs font-medium"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTitleId(nb.id);
                              }}
                            >
                              <PenLine className="mr-2 size-3.5" />
                              Rename
                            </DropdownMenuItem>
                            {notebooks.length > 1 && (
                              <DropdownMenuItem
                                className="cursor-pointer text-xs font-medium text-destructive focus:text-destructive"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteNotebook(nb.id);
                                }}
                              >
                                <Trash2 className="mr-2 size-3.5" />
                                Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-border bg-muted/30 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-muted-foreground tabular-nums">
                  {notebooks.length} / {notebookLimit} notebooks
                </span>
                {orgData?.subscriptionStatus === "none" && (
                  <Badge variant="outline" className="px-1.5 py-0 text-xs font-semibold">
                    FREE
                  </Badge>
                )}
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-border">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (notebooks.length / Math.max(1, notebookLimit)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </section>
        )}

        {/* NOTES EDITOR / PREVIEW PANE */}
        <section
          aria-label="Notes editor"
          className="flex min-h-[30rem] min-w-0 flex-col bg-card lg:min-h-0"
        >
          {/* Document Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden size-8 shrink-0 text-muted-foreground lg:inline-flex"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label={sidebarOpen ? "Hide notebooks sidebar" : "Show notebooks sidebar"}
                title={sidebarOpen ? "Hide notebooks sidebar" : "Show notebooks sidebar"}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="size-4" />
                ) : (
                  <PanelLeftOpen className="size-4" />
                )}
              </Button>
              <input
                aria-label="Notebook title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  markEdited();
                }}
                placeholder="Untitled Notebook"
                className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-base font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/50 focus-visible:ring-2 focus-visible:ring-ring sm:text-lg"
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Word count & Save status */}
              <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
                {wordCount} {wordCount === 1 ? "word" : "words"}
              </span>

              {(lastSavedAt || hasUnsavedChanges || isSaving) && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-sm font-medium text-muted-foreground"
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      isSaving
                        ? "animate-pulse bg-primary"
                        : hasUnsavedChanges
                          ? "bg-amber-500"
                          : "bg-emerald-500",
                    )}
                  />
                  {isSaving ? "Saving…" : hasUnsavedChanges ? "Unsaved" : "Saved"}
                </span>
              )}

              {/* Study Templates & Export Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 text-muted-foreground"
                    aria-label="Note tools and templates"
                    title="Templates & export"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-1.5 text-[11px] font-semibold text-muted-foreground">
                    Insert study template
                  </div>
                  {STUDY_TEMPLATES.map((tpl) => (
                    <DropdownMenuItem
                      key={tpl.id}
                      className="cursor-pointer flex-col items-start gap-0.5 py-2"
                      onClick={() => applyTemplate(tpl.body, tpl.label)}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-medium">
                        <FileText className="size-3.5 text-primary" />
                        {tpl.label}
                      </span>
                      <span className="pl-5 text-xs text-muted-foreground">{tpl.description}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="cursor-pointer text-xs" onClick={handleCopyMarkdown}>
                    <Copy className="mr-2 size-3.5" />
                    Copy as Markdown
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer text-xs"
                    onClick={handleDownloadMarkdown}
                  >
                    <Download className="mr-2 size-3.5" />
                    Download .md file
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Empty notebook starter bar */}
          {!loading && isEditing && !content.trim() && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/20 px-4 py-2">
              <span className="text-xs font-medium text-muted-foreground">Quick start:</span>
              {STUDY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.body, tpl.label)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground cursor-pointer"
                >
                  <Plus className="size-3 text-primary" />
                  {tpl.label}
                </button>
              ))}
            </div>
          )}

          {/* Editor / Preview Body */}
          <div className="relative flex-1 overflow-hidden">
            {loading ? (
              <RouteLoading layout="reader" label="Loading notebooks…" />
            ) : isEditing ? (
              editorMode === "rich-text" ? (
                <RichTextEditor content={content} onChange={handleRichTextChange} />
              ) : (
                <div className="h-full w-full bg-card">
                  <textarea
                    aria-label="Markdown notes editor"
                    value={content}
                    onChange={handleMarkdownChange}
                    placeholder={
                      "# Start your class notes here…\n\nUse Markdown for headings, lists, code, and $LaTeX$ math."
                    }
                    className="mx-auto block h-full w-full max-w-3xl resize-none border-0 bg-transparent px-6 py-8 font-mono text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:outline-none sm:px-10"
                  />
                </div>
              )
            ) : (
              <ScrollArea className="h-full bg-card">
                <div className="mx-auto max-w-3xl px-6 py-8 pb-20 sm:px-10 sm:py-10">
                  <MarkdownRenderer className="min-h-full prose-sm sm:prose-base">
                    {content || "*Start typing to capture your class notes.*"}
                  </MarkdownRenderer>
                </div>
              </ScrollArea>
            )}
          </div>
        </section>

        {/* RAISE HELP COPILOT PANEL */}
        {aiOn && showCopilot && (
          <section
            ref={helpPanelRef}
            aria-label="Raise help"
            className="flex min-h-[28rem] min-w-0 flex-col border-t border-border bg-muted/20 lg:min-h-0 xl:border-l xl:border-t-0"
          >
            <div className="flex items-center justify-between border-b border-border bg-muted/35 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <RaiseLogo size={16} className="text-primary" />
                <span className="text-sm font-semibold text-foreground">Raise help</span>
              </div>
              <div className="flex items-center gap-1.5">
                {notebookAiLimit > 0 && (
                  <div className="mr-1 flex flex-col items-end">
                    <div className="mb-1 flex items-center gap-1 text-[10px]">
                      <span className="text-muted-foreground">Usage</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {studentUsage} / {notebookAiLimit}
                      </span>
                    </div>
                    <div className="h-1 w-16 overflow-hidden rounded-full bg-border">
                      <div
                        className={cn(
                          "h-full transition-all duration-500",
                          studentUsage / notebookAiLimit > 0.9 ? "bg-destructive" : "bg-primary",
                        )}
                        style={{
                          width: `${Math.min(100, (studentUsage / notebookAiLimit) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
                <RaiseImpactNote className="size-6" />
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 text-muted-foreground"
                    aria-label="Clear chat"
                    title="Clear chat"
                    onClick={handleClearChat}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-7"
                  aria-label="Close Raise help"
                  onClick={() => setShowCopilot(false)}
                >
                  <ClickIcon icon={AnimatedX} className="size-3.5" />
                </Button>
              </div>
            </div>

            {/* CHAT AREA */}
            <ScrollArea className="flex-1 overflow-y-auto">
              <div className="space-y-3 p-4 pb-10">
                {isAiDisabled && (
                  <div className="mb-3 space-y-1.5 rounded-xl border border-destructive/20 bg-destructive/10 p-3.5 text-center">
                    <Crown className="mx-auto size-4 text-destructive" />
                    <h4 className="text-xs font-semibold text-destructive">Raise is unavailable</h4>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {studentUsage >= (orgData?.aiNotebookLimitPerStudent || 0) &&
                      (orgData?.aiNotebookLimitPerStudent || 0) > 0
                        ? "You have reached your monthly AI interaction limit."
                        : "Your class monthly AI budget has been reached."}
                    </p>
                  </div>
                )}

                {messages.length === 0 && (
                  <div className="space-y-4 py-6 text-center">
                    <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <RaiseLogo size={20} />
                    </div>
                    <div className="space-y-1 px-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        Ask about your notes
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Summarize a lecture, quiz yourself before an exam, or get a clearer
                        explanation of a tough topic.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 pt-1">
                      {QUICK_PROMPTS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={isAiDisabled || isLoading}
                          onClick={() => handleSendMessage(item.prompt)}
                          className="rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground disabled:opacity-50 cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "flex w-full flex-col gap-1",
                      m.role === "user" ? "items-end" : "items-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                        m.role === "user"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "border border-border bg-card text-card-foreground shadow-2xs",
                      )}
                    >
                      {m.role === "assistant" ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:rounded-lg prose-pre:bg-muted prose-pre:p-2">
                          <MarkdownRenderer noProse>{m.content}</MarkdownRenderer>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      )}
                    </div>
                    {m.role === "assistant" && (
                      <div className="flex items-center gap-1 px-1">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m.content, idx)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="size-3 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAppendAiToNotes(m.content)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
                        >
                          <ListPlus className="size-3" />
                          Add to notes
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {isLoading && (
                  <div className="flex items-start">
                    <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-2xs">
                      <div className="flex gap-1">
                        <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-primary" />
                      </div>
                      <span className="text-xs font-medium text-muted-foreground">Thinking…</span>
                    </div>
                  </div>
                )}
                <div ref={scrollRef} className="h-1" />
              </div>
            </ScrollArea>

            {/* INPUT AREA */}
            <div className="border-t border-border bg-card p-3">
              <div className="relative">
                <Textarea
                  aria-label="Message Raise"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={isAiDisabled}
                  placeholder={isAiDisabled ? "Raise is unavailable" : "Ask about your notes…"}
                  className="max-h-28 min-h-[56px] resize-none rounded-xl border-border bg-background pr-11 text-sm shadow-2xs focus-visible:ring-ring disabled:opacity-50"
                />
                <Button
                  size="icon-sm"
                  className="absolute right-2 bottom-2 size-7"
                  aria-label="Send message to Raise"
                  onClick={() => handleSendMessage()}
                  disabled={!inputValue.trim() || isLoading || isAiDisabled}
                >
                  <ClickIcon icon={AnimatedSend} className="size-3.5" />
                </Button>
              </div>
            </div>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={!!notebookToDelete}
        onOpenChange={(open) => !open && setNotebookToDelete(null)}
        title="Delete Notebook"
        description="Are you sure you want to delete this notebook? This cannot be undone."
        onConfirm={handleConfirmDelete}
        confirmText="Delete"
        cancelText="Cancel"
      />
    </div>
  );
}
