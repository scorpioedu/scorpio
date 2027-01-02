"use client";
import { createPortal } from "react-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTopBarSlot } from "@/components/top-bar-slot";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

import { useState, useRef, useEffect, useId, useCallback } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import { CompassIcon as AnimatedCompass } from "@animateicons/react/lucide/compass-icon";
import { ImageIcon as AnimatedImage } from "@animateicons/react/lucide/image-icon";
import { LifeBuoyIcon as AnimatedLifeBuoy } from "@animateicons/react/lucide/life-buoy-icon";
import { Maximize2Icon as AnimatedMaximize2 } from "@animateicons/react/lucide/maximize-2-icon";
import { Minimize2Icon as AnimatedMinimize2 } from "@animateicons/react/lucide/minimize-2-icon";
import { SendIcon as AnimatedSend } from "@animateicons/react/lucide/send-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { LazyMarkdownRenderer as MarkdownRenderer } from "./lazy-markdown-renderer";
import { EASE_OUT, SPRING_PANEL, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { RaiseLogo } from "./ui/raise-logo";
import { toast } from "@/lib/toast";
import Image from "next/image";

type UserRole = "student" | "teacher";
type ActiveTab = "nav" | "support";

interface NavigationChatbotProps {
  userRole: UserRole;
}

interface NavDestination {
  path: string;
  label: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  navigation?: NavDestination[];
  isWelcome?: boolean;
  isTyping?: boolean;
}

const studentQuickActions: NavDestination[] = [
  { label: "Home", path: "/student" },
  { label: "Assignments", path: "/student/assignments" },
  { label: "Grades", path: "/student/grades" },
  { label: "Study", path: "/student/study" },
  { label: "Raise", path: "/student/tutor" },
];

const teacherQuickActions: NavDestination[] = [
  { label: "Home", path: "/teacher" },
  { label: "Course", path: "/teacher/courses" },
  { label: "Assignments", path: "/teacher/assignments" },
  { label: "New assignment", path: "/teacher/create" },
  { label: "Gradebook", path: "/teacher/grades" },
  { label: "Classes", path: "/teacher/students" },
  { label: "Department", path: "/teacher/network" },
];

const studentSuggested = [
  "How do I start an assignment?",
  "What is Raise?",
  "How do I use the Notebook?",
  "Where are my grades?",
];

const teacherSuggested = [
  "How do I create an assignment?",
  "What is the Library?",
  "How does AI grading work?",
  "How do I manage my AI budget?",
];

export function NavigationChatbot({ userRole }: NavigationChatbotProps) {
  const { user, profile } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const slot = useTopBarSlot();
  const mobileSlot = useIsMobile() && pathname === "/" + userRole ? slot?.mobileSupport : null;
  const supportFieldId = useId();
  const reduce = useReducedMotion() ?? false;

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  // Page-finding help asks a model, which is a teacher tool; students get the support form only.
  const supportOnly = userRole === "student";
  const [activeTab, setActiveTab] = useState<ActiveTab>(supportOnly ? "support" : "nav");

  // Support Form State
  const [issueType, setIssueType] = useState<"bug" | "feature" | "question">("bug");
  const [description, setDescription] = useState("");
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicketId, setSubmittedTicketId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Chat State
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(
    userRole === "teacher" ? teacherSuggested : studentSuggested,
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const supportInputRef = useRef<HTMLTextAreaElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    };
  }, []);

  const quickActions = userRole === "student" ? studentQuickActions : teacherQuickActions;

  const extractAllNavigationPaths = (text: string): NavDestination[] => {
    const matches = Array.from(
      text.matchAll(
        /(?:\[([^\]]+)\]\((\/(?:student|teacher)[^)\s]*)\)|(?<!\])\((\/(?:student|teacher)[^)\s]*)\))/g,
      ),
    );
    const destinations: NavDestination[] = [];

    for (const match of matches) {
      const explicitLabel = match[1];
      const path = match[2] || match[3];
      if (!path || !path.startsWith("/")) continue;
      if (!destinations.some((d) => d.path === path)) {
        const action = quickActions.find((a) => a.path === path);
        const fallbackLabel = path.split("/").filter(Boolean).pop()?.replace(/-/g, " ") || path;
        const label =
          explicitLabel ||
          (action ? action.label : fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1));
        destinations.push({ path, label });
      }
    }
    return destinations;
  };

  const formatMessageWithLinks = (text: string): string => {
    if (!text) return "";
    // If the path is already inside a markdown link [Label](/path), preserve it intact.
    // Only convert standalone paths like `(/student/grades)` into `[Grades](/student/grades)`
    return text.replace(
      /(?<!!)\[([^\]]+)\]\((\/(?:student|teacher)[^)\s]*)\)|(?<!\])\((\/(?:student|teacher)[^)\s]*)\)/g,
      (fullMatch, _existingLabel, existingPath, standalonePath) => {
        if (existingPath) {
          return fullMatch;
        }
        const path = standalonePath;
        const action = quickActions.find((a) => a.path === path);
        const fallbackLabel = path.split("/").filter(Boolean).pop()?.replace(/-/g, " ") || path;
        const label = action
          ? action.label
          : fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1);
        return `[${label}](${path})`;
      },
    );
  };

  const handleNavigation = (path: string) => {
    router.push(path);
    setIsOpen(false);
  };

  // The conversation opens with a welcome, and starts over if the name or role changes.
  const welcomeKey = `${userRole}|${profile?.displayName ?? ""}`;
  const [welcomedFor, setWelcomedFor] = useState<string | null>(null);
  if (welcomedFor !== welcomeKey) {
    setWelcomedFor(welcomeKey);
    const firstName =
      profile?.displayName?.split(" ")[0] || (userRole === "teacher" ? "Teacher" : "there");
    const roleBlurb =
      userRole === "teacher"
        ? "Ask me where to find courses, assignments, grading, classes, or any teacher tool."
        : "Ask me where to find assignments, grades, study tools, or Raise.";

    setMessages([
      {
        role: "assistant",
        content: `**Hi, ${firstName}.** ${roleBlurb}`,
        isWelcome: true,
      },
    ]);
  }

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (activeTab === "nav") inputRef.current?.focus();
      else supportInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, [isOpen, activeTab]);

  const closePanel = useCallback(() => {
    setIsExpanded(false);
    setIsOpen(false);
    requestAnimationFrame(() => triggerButtonRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (activeTab === "nav") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, activeTab]);

  const handleImageUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = 3 - screenshots.length;
    if (remainingSlots <= 0) {
      toast.error("You can attach up to 3 screenshots.");
      return;
    }

    const filesToProcess = Array.from(files).slice(0, remainingSlots);
    filesToProcess.forEach((file) => {
      if (!file.type.startsWith("image/")) {
        toast.error("Only image files are supported.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Screenshot must be under 5MB.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setScreenshots((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          const fakeList = [file] as unknown as FileList;
          handleImageUpload(fakeList);
        }
      }
    }
  };

  const removeScreenshot = (index: number) => {
    setScreenshots((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      toast.error("Please enter a description.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authenticatedFetch("/api/support/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          category: issueType,
          pageUrl: pathname || window.location.pathname,
          userRole,
          userId: user?.uid || null,
          userEmail: user?.email || profile?.email || null,
          userName: profile?.displayName || null,
          screenshots,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Failed to submit report");

      setSubmittedTicketId(data.ticketId);
      setDescription("");
      setScreenshots([]);
      toast.success("Report submitted successfully.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit report";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading || !user) return;
    setInput("");

    const userMessage = text.trim();
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      const response = await authenticatedFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMessage, userRole, userId: user.uid }),
      });

      const data = await response.json();
      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data?.error || "Something went wrong." },
        ]);
        return;
      }

      const navDestinations = extractAllNavigationPaths(data.text);
      const fullText = data.text;
      const tokens = fullText.split(/(\s+)/);
      let i = 0;
      let accumulated = "";
      setIsTyping(true);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "",
          navigation: navDestinations.length > 0 ? navDestinations : undefined,
          isTyping: true,
        },
      ]);

      if (typingTimerRef.current) clearInterval(typingTimerRef.current);

      typingTimerRef.current = setInterval(() => {
        if (i < tokens.length) {
          accumulated += tokens[i];
          i++;
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, content: accumulated, isTyping: true };
            }
            return next;
          });
        } else {
          if (typingTimerRef.current) {
            clearInterval(typingTimerRef.current);
            typingTimerRef.current = null;
          }
          setIsTyping(false);
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, content: fullText, isTyping: false };
            }
            return next;
          });
        }
      }, 18);

      if (data.suggestedPrompts?.length) {
        setSuggestedPrompts(data.suggestedPrompts);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connection error. Please try again." },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isExpanded) {
          setIsExpanded(false);
        } else {
          closePanel();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isExpanded, closePanel]);

  const trigger = (
    <motion.button
      ref={triggerButtonRef}
      type="button"
      whileTap={reduce ? undefined : { scale: 0.95 }}
      transition={reduce ? { duration: 0.1 } : SPRING_SWAP}
      onClick={() => {
        if (!isOpen) {
          setActiveTab(supportOnly ? "support" : "nav");
          setIsOpen(true);
        } else {
          closePanel();
        }
      }}
      title="Support & Help"
      className={cn(
        "flex items-center justify-center gap-1.5 rounded-full cursor-pointer select-none transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        mobileSlot
          ? "size-11 text-muted-foreground hover:text-foreground"
          : "fixed bottom-5 right-4 sm:right-6 size-11 sm:size-auto sm:h-9 sm:px-3.5 shadow-lg border border-border/80 bg-card/90 text-foreground backdrop-blur-md",
        isOpen && isExpanded ? "pointer-events-none opacity-0 z-30" : isOpen ? "z-50" : "z-30",
      )}
      aria-hidden={isOpen && isExpanded}
      tabIndex={isOpen && isExpanded ? -1 : undefined}
      aria-label={isOpen ? "Close support" : "Support & Help"}
      aria-expanded={isOpen}
    >
      <span className="relative inline-grid size-4 shrink-0 place-items-center overflow-hidden">
        <motion.span
          aria-hidden={isOpen}
          initial={false}
          animate={
            reduce
              ? { opacity: isOpen ? 0 : 1 }
              : { y: isOpen ? "-110%" : "0%", opacity: isOpen ? 0 : 1 }
          }
          transition={reduce ? { duration: 0.1 } : SPRING_SWAP}
          className="col-start-1 row-start-1 flex items-center justify-center"
        >
          <ClickIcon icon={AnimatedLifeBuoy} className="size-4 shrink-0" />
        </motion.span>
        <motion.span
          aria-hidden={!isOpen}
          initial={false}
          animate={
            reduce
              ? { opacity: isOpen ? 1 : 0 }
              : { y: isOpen ? "0%" : "110%", opacity: isOpen ? 1 : 0 }
          }
          transition={reduce ? { duration: 0.1 } : SPRING_SWAP}
          className="col-start-1 row-start-1 flex items-center justify-center"
        >
          <ClickIcon icon={AnimatedX} className="size-3.5 shrink-0" />
        </motion.span>
      </span>

      <span className="relative hidden h-4 items-center overflow-hidden text-xs font-semibold leading-4 tracking-tight md:inline-grid">
        <motion.span
          aria-hidden={isOpen}
          initial={false}
          animate={
            reduce
              ? { opacity: isOpen ? 0 : 1 }
              : { y: isOpen ? "-100%" : "0%", opacity: isOpen ? 0 : 1 }
          }
          transition={reduce ? { duration: 0.1 } : SPRING_SWAP}
          className="col-start-1 row-start-1 flex items-center justify-center"
        >
          Support
        </motion.span>
        <motion.span
          aria-hidden={!isOpen}
          initial={false}
          animate={
            reduce
              ? { opacity: isOpen ? 1 : 0 }
              : { y: isOpen ? "0%" : "100%", opacity: isOpen ? 1 : 0 }
          }
          transition={reduce ? { duration: 0.1 } : SPRING_SWAP}
          className="col-start-1 row-start-1 flex items-center justify-center"
        >
          Close
        </motion.span>
      </span>
    </motion.button>
  );

  return (
    <>
      {mobileSlot ? createPortal(trigger, mobileSlot) : trigger}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              key="support-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
              className="fixed inset-0 z-40 bg-background/45 backdrop-blur-[3px]"
              onClick={() => {
                if (isExpanded) {
                  setIsExpanded(false);
                } else {
                  closePanel();
                }
              }}
              aria-hidden="true"
            />

            {/* Panel */}
            <motion.div
              key="support-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Support & Help"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={reduce ? { duration: 0.1 } : SPRING_PANEL}
              className={cn(
                "z-50 flex flex-col bg-background border border-border rounded-2xl shadow-2xl overflow-hidden origin-bottom-right dark:ring-1 dark:ring-white/10",
                isExpanded
                  ? "fixed inset-3 sm:inset-6 md:inset-8 w-auto h-auto max-w-4xl mx-auto my-auto"
                  : "fixed inset-x-3 top-3 mx-auto h-[min(560px,calc(100dvh-1.5rem))] max-w-[480px] md:inset-auto md:bottom-[68px] md:right-6 md:w-[480px] md:max-h-[calc(100dvh-6.5rem)]",
              )}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-border/70 bg-muted/30 shrink-0">
                {/* Tab Switcher for teachers; plain header for student support-only mode */}
                {supportOnly ? (
                  <div className="flex items-center gap-2 px-1 text-xs font-bold text-foreground">
                    <ClickIcon icon={AnimatedLifeBuoy} className="h-3.5 w-3.5 text-primary" />
                    <span>Feedback &amp; support</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-muted p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => setActiveTab("nav")}
                      className={cn(
                        "px-2 sm:px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ",
                        activeTab === "nav"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ClickIcon icon={AnimatedCompass} className="h-3.5 w-3.5" />
                      <span>Nav Help</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("support")}
                      className={cn(
                        "px-2 sm:px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ",
                        activeTab === "support"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ClickIcon icon={AnimatedLifeBuoy} className="h-3.5 w-3.5" />
                      <span className="max-sm:hidden">Feedback &amp; support</span>
                      <span className="sm:hidden">Support</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="p-1.5 max-md:p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    aria-label={isExpanded ? "Collapse dialog" : "Expand to fullscreen"}
                    title={isExpanded ? "Collapse" : "Expand"}
                  >
                    {isExpanded ? (
                      <ClickIcon icon={AnimatedMinimize2} className="h-4 w-4" />
                    ) : (
                      <ClickIcon icon={AnimatedMaximize2} className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={closePanel}
                    className="p-1.5 max-md:p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    aria-label="Close dialog"
                  >
                    <ClickIcon icon={AnimatedX} className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* TAB 1: NAV HELP */}
              {activeTab === "nav" && (
                <div className="flex-1 flex flex-col min-h-0">
                  {/* Messages Area */}
                  <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 min-h-0">
                    {messages.map((m, i) => (
                      <div key={i} className="space-y-1.5">
                        <div
                          className={cn(
                            "flex gap-2",
                            m.role === "user" ? "justify-end" : "justify-start",
                          )}
                        >
                          {m.role === "assistant" && (
                            <div className="h-6 w-6 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                              <RaiseLogo size={12} />
                            </div>
                          )}
                          <div
                            className={cn(
                              "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs",
                              m.role === "user"
                                ? "bg-primary text-primary-foreground shadow-xs"
                                : "bg-muted/70 text-foreground border border-border/50",
                            )}
                          >
                            {m.role === "user" ? (
                              <p className="whitespace-pre-wrap break-words">{m.content}</p>
                            ) : (
                              <div className="relative">
                                <MarkdownRenderer
                                  onLinkClick={(href) => handleNavigation(href)}
                                  linkClassName="text-primary hover:text-primary/80 font-semibold transition-colors underline decoration-primary/35 hover:decoration-primary underline-offset-2 cursor-pointer"
                                  className="prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed prose-p:my-1 prose-p:leading-relaxed prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:my-1.5 prose-headings:text-xs prose-headings:font-bold prose-code:text-[11px] prose-code:bg-background/60 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-pre:my-1.5 prose-pre:p-2 prose-pre:bg-background/80 overflow-hidden break-words"
                                >
                                  {formatMessageWithLinks(m.content)}
                                </MarkdownRenderer>
                                {m.isTyping && (
                                  <span
                                    className="inline-block w-1.5 h-3 ml-1 bg-primary align-baseline animate-pulse"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Dedicated Open Page Buttons for Assistant Suggestions */}
                        {m.navigation && m.navigation.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 ml-8 pt-0.5">
                            {m.navigation.map((nav, idx) => (
                              <Button
                                key={idx}
                                size="sm"
                                variant="outline"
                                onClick={() => handleNavigation(nav.path)}
                                className="h-7 px-2.5 text-xs font-medium rounded-full border-primary/25 bg-primary/5 text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer gap-1 max-w-[200px]"
                              >
                                <ClickIcon icon={AnimatedCompass} className="h-3 w-3 shrink-0" />
                                <span className="truncate">Open {nav.label} →</span>
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Suggested Questions */}
                    {!isLoading && !isTyping && messages.length <= 2 && (
                      <div className="space-y-1 pt-1 ml-8">
                        {suggestedPrompts.map((p, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => sendMessage(p)}
                            className="flex items-center gap-2 w-full text-left text-xs text-muted-foreground hover:text-foreground px-2.5 py-1.5 rounded-lg border border-transparent hover:border-border/60 hover:bg-muted/60 transition-colors cursor-pointer group"
                          >
                            <ClickIcon
                              icon={AnimatedArrowRight}
                              className="h-3 w-3 shrink-0 text-muted-foreground/70 group-hover:text-primary transition-colors"
                            />
                            <span>{p}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {isLoading && (
                      <div className="flex gap-2 items-center" role="status">
                        <div className="h-6 w-6 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                          <RaiseLogo size={12} />
                        </div>
                        <div className="bg-muted/70 border border-border/50 rounded-2xl px-3 py-2 text-xs text-muted-foreground flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.3s]" />
                          <span className="size-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:-0.15s]" />
                          <span className="size-1.5 rounded-full bg-primary/60 animate-bounce" />
                          <span className="sr-only">Raise is thinking...</span>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Chat Input */}
                  <div className="p-3 border-t border-border shrink-0 bg-background">
                    <div className="flex items-center gap-2 bg-muted/50 rounded-xl px-3 py-1.5 border border-border focus-within:border-primary/40 focus-within:ring-1 focus-within:ring-primary/20 transition-all">
                      <textarea
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            sendMessage(input);
                          }
                        }}
                        placeholder="Ask Raise where to find things..."
                        className="flex-1 bg-transparent border-0 resize-none p-1 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:outline-none focus:ring-0 min-h-[22px] max-h-[72px] leading-relaxed"
                        rows={1}
                        disabled={isLoading}
                      />
                      <Button
                        aria-label="Send message"
                        size="icon"
                        type="button"
                        onClick={() => sendMessage(input)}
                        disabled={!input.trim() || isLoading}
                        className="h-6 w-6 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-opacity cursor-pointer shrink-0"
                      >
                        <ClickIcon icon={AnimatedSend} className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: SUPPORT / REPORT BUG */}
              {activeTab === "support" && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden" onPaste={handlePaste}>
                  {submittedTicketId ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 p-6">
                      <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xl">
                        ✓
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-base font-bold text-foreground">Report Sent</h3>
                        <p className="text-xs text-muted-foreground max-w-xs">
                          Thanks for helping us improve Scorpio. Our team will review this shortly.
                        </p>
                        <p className="text-[11px] font-mono text-muted-foreground pt-1">
                          Ticket #{submittedTicketId}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSubmittedTicketId(null)}
                        className="mt-2 text-xs font-semibold cursor-pointer"
                      >
                        Submit another report
                      </Button>
                    </div>
                  ) : (
                    <form onSubmit={handleSupportSubmit} className="flex-1 flex flex-col min-h-0">
                      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                        {/* Issue Type Pills */}
                        <div className="space-y-1">
                          <span
                            id={`${supportFieldId}-category`}
                            className="text-[11px] font-semibold text-muted-foreground"
                          >
                            Category
                          </span>
                          <div
                            role="group"
                            aria-labelledby={`${supportFieldId}-category`}
                            className="grid grid-cols-3 gap-1.5"
                          >
                            {[
                              { id: "bug" as const, label: "Bug / Issue" },
                              { id: "feature" as const, label: "Feature" },
                              { id: "question" as const, label: "Question" },
                            ].map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setIssueType(t.id)}
                                className={cn(
                                  "px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer text-center truncate",
                                  issueType === t.id
                                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                    : "bg-muted/40 border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                                )}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Main Textarea */}
                        <div className="space-y-1 flex flex-col">
                          <label
                            htmlFor={`${supportFieldId}-description`}
                            className="text-[11px] font-semibold text-muted-foreground"
                          >
                            Description
                          </label>
                          <textarea
                            ref={supportInputRef}
                            id={`${supportFieldId}-description`}
                            required
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Describe what happened or what you need help with."
                            className="w-full min-h-[110px] sm:min-h-[130px] p-3 text-xs bg-card resize-none rounded-xl border border-border text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 leading-relaxed"
                          />
                        </div>

                        {/* Screenshot Attachments */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={(e) => {
                                handleImageUpload(e.target.files);
                                e.target.value = "";
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={screenshots.length >= 3}
                              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <ClickIcon icon={AnimatedImage} className="h-3.5 w-3.5" />
                              <span>
                                Add Screenshot{" "}
                                {screenshots.length > 0 && `(${screenshots.length}/3)`}
                              </span>
                            </button>
                            <span className="text-[10px] text-muted-foreground/60">
                              Paste directly or upload
                            </span>
                          </div>

                          {/* Previews */}
                          {screenshots.length > 0 && (
                            <div className="flex gap-2 pt-1 overflow-x-auto pb-1">
                              {screenshots.map((src, i) => (
                                <div
                                  key={i}
                                  className="relative group h-14 w-20 rounded-lg overflow-hidden border border-border bg-muted shrink-0"
                                >
                                  <Image src={src} alt="screenshot" fill className="object-cover" />
                                  <button
                                    type="button"
                                    aria-label={`Remove screenshot ${i + 1}`}
                                    onClick={() => removeScreenshot(i)}
                                    className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white hover:bg-black transition-colors cursor-pointer"
                                  >
                                    <ClickIcon icon={AnimatedTrash2} className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer & Submit Button */}
                      <div className="p-3 sm:px-4 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between shrink-0">
                        <span className="text-[11px] text-muted-foreground truncate mr-2">
                          Direct contact:{" "}
                          <a
                            href="mailto:rushil@scorpioedu.org"
                            className="underline hover:text-foreground"
                          >
                            rushil@scorpioedu.org
                          </a>
                        </span>
                        <StatefulButton
                          type="submit"
                          disabled={isSubmitting || !description.trim()}
                          className="h-8 px-4 rounded-full text-xs font-bold cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shrink-0"
                          state={busyState(isSubmitting)}
                          loadingText="Sending…"
                        >
                          Submit
                        </StatefulButton>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
