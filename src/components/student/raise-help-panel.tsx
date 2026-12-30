"use client";

import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowUpIcon as AnimatedArrowUp } from "@animateicons/react/lucide/arrow-up-icon";
import { RotateCcwIcon as AnimatedRotateCcw } from "@animateicons/react/lucide/rotate-ccw-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { Button } from "@/components/ui/button";
import { CopyLabel } from "@/components/ui/copy-button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { RaiseImpactNote } from "@/components/student/raise-impact-note";
import {
  MESSAGE_POP_UP,
  RAISE_RISE,
  RAISE_RISE_REDUCED,
  RaiseAvatar,
  RaiseThinking,
  RaiseUserBubble,
} from "@/components/raise/raise-primitives";
import { SPRING_PRESS, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";

export interface RaiseHelpMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  {
    label: "Help me visualize this",
    forQuestion: (n: number) => `Can you draw a diagram to help me visualize Question ${n}?`,
    general: "Can you draw a diagram to help me visualize this?",
  },
  {
    label: "Which ideas apply?",
    forQuestion: (n: number) => `What physics principles or laws apply to Question ${n}?`,
    general: "What physics principles should I look for here?",
  },
  {
    label: "Hint for a first step",
    forQuestion: (n: number) => `Can you give me a first step hint for Question ${n}?`,
    general: "Can you give me a first step hint?",
  },
];

/**
 * The Raise panel inside an assignment. The same panel is used in the desktop side panel and the
 * phone drawer.
 */
