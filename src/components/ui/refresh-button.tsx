"use client";
// Arrows from beui.dev/micro-interactions/refresh-button: a press winds them back, they spin up,
// the arc breathes while it loads, and the spin coasts to land upright before a check says Updated.
// Controlled by the page's own `loading`, so it shows the load that is really happening.

import * as React from "react";
import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from "framer-motion";
import { SwapText } from "@/components/motion/swap";
import { Button } from "@/components/ui/button";
import { EASE_IN, EASE_IN_OUT, EASE_OUT, SPRING_PRESS } from "@/lib/ease";
import { cn } from "@/lib/utils";

type Phase = "idle" | "refreshing" | "settling" | "updated";

const UPDATED_MS = 1600;
const EXIT = { duration: 0.14, ease: EASE_OUT } as const;
const FADE = { duration: 0.16, ease: EASE_OUT } as const;
const DRAW = { duration: 0.28, ease: EASE_OUT, delay: 0.06 } as const;
// A short pull back before it goes, like winding a cord.
const WIND = { angle: -40, duration: 0.18 } as const;
const SPIN_UP = { duration: 0.5, ease: EASE_IN } as const;
const TURN_SECONDS = 0.6;
const SETTLE = { duration: 0.65, ease: EASE_OUT } as const;
const BREATHE = { duration: 1.1, ease: EASE_IN_OUT, repeat: Infinity } as const;

/**
 * Refresh that shows the load it starts. It spins while `loading`; when a load the button started
 * ends without `failed`, it lands and says Updated. A load the page started on its own just spins.
 */
export function RefreshButton({
  loading,
  failed = false,
  onClick,
  iconOnly = false,
  label = "Refresh",
  className,
  variant = "outline",
  size = "sm",
}: {
  loading: boolean;
  /** True when the last load failed: the button goes back to Refresh instead of Updated. */
  failed?: boolean;
  onClick: () => void;
  iconOnly?: boolean;
  label?: string;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const reduce = useReducedMotion() ?? false;
  const [phase, setPhase] = React.useState<Phase>(loading ? "refreshing" : "idle");
  const [asked, setAsked] = React.useState(false);
  const rotate = useMotionValue(0);
  const spin = React.useRef<AnimationPlaybackControls | null>(null);

  // Follow the page's loading flag.
  const [wasLoading, setWasLoading] = React.useState(loading);
  if (wasLoading !== loading) {
    setWasLoading(loading);
    if (loading) setPhase("refreshing");
    // A page may load twice for one press (a reload that sets off a second fetch), so the press
    // counts until the button has said Updated or gone back to Refresh.
    else if (asked && !failed) setPhase(reduce ? "updated" : "settling");
    else {
      setPhase("idle");
      setAsked(false);
    }
  }

  // A press that started no load (the page had nothing to load yet) is forgotten, so a later load
  // the page starts by itself never ends in "Updated".
  React.useEffect(() => {
    if (!asked || phase !== "idle") return;
    const id = setTimeout(() => setAsked(false), 1000);
    return () => clearTimeout(id);
  }, [asked, phase]);

  React.useEffect(() => {
    if (phase === "refreshing" && !reduce) {
      let cancelled = false;
      const run = async () => {
        spin.current = animate(rotate, rotate.get() + WIND.angle, {
          duration: WIND.duration,
          ease: EASE_OUT,
        });
        await spin.current;
        if (cancelled) return;
        const from = rotate.get();
        spin.current = animate(rotate, from + 400, SPIN_UP);
        await spin.current;
        if (cancelled) return;
        const at = rotate.get();
        spin.current = animate(rotate, [at, at + 360], {
          duration: TURN_SECONDS,
          ease: "linear",
          repeat: Infinity,
        });
      };
      void run();
      return () => {
        cancelled = true;
        spin.current?.stop();
      };
    }
    if (phase === "settling") {
      // At least half a turn more, so the stop reads as coasting, landing upright.
      const target = Math.ceil((rotate.get() + 180) / 360) * 360;
      const controls = animate(rotate, target, SETTLE);
      void controls.then(() => setPhase("updated"));
      return () => controls.stop();
    }
    if (phase === "idle" && !reduce) {
      // A load that ended without "Updated" still lands upright.
      const controls = animate(rotate, Math.ceil(rotate.get() / 360) * 360, SETTLE);
      return () => controls.stop();
    }
    if (phase === "updated") {
      const id = setTimeout(() => {
        setPhase("idle");
        setAsked(false);
      }, UPDATED_MS);
      return () => clearTimeout(id);
    }
  }, [phase, reduce, rotate]);

  const busy = phase === "refreshing" || phase === "settling";
  const working = phase === "refreshing" && !reduce;
  const text = phase === "updated" ? "Updated" : busy ? "Refreshing" : label;

  return (
    <Button
      variant={variant}
      size={iconOnly ? "icon-sm" : size}
      aria-busy={busy || undefined}
      aria-label={iconOnly ? text : undefined}
      disabled={busy}
      onClick={() => {
        setAsked(true);
        onClick();
      }}
      className={cn(
        "disabled:opacity-100",
        busy && "text-muted-foreground",
        phase === "updated" && "border-primary/30 bg-primary/10 text-primary hover:bg-primary/10",
        className,
      )}
    >
      <span data-swap-icon="" aria-hidden className="relative inline-flex size-3.5 shrink-0">
        <AnimatePresence initial={false}>
          {phase === "updated" ? (
            <motion.svg
              key="updated"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="absolute inset-0 size-full!"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: EXIT }
                  : { opacity: 0, scale: 0.6, transition: EXIT }
              }
              transition={reduce ? FADE : { scale: SPRING_PRESS, opacity: FADE }}
            >
              <motion.path
                d="M4.5 12.5l5 5L19.5 7"
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={reduce ? { duration: 0 } : DRAW}
              />
            </motion.svg>
          ) : (
            <motion.svg
              key="arrows"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="absolute inset-0 size-full!"
              style={{ rotate }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: EXIT }
                  : { opacity: 0, scale: 0.6, transition: EXIT }
              }
              transition={reduce ? FADE : { scale: SPRING_PRESS, opacity: FADE }}
            >
              <motion.path
                d="M21 12a9 9 0 1 1-2.64-6.36L21 8"
                initial={false}
                animate={working ? { pathLength: [0.9, 0.3, 0.9] } : { pathLength: 1 }}
                transition={
                  working ? { ...BREATHE, delay: WIND.duration } : { duration: 0.3, ease: EASE_OUT }
                }
              />
              {/* The arrowhead tucks away while it spins and clicks back in at the end. */}
              <motion.path
                d="M21 3v5h-5"
                style={{ transformBox: "fill-box", originX: 1, originY: 1 }}
                initial={false}
                animate={working ? { opacity: 0, scale: 0.4 } : { opacity: 1, scale: 1 }}
                transition={
                  working
                    ? { duration: 0.14, ease: EASE_IN, delay: WIND.duration }
                    : { scale: { ...SPRING_PRESS, delay: 0.3 }, opacity: { ...FADE, delay: 0.3 } }
                }
              />
            </motion.svg>
          )}
        </AnimatePresence>
      </span>
      {!iconOnly && <SwapText>{text}</SwapText>}
      <span className="sr-only" aria-live="polite">
        {phase === "updated" ? "Updated" : ""}
      </span>
    </Button>
  );
}
