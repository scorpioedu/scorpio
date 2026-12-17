"use client";

// Minimal agent primitives adapted from beui.dev/components/agents (prompt-input, message,
// message-bubble, thinking-shimmer), using Scorpio's --primary accent and lib/ease.ts tokens.
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_OUT, SPRING_LAYOUT, SPRING_PRESS, SPRING_SWAP } from "@/lib/ease";
import { RaiseLogo } from "@/components/ui/raise-logo";
import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowUpIcon as AnimatedArrowUp } from "@animateicons/react/lucide/arrow-up-icon";
import { MicIcon as AnimatedMic } from "@animateicons/react/lucide/mic-icon";
import { MicOffIcon as AnimatedMicOff } from "@animateicons/react/lucide/mic-off-icon";
import {
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/prompt-kit/prompt-input";
import { cn } from "@/lib/utils";

/** Trailing-edge pop-up spring for newly mounted chat rows (beui.dev/components/agents/message). */
export const MESSAGE_POP_UP = {
  type: "spring",
  stiffness: 480,
  damping: 32,
  mass: 0.62,
} as const;

export const RAISE_RISE = {
  hidden: { opacity: 0, y: 8 },
  shown: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_OUT },
  },
};

export const RAISE_RISE_REDUCED = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: 0.14 } },
};

/** Sweeping hairline physics contour arcs — crisp toward the sides, softly blurred near the middle. */
export function RaiseContourBackdrop({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  const paths = (
    <svg
      viewBox="0 0 1200 720"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      className="size-full"
    >
      <motion.path
        d="M -80 560 C 260 220, 740 120, 1280 280"
        stroke="currentColor"
        strokeWidth="0.9"
        className="text-foreground/[0.06] dark:text-foreground/[0.07]"
        initial={reduced ? { opacity: 1 } : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.1, ease: EASE_OUT }}
      />
      <motion.path
        d="M -60 660 C 310 340, 780 250, 1260 400"
        stroke="currentColor"
        strokeWidth="0.9"
        className="text-primary/[0.14] dark:text-primary/[0.18]"
        initial={reduced ? { opacity: 1 } : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.25, delay: 0.08, ease: EASE_OUT }}
      />
      <motion.path
        d="M 140 -40 C 380 240, 820 420, 1260 560"
        stroke="currentColor"
        strokeWidth="0.85"
        className="text-foreground/[0.045] dark:text-foreground/[0.055]"
        initial={reduced ? { opacity: 1 } : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.3, delay: 0.14, ease: EASE_OUT }}
      />
    </svg>
  );

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{
        maskImage: "radial-gradient(ellipse 80% 75% at 50% 48%, black 35%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(ellipse 80% 75% at 50% 48%, black 35%, transparent 100%)",
      }}
    >
      {/* Crisp lines toward the outer sides */}
      <div
        className="absolute inset-0"
        style={{
          maskImage:
            "radial-gradient(ellipse 36% 34% at 50% 48%, transparent 0%, transparent 35%, black 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 36% 34% at 50% 48%, transparent 0%, transparent 35%, black 100%)",
        }}
      >
        {paths}
      </div>

      {/* Gently softened lines passing behind the center */}
      <div
        className="absolute inset-0 blur-[1.25px] opacity-80"
        style={{
          maskImage:
            "radial-gradient(ellipse 42% 40% at 50% 48%, black 0%, black 40%, transparent 90%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 42% 40% at 50% 48%, black 0%, black 40%, transparent 90%)",
        }}
      >
        {paths}
      </div>
    </div>
  );
}

/** Bare Raise hand mark in the theme accent (no circle or badge container). */
export function RaiseAvatar({
  size = "sm",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const logoSize = size === "lg" ? 26 : size === "md" ? 22 : 18;

  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center text-primary", className)}
    >
      <RaiseLogo size={logoSize} />
    </span>
  );
}

/** Inline thinking shimmer (beui.dev/components/agents/thinking-shimmer). */
export function RaiseThinking({ label = "Working through it…" }: { label?: string }) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      role="status"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      className="flex items-center gap-2.5"
    >
      <RaiseAvatar size="sm" />
      <motion.span
        className="bg-clip-text text-sm font-medium text-transparent"
        style={{
          backgroundImage:
            "linear-gradient(90deg, var(--muted-foreground) 32%, var(--primary) 50%, var(--muted-foreground) 68%)",
          backgroundSize: "220% 100%",
        }}
        animate={reduced ? undefined : { backgroundPosition: ["110% 0%", "-110% 0%"] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
      >
        {label}
      </motion.span>
    </motion.div>
  );
}

export interface RaiseModeOption<T extends string = string> {
  value: T;
  label: string;
  hint: string;
}