export function RaiseHelpPanel({
  questions,
  messages,
  loading,
  input,
  onInputChange,
  onSend,
  focusedQuestionIndex,
  onFocusChange,
  onReset,
  onClose,
  copiedMessageId,
  onCopy,
}: {
  questions: { id: string; points?: number }[];
  messages: RaiseHelpMessage[];
  loading: boolean;
  input: string;
  onInputChange: (value: string) => void;
  onSend: (message?: string) => void;
  focusedQuestionIndex: number | null;
  onFocusChange: (index: number | null) => void;
  onReset: () => void;
  onClose: () => void;
  copiedMessageId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const focusedNumber = focusedQuestionIndex === null ? null : focusedQuestionIndex + 1;
  const canSend = Boolean(input.trim()) && !loading;

  useEffect(() => {
    const container = endRef.current?.parentElement;
    container?.scrollTo({ top: container.scrollHeight, behavior: reduced ? "instant" : "smooth" });
  }, [messages, loading, reduced]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full min-h-0 flex-col bg-background">
        {/* Clean Header */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3">
          <div className="flex items-center gap-2 pl-1">
            <RaiseAvatar size="sm" />
            <h3 className="text-sm font-semibold tracking-tight text-foreground">Raise</h3>
            {focusedNumber !== null && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary tabular-nums">
                Q{focusedNumber}
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5">
            <RaiseImpactNote />
            <Button
              aria-label="Clear conversation"
              title="Clear conversation"
              variant="ghost"
              size="icon"
              onClick={onReset}
              disabled={messages.length === 0}
              className="size-8 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <ClickIcon icon={AnimatedRotateCcw} className="size-4" />
            </Button>
            <Button
              aria-label="Close Raise"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="size-8 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <ClickIcon icon={AnimatedX} className="size-4" />
            </Button>
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && (
            <motion.div
              initial="hidden"
              animate="shown"
              variants={{ shown: { transition: { staggerChildren: reduced ? 0 : 0.04 } } }}
              className="flex flex-col items-center space-y-5 py-8 text-center"
            >
              <motion.div
                variants={reduced ? RAISE_RISE_REDUCED : RAISE_RISE}
                className="flex flex-col items-center space-y-2"
              >
                <RaiseAvatar size="lg" />
                <div className="space-y-1 px-2">
                  <p className="text-sm font-semibold text-foreground">Ask for a hint</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Raise is constrained specifically to protect human reasoning — it gives hints,
                    and refuses to think for you.
                  </p>
                </div>
              </motion.div>

              <div className="flex w-full flex-col gap-1.5">
                {QUICK_PROMPTS.map((item) => (
                  <motion.button
                    key={item.label}
                    type="button"
                    disabled={loading}
                    variants={reduced ? RAISE_RISE_REDUCED : RAISE_RISE}
                    whileTap={reduced ? undefined : { scale: 0.985 }}
                    transition={SPRING_PRESS}
                    onClick={() =>
                      onSend(focusedNumber ? item.forQuestion(focusedNumber) : item.general)
                    }
                    className="group flex w-full cursor-pointer items-center justify-between rounded-full border border-border/80 bg-card/50 px-3.5 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="size-3.5 text-primary/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={reduced ? { duration: 0.14 } : MESSAGE_POP_UP}
            >
              {msg.role === "user" ? (
                <div className="flex justify-end">
                  <RaiseUserBubble className="max-w-[85%] px-3.5 py-2 text-[14px]">
                    {msg.content}
                  </RaiseUserBubble>
                </div>
              ) : (
                <div className="group flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <RaiseAvatar size="sm" />
                    <span className="text-sm font-semibold text-foreground">Raise</span>
                  </div>
                  <MarkdownRenderer
                    className={cn(
                      "prose dark:prose-invert max-w-none pl-6.5 text-[14px] leading-relaxed text-foreground",
                      "[&_.katex]:text-[0.95em] [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:space-y-1 [&_ol]:my-1.5 [&_ol]:space-y-1",
                      "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs",
                    )}
                  >
                    {msg.content}
                  </MarkdownRenderer>
                  <button
                    type="button"
                    onClick={() => onCopy(msg.id, msg.content)}
                    className="flex cursor-pointer items-center gap-1 pl-6.5 text-[11px] text-muted-foreground opacity-70 transition-opacity hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <CopyLabel copied={copiedMessageId === msg.id} iconClassName="size-3" />
                  </button>
                </div>
              )}
            </motion.div>
          ))}

          <AnimatePresence>{loading && <RaiseThinking key="thinking" />}</AnimatePresence>
          <div ref={endRef} />
        </div>

        {/* Clean Composer Dock */}
        <div className="shrink-0 space-y-2 border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0">About</span>
            <Select
              value={focusedQuestionIndex === null ? "all" : String(focusedQuestionIndex)}
              onValueChange={(val) => onFocusChange(val === "all" ? null : parseInt(val))}
            >
              <SelectTrigger
                size="sm"
                aria-label="Question this is about"
                className="h-7 w-auto cursor-pointer gap-1.5 rounded-full border-border/80 bg-card/50 px-2.5 text-xs font-medium text-foreground shadow-none hover:border-primary/40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                <SelectItem value="all" className="cursor-pointer text-xs">
                  The whole assignment
                </SelectItem>
                {questions.map((q, i) => (
                  <SelectItem key={q.id} value={String(i)} className="cursor-pointer text-xs">
                    Question {i + 1}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end gap-2 rounded-3xl border border-border/80 bg-card/50 p-1.5 transition-colors focus-within:border-primary/50">
            <Textarea
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              aria-label="Message Raise"
              placeholder={
                focusedNumber ? `Ask about Question ${focusedNumber}…` : "Ask for a hint…"
              }
              disabled={loading}
              rows={1}
              className="max-h-[140px] min-h-[36px] resize-none border-0 bg-transparent px-2.5 py-2 text-sm leading-relaxed shadow-none focus-visible:ring-0 dark:bg-transparent"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
            />
            <motion.div
              whileTap={canSend && !reduced ? { scale: 0.93 } : undefined}
              transition={SPRING_PRESS}
            >
              <Button
                aria-label="Send message"
                onClick={() => onSend()}
                disabled={!canSend}
                size="icon"
                className={cn(
                  "size-8 shrink-0 rounded-full transition-colors cursor-pointer",
                  canSend
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-muted text-muted-foreground opacity-60",
                )}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!loading ? (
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
              </Button>
            </motion.div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
