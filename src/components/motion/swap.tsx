"use client";
// Label and icon swaps from beui.dev/components/motion/action-swap/cascade and .../button/stateful,
// without their own button so they work inside ours.

import { animate, AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { EASE_OUT, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";

const BLUR = "blur(3px)";

const ICON: Variants = {
  initial: { opacity: 0, y: 12, filter: BLUR },
  animate: { opacity: 1, y: 0, filter: "blur(0px)", transition: SPRING_SWAP },
  exit: {
    opacity: 0,
    y: -12,
    filter: BLUR,
    transition: { duration: 0.14, ease: EASE_OUT },
  },
};

/** How long the old label takes to roll away, after which it is removed. */
const LEAVE_MS = 450;

const letters = (label: string) =>
  label.split("").map((char, index) => (
    <span key={index} className="swap-letter" style={{ "--i": index } as CSSProperties}>
      {char}
    </span>
  ));

/**
 * A label that cascades into the next one, letter by letter, its width gliding along. Plain
 * strings only. Text that changes under the same `value` (an upload percentage) updates in place.
 *
 * The letters move with CSS animations, not script: a browser that skips or pauses them still
 * ends with every letter shown, so a label can never be left with letters missing.
 */
export function SwapText({
  children: label,
  value = label,
  instant = false,
  className,
}: {
  children: string;
  value?: string;
  /** Change to the new label at once, with no roll and no width glide. */
  instant?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const outer = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const last = useRef<{ value: string; width: number } | null>(null);
  const [shown, setShown] = useState({ label, value });
  const [leaving, setLeaving] = useState<{ label: string; value: string } | null>(null);
  const [moved, setMoved] = useState(false);
  if (value !== shown.value) {
    setLeaving(instant ? null : shown);
    setShown({ label, value });
    setMoved(!instant);
  } else if (label !== shown.label) {
    setShown({ label, value });
  }

  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => clearTimeout(id);
  }, [leaving]);

  // The width is set only while it glides. At rest the hidden copy sizes the label, so a late font
  // or a zoom can never leave it clipped at an old width.
  useLayoutEffect(() => {
    const el = outer.current;
    const width = measure.current?.offsetWidth ?? 0;
    const from = last.current;
    last.current = width ? { value, width } : null;
    if (!el || reduce || instant || !from || !width) return;
    if (from.value === value || from.width === width) return;
    const clear = () => {
      el.style.width = "";
      el.style.overflow = "";
    };
    el.style.overflow = "hidden";
    const controls = animate(
      el,
      { width: [from.width, width] },
      { ...SPRING_SWAP, onComplete: clear },
    );
    // Whatever happens to the animation, the label is back at its natural width soon after.
    const safety = setTimeout(clear, 900);
    return () => {
      controls.stop();
      clearTimeout(safety);
      clear();
    };
  }, [label, value, reduce, instant]);

  return (
    <span
      ref={outer}
      className={cn("relative inline-block whitespace-nowrap align-bottom", className)}
      // Letters roll in from above and below the line; clip those edges only.
      style={{ clipPath: "inset(0 -999px)" }}
    >
      <span ref={measure} aria-hidden className="invisible inline-block whitespace-nowrap">
        {letters(shown.label)}
      </span>
      {/* Letters are decorative fragments; readers get the whole label. */}
      <span className="sr-only">{shown.label}</span>
      {leaving ? (
        <span key={`out-${leaving.value}`} aria-hidden className="swap-out absolute left-0 top-0">
          {letters(leaving.label)}
        </span>
      ) : null}
      <span
        key={`in-${shown.value}`}
        aria-hidden
        className={cn("absolute left-0 top-0", moved && "swap-in")}
      >
        {letters(shown.label)}
      </span>
    </span>
  );
}

/**
 * An icon that rolls into the next one when `value` changes. Use plain Lucide icons inside: a
 * ClickIcon would play its own animation on top of the roll.
 */
export function SwapIcon({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <span
      data-swap-icon=""
      aria-hidden
      className={cn(
        // Each layer fills the box: in a grid the icon kept its own 24px and was cut off.
        "relative inline-block shrink-0 overflow-hidden [&_svg]:size-full!",
        className ?? "size-4",
      )}
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={value}
          variants={ICON}
          initial={reduce ? false : "initial"}
          animate="animate"
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : "exit"}
          className="absolute inset-0 block"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
