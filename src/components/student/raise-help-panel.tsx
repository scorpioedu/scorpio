"use client";

import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { RaiseLogo } from "@/components/ui/raise-logo";
import { AnimatePresence, motion } from "framer-motion";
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
import { cn } from "@/lib/utils";

export interface RaiseHelpMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const EASE = [0.22, 1, 0.36, 1] as const;

function RaiseAvatar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary",
        className,
      )}
    >
      <RaiseLogo size={14} />
    </span>
  );
}

function ThinkingLine() {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: EASE }}
      className="flex items-center gap-2.5"
    >
      <motion.span
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <RaiseAvatar />
      </motion.span>
      <motion.span
        className="bg-clip-text text-sm font-medium text-transparent"
        style={{
          backgroundImage:
            "linear-gradient(90deg, var(--muted-foreground) 35%, var(--foreground) 50%, var(--muted-foreground) 65%)",
          backgroundSize: "200% 100%",
        }}
        animate={{ backgroundPosition: ["100% 0%", "-100% 0%"] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
      >
        Working through it…
      </motion.span>
    </motion.div>
  );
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
  const focusedNumber = focusedQuestionIndex === null ? null : focusedQuestionIndex + 1;

  useEffect(() => {
    const container = endRef.current?.parentElement;
    container?.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/80 bg-muted/20 px-3">
        <div className="flex items-center gap-2 pl-1">
          <RaiseLogo size={16} className="text-primary" aria-hidden />
          <h3 className="text-sm font-semibold tracking-tight">Raise</h3>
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
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <ClickIcon icon={AnimatedRotateCcw} className="size-4" />
          </Button>
          <Button
            aria-label="Close Raise"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <ClickIcon icon={AnimatedX} className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-4 py-4">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <RaiseLogo size={16} aria-hidden />
              </div>
              <div className="space-y-1 px-2">
                <p className="text-sm font-semibold text-foreground">Ask for a hint</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Optional. Raise guides your thinking without giving answers.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 pt-1">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    onSend(focusedNumber ? item.forQuestion(focusedNumber) : item.general)
                  }
                  className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50"
                >
                  <span>{item.label}</span>
                  <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) =>
          msg.role === "user" ? (
            <div key={msg.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md border border-primary/15 bg-primary/10 px-3.5 py-2 text-[14px] leading-relaxed text-foreground">
                {msg.content}
              </div>
            </div>
          ) : (
            <div key={msg.id} className="group flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <RaiseAvatar />
                <span className="text-sm font-semibold text-foreground">Raise</span>
              </div>
              <MarkdownRenderer
                className={cn(
                  "prose dark:prose-invert max-w-none pl-9 text-[14px] leading-relaxed text-foreground",
                  "[&_.katex]:text-[0.95em] [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:space-y-1 [&_ol]:my-1.5 [&_ol]:space-y-1",
                  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs",
                )}
              >
                {msg.content}
              </MarkdownRenderer>
              <button
                type="button"
                onClick={() => onCopy(msg.id, msg.content)}
                className="flex cursor-pointer items-center gap-1 pl-9 text-[11px] text-muted-foreground opacity-70 transition-opacity hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
              >
                <CopyLabel copied={copiedMessageId === msg.id} iconClassName="size-3" />
              </button>
            </div>
          ),
        )}

        <AnimatePresence>{loading && <ThinkingLine key="thinking" />}</AnimatePresence>
        <div ref={endRef} />
      </div>

      <div className="shrink-0 space-y-2 border-t border-border/80 bg-muted/15 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="shrink-0">About</span>
          <Select
            value={focusedQuestionIndex === null ? "all" : String(focusedQuestionIndex)}
            onValueChange={(val) => onFocusChange(val === "all" ? null : parseInt(val))}
          >
            <SelectTrigger
              size="sm"
              aria-label="Question this is about"
              className="h-7 w-auto gap-1.5 rounded-full border-border/70 bg-background px-2.5 text-xs font-medium text-foreground shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              <SelectItem value="all" className="text-xs">
                The whole assignment
              </SelectItem>
              {questions.map((q, i) => (
                <SelectItem key={q.id} value={String(i)} className="text-xs">
                  Question {i + 1}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-2xs transition-colors focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/15">
          <Textarea
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            aria-label="Message Raise"
            placeholder={focusedNumber ? `Ask about Question ${focusedNumber}…` : "Ask for a hint…"}
            disabled={loading}
            rows={1}
            className="max-h-[140px] min-h-[36px] resize-none border-0 bg-transparent p-2 text-sm leading-relaxed shadow-none focus-visible:ring-0 dark:bg-transparent"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
          />
          <Button
            aria-label="Send message"
            onClick={() => onSend()}
            disabled={loading || !input.trim()}
            size="icon"
            className="size-8 shrink-0 rounded-full"
          >
            <ClickIcon icon={AnimatedArrowUp} className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