/** Segmented pill toggle with a spring-gliding primary-tinted indicator. */
export function RaiseModePill<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = "Kind of help",
}: {
  options: readonly RaiseModeOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  const layoutId = React.useId();
  const reduced = useReducedMotion();

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="relative inline-flex items-center rounded-full bg-muted/80 p-0.5"
    >
      {options.map((item) => {
        const active = value === item.value;
        return (
          <button
            key={item.value}
            type="button"
            title={item.hint}
            onClick={() => onChange(item.value)}
            aria-pressed={active}
            className={cn(
              "relative cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              active ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={`raise-mode-${layoutId}`}
                transition={reduced ? { duration: 0 } : SPRING_LAYOUT}
                className="pointer-events-none absolute inset-0 rounded-full bg-background ring-1 ring-inset ring-primary/25 shadow-2xs"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Crisp solid primary user message bubble (beui.dev/components/agents/message-bubble). */
export function RaiseUserBubble({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-[14.5px] leading-relaxed text-primary-foreground whitespace-pre-wrap",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Clean auto-growing composer (beui.dev/components/agents/prompt-input). */
export function RaiseComposer({
  value,
  onValueChange,
  onSubmit,
  isLoading,
  placeholder,
  leftSlot,
  isRecording = false,
  onToggleVoice,
  className,
}: {
  value: string;
  onValueChange: (val: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  placeholder: string;
  leftSlot?: React.ReactNode;
  isRecording?: boolean;
  onToggleVoice?: () => void;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const canSend = Boolean(value.trim()) && !isLoading;

  return (
    <PromptInput
      isLoading={isLoading}
      value={value}
      onValueChange={onValueChange}
      onSubmit={onSubmit}
      className={cn(
        "relative w-full rounded-3xl border border-border/80 bg-card/50 p-2 transition-colors focus-within:border-primary/50 focus-within:ring-0",
        className,
      )}
    >
      <div className="flex flex-col">
        <PromptInputTextarea
          aria-label="Message Raise"
          placeholder={placeholder}
          className="min-h-[44px] bg-transparent px-3 pt-2 pb-1 text-sm leading-6 placeholder:text-muted-foreground/60"
        />

        <PromptInputActions className="mt-1 flex w-full items-center justify-between gap-2 px-1 pb-0.5">
          <div className="flex items-center gap-1.5">{leftSlot}</div>

          <div className="flex items-center gap-1">
            {onToggleVoice && (
              <PromptInputAction tooltip={isRecording ? "Stop listening" : "Voice input"}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "size-8 rounded-full text-muted-foreground hover:text-foreground cursor-pointer",
                    isRecording &&
                      "bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive",
                  )}
                  aria-label={isRecording ? "Stop listening" : "Voice input"}
                  onClick={onToggleVoice}
                >
                  {isRecording ? (
                    <ClickIcon icon={AnimatedMicOff} size={15} />
                  ) : (
                    <ClickIcon icon={AnimatedMic} size={15} />
                  )}
                </Button>
              </PromptInputAction>
            )}

            <motion.div
              whileTap={canSend && !reduced ? { scale: 0.93 } : undefined}
              transition={SPRING_PRESS}
            >
              <Button
                type="button"
                size="icon"
                aria-label="Send message"
                disabled={!canSend}
                onClick={onSubmit}
                className={cn(
                  "size-8 rounded-full transition-colors cursor-pointer",
                  canSend
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-muted text-muted-foreground opacity-60",
                )}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!isLoading ? (
                    <motion.span
                      key="send"
                      initial={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.75 }}
                      transition={SPRING_SWAP}
                      className="flex items-center justify-center"
                    >
                      <ClickIcon icon={AnimatedArrowUp} size={15} />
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
        </PromptInputActions>
      </div>
    </PromptInput>
  );
}

/** Compact pill starter chip for an uncluttered welcome screen. */
export function RaiseStarterPill({
  tag,
  icon: Icon,
  prompt,
  onClick,
}: {
  tag: string;
  icon: React.ComponentType<{ className?: string }>;
  prompt: string;
  onClick: () => void;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      title={prompt}
      variants={reduced ? RAISE_RISE_REDUCED : RAISE_RISE}
      whileHover={reduced ? undefined : { y: -1 }}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      transition={SPRING_PRESS}
      onClick={onClick}
      className={cn(
        "group inline-flex cursor-pointer items-center gap-2 rounded-full border border-border/80 bg-card/50 px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors",
        "hover:border-primary/40 hover:bg-primary/[0.06] hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
      )}
    >
      <Icon className="size-3.5 text-primary transition-transform group-hover:scale-105" />
      <span>{tag}</span>
    </motion.button>
  );
}

/** Pill follow-up chips with primary hover accent. */
export function RaiseFollowUpPills({
  items,
  onSelect,
  className,
}: {
  items: readonly string[];
  onSelect: (text: string) => void;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial="hidden"
      animate="shown"
      variants={{ shown: { transition: { staggerChildren: reduced ? 0 : 0.04 } } }}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {items.map((text) => (
        <motion.button
          key={text}
          type="button"
          variants={reduced ? RAISE_RISE_REDUCED : RAISE_RISE}
          whileTap={reduced ? undefined : { scale: 0.97 }}
          transition={SPRING_PRESS}
          onClick={() => onSelect(text)}
          className="cursor-pointer rounded-full border border-border/80 bg-card/50 px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {text}
        </motion.button>
      ))}
    </motion.div>
  );
}
