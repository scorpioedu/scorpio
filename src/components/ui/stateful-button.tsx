"use client";
// Idle, loading and success states from beui.dev/components/motion/button/stateful, on our Button
// so every variant, size and the focus ring stay the same.

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { SwapText } from "@/components/motion/swap";
import { Button } from "@/components/ui/button";
import { EASE_OUT, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";

export type ButtonState = "idle" | "loading" | "success";

/**
 * An icon slot that opens and closes its own width, so the label never jumps. The parent
 * AnimatePresence's `custom` says whether to close at once (after a failure).
 */
function IconSlot({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion() ?? false;
  const hidden = reduce
    ? { opacity: 0 }
    : { opacity: 0, width: 0, marginRight: 0, scale: 0.7, filter: "blur(6px)" };
  return (
    <motion.span
      aria-hidden
      variants={{
        exit: (instant: boolean) => ({
          ...hidden,
          transition: reduce || instant ? { duration: 0 } : { duration: 0.16, ease: EASE_OUT },
        }),
      }}
      initial={hidden}
      animate={{
        opacity: 1,
        width: "1rem",
        marginRight: "0.5rem",
        scale: 1,
        filter: "blur(0px)",
        transition: reduce ? { duration: 0 } : SPRING_SWAP,
      }}
      exit="exit"
      className="inline-grid shrink-0 place-items-center overflow-hidden"
    >
      {children}
    </motion.span>
  );
}

/**
 * A button that shows what its action is doing. Give it "success" only when the action really
 * worked and the button stays on screen; see useSavedFlash for forms.
 */
export function StatefulButton({
  state = "idle",
  children,
  loadingText = "Saving…",
  successText = "Saved",
  icon,
  disabled,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children" | "asChild"> & {
  state?: ButtonState;
  children: string;
  loadingText?: string;
  successText?: string;
  /** Leading icon, shown while idle. */
  icon?: React.ReactNode;
}) {
  const label = state === "loading" ? loadingText : state === "success" ? successText : children;
  // Loading straight back to idle means the action failed: the label returns at once, without
  // rolling, so a failure doesn't look like progress.
  const [previous, setPrevious] = React.useState(state);
  const [failed, setFailed] = React.useState(false);
  if (previous !== state) {
    setPrevious(state);
    setFailed(previous === "loading" && state === "idle");
  }
  return (
    <Button
      {...props}
      disabled={disabled || state !== "idle"}
      aria-busy={state === "loading" || undefined}
      // "Saved" is news, not an unavailable action, so it is not dimmed.
      className={cn(className, state === "success" && "disabled:opacity-100")}
    >
      <span aria-live="polite" className="inline-flex items-center justify-center">
        <AnimatePresence initial={false} custom={failed}>
          {state === "loading" ? (
            <IconSlot key="loading">
              <Loader2 className="animate-spin" />
            </IconSlot>
          ) : state === "success" ? (
            <IconSlot key="success">
              <Check />
            </IconSlot>
          ) : icon ? (
            <IconSlot key="idle">{icon}</IconSlot>
          ) : null}
        </AnimatePresence>
        {/* Progress inside one state (an upload percentage) updates in place. */}
        <SwapText value={state === "loading" ? "loading" : label} instant={failed}>
          {label}
        </SwapText>
      </span>
    </Button>
  );
}

/** Loading while `busy`, otherwise idle: for buttons that leave the screen when they succeed. */
export const busyState = (busy: boolean): ButtonState => (busy ? "loading" : "idle");

/**
 * True for a moment after a save that worked: there were unsaved changes when `saving` began and
 * none when it ended. A failed save leaves the form dirty, and a save started with nothing unsaved
 * proves nothing either way, so neither shows as saved.
 */
export function useSavedFlash(saving: boolean, dirty: boolean, ms = 1600) {
  const [was, setWas] = React.useState(saving);
  const [hadChanges, setHadChanges] = React.useState(false);
  const [flash, setFlash] = React.useState(false);
  if (was !== saving) {
    setWas(saving);
    if (saving) setHadChanges(dirty);
    setFlash(was && hadChanges && !dirty);
  }
  React.useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), ms);
    return () => clearTimeout(timer);
  }, [flash, ms]);
  return flash && !dirty && !saving;
}

/** The state of a save button: loading, then success for a moment, then idle. */
export function saveState(saving: boolean, saved: boolean): ButtonState {
  return saving ? "loading" : saved ? "success" : "idle";
}
