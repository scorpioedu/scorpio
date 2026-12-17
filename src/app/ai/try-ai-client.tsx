"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { CornerDownLeft, Shapes } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import { ArrowUpIcon as AnimatedArrowUp } from "@animateicons/react/lucide/arrow-up-icon";
import { RefreshCwIcon as AnimatedRefreshCw } from "@animateicons/react/lucide/refresh-cw-icon";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SiteHeader } from "@/components/landing/site-header";
import { RaiseImpactNotice } from "@/components/raise/raise-impact-notice";
import {
  MESSAGE_POP_UP,
  RaiseAvatar,
  RaiseContourBackdrop,
  RaiseThinking,
  RaiseUserBubble,
} from "@/components/raise/raise-primitives";
import { EASE_OUT, SPRING_PRESS, SPRING_SWAP } from "@/lib/ease";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { render } from "@/lib/diagram";
import { isSafeSvg } from "@/lib/diagram/safe";
import { hideOpenDiagramBlock } from "@/lib/diagram/blocks";
import { TRY_AI_STARTERS, withoutDiagrams, type TryAiStarter } from "@/lib/ai/try-ai-starters";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

// ─── Visitor storage ───────────────────────────────────────────────────────────

const LIMIT = 3;
const COUNT_KEY = "scorpio_ai_page_msg_count";
const VISITOR_KEY = "scorpio_ai_page_visitor_id";
const SESSION_MESSAGES_KEY = "scorpio_ai_session_messages";
const SESSION_QLEFT_KEY = "scorpio_ai_session_qleft";

function getOrCreateVisitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = `v_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function getLocalCount(): number {
  try {
    return parseInt(localStorage.getItem(COUNT_KEY) || "0", 10);
  } catch {
    return 0;
  }
}

function incrementLocalCount() {
  try {
    localStorage.setItem(COUNT_KEY, String(getLocalCount() + 1));
  } catch {}
}

function loadSessionMessages(): Message[] {
  try {
    const raw = sessionStorage.getItem(SESSION_MESSAGES_KEY);
    if (!raw) return [];
    const parsed: Message[] = JSON.parse(raw);
    return parsed.map((m) => ({ ...m, isStreaming: false }));
  } catch {
    return [];
  }
}

function saveSessionMessages(msgs: Message[]) {
  try {
    sessionStorage.setItem(
      SESSION_MESSAGES_KEY,
      JSON.stringify(msgs.map((m) => ({ ...m, isStreaming: false }))),
    );
  } catch {}
}

function loadSessionQLeft(): number | null {
  try {
    const raw = sessionStorage.getItem(SESSION_QLEFT_KEY);
    return raw === null ? null : parseInt(raw, 10);
  } catch {
    return null;
  }
}

function saveSessionQLeft(n: number) {
  try {
    sessionStorage.setItem(SESSION_QLEFT_KEY, String(n));
  } catch {}
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_MESSAGES_KEY);
    sessionStorage.removeItem(SESSION_QLEFT_KEY);
    localStorage.setItem(COUNT_KEY, "0");
  } catch {}
}

// ─── Pieces ────────────────────────────────────────────────────────────────────

/** A starter's diagram, drawn small for its card. Draws nothing if it cannot be drawn. */
function DiagramThumb({ source }: { source: string }) {
  const svg = useMemo(() => {
    const r = render(source);
    return r.ok && r.svg && isSafeSvg(r.svg) ? r.svg : null;
  }, [source]);
  if (!svg) return null;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex h-full w-full items-center justify-center text-foreground/80",
        "[--dg-accent:var(--primary)] [--dg-bg:var(--background)]",
        "[&_svg]:max-h-full [&_svg]:w-auto [&_svg]:max-w-full",
      )}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function StarterCard({
  starter,
  index,
  diagrams,
  onPick,
}: {
  starter: TryAiStarter;
  index: number;
  diagrams: boolean;
  onPick: () => void;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={onPick}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduced ? undefined : { y: -1.5 }}
      whileTap={reduced ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.3, delay: reduced ? 0 : 0.06 + index * 0.04, ease: EASE_OUT }}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/50 text-left cursor-pointer",
        "transition-colors duration-200",
        "hover:border-primary/40 hover:bg-primary/[0.04]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
      )}
    >
      {diagrams && (
        <div className="h-[148px] border-b border-border/60 bg-background/60 px-6 py-4">
          <DiagramThumb source={starter.diagram} />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1.5 px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13.5px] font-semibold text-foreground">{starter.label}</span>
          {diagrams && (
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              {starter.kind}
            </span>
          )}
        </div>
        <p className="text-[13px] leading-snug text-muted-foreground line-clamp-2 group-hover:text-foreground/85 transition-colors">
          {starter.prompt}
        </p>
      </div>
    </motion.button>
  );
}

const ASSISTANT_PROSE = cn(
  "text-[14.5px] leading-[1.75]",
  "[&_.katex]:text-[0.95em]",
  "[&_.katex-display]:my-3",
  "[&_p]:text-foreground [&_p]:leading-[1.75] [&_p]:my-1",
  "[&_strong]:font-semibold [&_strong]:text-foreground",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_blockquote]:italic [&_blockquote]:my-3",
  "[&_ul]:my-2 [&_ul]:space-y-1 [&_li]:text-foreground",
  "[&_ol]:my-2 [&_ol]:space-y-1",
  "[&_code]:text-[0.84em] [&_code]:bg-muted [&_code]:rounded [&_code]:px-1.5 [&_code]:py-0.5",
  "[&_pre]:bg-muted [&_pre]:rounded-xl [&_pre]:p-4 [&_pre]:my-3 [&_pre]:overflow-x-auto",
  // Diagrams: a quiet panel with room around the drawing.
  "[&_figure]:my-4 [&_figure]:rounded-xl [&_figure]:border-border/70 [&_figure]:bg-background/70 [&_figure]:px-4 [&_figure]:py-5",
  "[&_figure_svg]:max-h-[300px] [&_figure_svg]:w-auto",
);

// ─── Page ──────────────────────────────────────────────────────────────────────

export function TryAiClient({ diagrams }: { diagrams: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [questionsLeft, setQuestionsLeft] = useState(LIMIT);
  const [visitorId, setVisitorId] = useState("");
  const [mounted, setMounted] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const streamFrameRef = useRef<number>(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    return () => {
      if (streamFrameRef.current) cancelAnimationFrame(streamFrameRef.current);
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage after mount so the server render and the first client render match
    setMounted(true);
    setVisitorId(getOrCreateVisitorId());

    const sessionMsgs = loadSessionMessages();
    const sessionQLeft = loadSessionQLeft();
    if (sessionMsgs.length > 0) setMessages(sessionMsgs);
    setQuestionsLeft(sessionQLeft ?? Math.max(0, LIMIT - getLocalCount()));
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(scrollToBottom, [messages, isTyping, scrollToBottom]);

  const simulateStreaming = (fullText: string, messageId: string) => {
    if (streamFrameRef.current) cancelAnimationFrame(streamFrameRef.current);
    if (reduced || !fullText) {
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === messageId ? { ...m, content: fullText, isStreaming: false } : m,
        );
        saveSessionMessages(next);
        return next;
      });
      return;
    }

    const duration = Math.min(1500, Math.max(400, fullText.length * 2.5));
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const slice = fullText.slice(0, Math.ceil(progress * fullText.length));
      if (progress < 1) {
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: slice } : m)));
        streamFrameRef.current = requestAnimationFrame(step);
      } else {
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === messageId ? { ...m, content: fullText, isStreaming: false } : m,
          );
          saveSessionMessages(next);
          return next;
        });
      }
    };
    streamFrameRef.current = requestAnimationFrame(step);
  };

  const handleSend = useCallback(
    async (text: string, offlineResponse?: string) => {
      if (!text.trim() || questionsLeft <= 0 || isTyping) return;

      const newQ = questionsLeft - 1;
      setMessages((prev) => {
        const next = [...prev, { id: `u_${Date.now()}`, role: "user" as const, content: text }];
        saveSessionMessages(next);
        return next;
      });
      setInput("");
      setIsTyping(true);
      setQuestionsLeft(newQ);
      saveSessionQLeft(newQ);
      incrementLocalCount();

      if (offlineResponse) {
        setTimeout(() => {
          setIsTyping(false);
          const aid = `a_${Date.now()}`;
          setMessages((prev) => [
            ...prev,
            { id: aid, role: "assistant", content: "", isStreaming: true },
          ]);
          simulateStreaming(offlineResponse, aid);
        }, 500);
        return;
      }

      try {
        const res = await fetch("/api/chat/landing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, visitorId }),
        });
        const data = await res.json();
        setIsTyping(false);
        const aid = `a_${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: aid, role: "assistant", content: "", isStreaming: true },
        ]);
        simulateStreaming(
          res.ok ? data.text : data?.error || "Something went wrong. Please try again.",
          aid,
        );
      } catch {
        setIsTyping(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `a_err_${Date.now()}`,
            role: "assistant",
            content: "Connection error. Please try again.",
          },
        ]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionsLeft, isTyping, visitorId],
  );

  const reset = () => {
    clearSession();
    setMessages([]);
    setQuestionsLeft(LIMIT);
    setInput("");
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const isLimitReached = questionsLeft <= 0;
  const isEmpty = mounted && messages.length === 0;
  const canSend = Boolean(input.trim()) && !isLimitReached && !isTyping;

  if (!mounted) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col bg-background">
        <SiteHeader />
        <RaiseImpactNotice />
        {isEmpty && <RaiseContourBackdrop className="fixed" />}

        <div
          className={cn(
            "relative z-10 mx-auto flex w-full flex-1 flex-col px-5",
            isEmpty ? "max-w-[880px]" : "max-w-[720px]",
          )}
          style={{ paddingTop: "88px" }}
        >
          {/* ── Welcome ──────────────────────────────────────────────────── */}
          <AnimatePresence>
            {isEmpty && (
              <motion.div
                key="empty"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="flex flex-1 flex-col justify-center pt-6 pb-10"
              >
                <div className="mb-6 flex items-center gap-2.5">
                  <RaiseAvatar size="md" />
                  <span className="text-[14px] font-semibold text-foreground">Raise</span>
                  <span className="rounded-full border border-border/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground leading-none">
                    Physics tutor
                  </span>
                  {diagrams && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary leading-none">
                      <Shapes className="h-3 w-3" aria-hidden="true" />
                      Draws diagrams
                    </span>
                  )}
                </div>

                <h1 className="text-pretty text-[clamp(1.75rem,3.2vw,2.5rem)] font-medium tracking-[-0.035em] text-foreground leading-[1.15] mb-3.5">
                  Ask a physics question.
                  <br />
                  <span className="text-muted-foreground">
                    {diagrams ? "Raise sketches it out with you." : "Raise helps you work it out."}
                  </span>
                </h1>
                <p className="text-[15px] text-muted-foreground leading-[1.7] mb-9 max-w-[560px]">
                  <span className="font-medium text-foreground">To reason is human.</span> Raise is
                  constrained specifically to protect human reasoning — even when a teacher turns it
                  on, it refuses to think for you.{" "}
                  <span className="text-foreground font-medium">
                    {questionsLeft} of {LIMIT} demo questions left.
                  </span>
                </p>

                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/60 mb-3">
                  Try one
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {TRY_AI_STARTERS.map((s, i) => (
                    <StarterCard
                      key={s.label}
                      starter={s}
                      index={i}
                      diagrams={diagrams}
                      onPick={() =>
                        handleSend(s.prompt, diagrams ? s.response : withoutDiagrams(s.response))
                      }
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Conversation ─────────────────────────────────────────────── */}
          {!isEmpty && (
            <div className="flex-1 py-10 space-y-8">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={reduced ? { duration: 0.14 } : MESSAGE_POP_UP}
                >
                  {m.role === "user" ? (
                    <div className="flex justify-end">
                      <RaiseUserBubble className="max-w-[80%] sm:max-w-[75%]">
                        {m.content}
                      </RaiseUserBubble>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <RaiseAvatar size="sm" />
                        <span className="text-sm font-semibold text-foreground">Raise</span>
                      </div>
                      <div className="min-w-0 flex-1 pl-6.5">
                        <MarkdownRenderer
                          className={cn(
                            ASSISTANT_PROSE,
                            m.isStreaming &&
                              "after:content-[''] after:inline-block after:w-[2px] after:h-[1em] after:bg-primary/60 after:ml-0.5 after:align-middle after:animate-pulse",
                          )}
                          noProse
                        >
                          {/* A diagram appears whole once its block has finished typing. */}
                          {(m.isStreaming ? hideOpenDiagramBlock(m.content) : m.content) || " "}
                        </MarkdownRenderer>
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}

              <AnimatePresence>{isTyping && <RaiseThinking key="thinking" />}</AnimatePresence>

              <AnimatePresence>
                {isLimitReached && !isTyping && (
                  <motion.div
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card/50 px-5 py-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-foreground mb-0.5">
                        That&apos;s the demo
                      </p>
                      <p className="text-[13px] text-muted-foreground leading-relaxed">
                        In class, Raise works this way on every assignment, with limits the teacher
                        sets.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={reset}
                        className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ClickIcon icon={AnimatedRefreshCw} className="h-3 w-3" />
                        Start over
                      </button>
                      <Button
                        asChild
                        size="sm"
                        className="rounded-full h-8 px-4 text-[13px] font-semibold cursor-pointer"
                      >
                        <Link href="/signup">
                          Get access
                          <ClickIcon icon={AnimatedArrowRight} className="h-3 w-3 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} className="h-2" />
            </div>
          )}

          {/* ── Input ─────────────────────────────────────────────────────── */}
          <div className={cn("sticky bottom-0 pb-5 pt-3 bg-background", isEmpty && "mt-auto")}>
            <div className="absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-background to-transparent pointer-events-none" />

            <div
              className={cn(
                "relative rounded-3xl border border-border/80 bg-card/50 p-2 transition-colors duration-200",
                "focus-within:border-primary/50",
                isLimitReached && "opacity-40 pointer-events-none select-none",
              )}
            >
              <Textarea
                aria-label="Ask Raise a physics question"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(input);
                  }
                }}
                placeholder={
                  isLimitReached
                    ? "Demo limit reached"
                    : isEmpty
                      ? diagrams
                        ? "Ask about a setup, a force or a graph..."
                        : "Ask a physics question..."
                      : "Ask another question..."
                }
                className="w-full bg-transparent border-0 resize-none px-3 pt-2 pb-1 text-sm focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground/55 min-h-[44px] max-h-[180px] leading-6 dark:bg-transparent"
                rows={1}
                disabled={isLimitReached || isTyping}
              />

              <div className="flex items-center justify-between px-1 pb-0.5 pt-1">
                <div className="flex items-center gap-1.5 pl-2 text-[11px] text-muted-foreground/55 select-none">
                  <CornerDownLeft className="h-3 w-3" />
                  <span>to send · Shift+Enter for new line</span>
                </div>
                <motion.div
                  whileTap={canSend && !reduced ? { scale: 0.93 } : undefined}
                  transition={SPRING_PRESS}
                >
                  <button
                    type="button"
                    aria-label="Send"
                    onClick={() => handleSend(input)}
                    disabled={!canSend}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                      canSend
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "bg-muted text-muted-foreground/50 cursor-not-allowed",
                    )}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {!isTyping ? (
                        <motion.span
                          key="send"
                          initial={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                          transition={SPRING_SWAP}
                          className="flex items-center justify-center"
                        >
                          <ClickIcon icon={AnimatedArrowUp} className="size-4" />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="loading"
                          initial={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                          transition={SPRING_SWAP}
                          className="flex items-center justify-center"
                        >
                          <span className="size-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                </motion.div>
              </div>
            </div>

            <div className="flex items-center justify-between mt-2 px-2">
              <p className="text-[11px] text-muted-foreground/55 font-medium">
                Each question is answered on its own; Raise doesn&apos;t see earlier ones here.
              </p>
              {isLimitReached ? (
                <button
                  type="button"
                  onClick={reset}
                  className="text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer flex items-center gap-1"
                >
                  <ClickIcon icon={AnimatedRefreshCw} className="h-2.5 w-2.5" />
                  Start over
                </button>
              ) : (
                <p className="text-[11px] text-muted-foreground/55 shrink-0">
                  {questionsLeft} of {LIMIT} left
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
