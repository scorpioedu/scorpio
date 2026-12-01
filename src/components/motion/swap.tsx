"use client";
// Label and icon swaps from beui.dev/components/motion/action-swap/cascade and .../button/stateful,
// without their own button so they work inside ours.

import { animate, AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { EASE_OUT, SPRING_SWAP } from "@/lib/ease";
import { cn } from "@/lib/utils";

// Cascade rolls the label one letter at a time, left to right. The leaving and landing strings
// overlap as separate layers, so letter widths never jitter.
const STAGGER = 0.025;
const BLUR = "blur(3px)";

const LETTER: Variants = {
  initial: { opacity: 0, y: "105%", filter: BLUR },
  animate: (delay: number = 0) => ({
    opacity: 1,
    y: "0%",
    filter: "blur(0px)",
    transition: { ...SPRING_SWAP, delay },
  }),
  exit: (delay: number = 0) => ({
    opacity: 0,
    y: "-105%",
    filter: BLUR,
    transition: { duration: 0.16, ease: EASE_OUT, delay: delay * 0.5 },
  }),
};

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

const letters = (label: string) =>
  label.split("").map((char, index) => (
    <span key={index} className="inline-block whitespace-pre">
      {char}
    </span>
  ));

/**
 * A label that cascades into the next one, its width gliding along. Plain strings only. Text that
 * changes under the same `value` (an upload percentage) updates in place without a cascade.
 */
export function SwapText({
  children: label,
  value = label,
  className,
}: {
  children: string;
  value?: string;
  className?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const outer = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const last = useRef<{ value: string; width: number } | null>(null);

  // The width is set only while it glides. At rest the hidden copy sizes the label, so a late font
  // or a zoom can never leave it clipped at an old width.
  useLayoutEffect(() => {
    const el = outer.current;
    const width = measure.current?.offsetWidth ?? 0;
    const from = last.current;
    last.current = width ? { value, width } : null;
    if (!el || reduce || !from || !width) return;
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
    return () => {
      controls.stop();
      clear();
    };
  }, [label, value, reduce]);

  return (
    <span
      ref={outer}
      className={cn("relative inline-block whitespace-nowrap align-bottom", className)}
      // Letters roll in from above and below the line; clip those edges only.
      style={{ clipPath: "inset(0 -999px)" }}
    >
      <span ref={measure} aria-hidden className="invisible inline-block whitespace-nowrap">
        {letters(label)}
      </span>
      {/* Letters are decorative fragments; readers get the whole label. */}
      <span className="sr-only">{label}</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={value}
          aria-hidden
          initial={reduce ? false : "initial"}
          animate="animate"
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : "exit"}
          className="absolute left-0 top-0 inline-block whitespace-pre"
        >
          {label.split("").map((char, index) =>
            reduce ? (
              <span key={index} className="inline-block whitespace-pre">
                {char}
              </span>
            ) : (
              <motion.span
                key={index}
                custom={index * STAGGER}
                variants={LETTER}
                // Own states: a label that swaps away and straight back re-enters mid-exit, and
                // only owned targets are restored.
                initial="initial"
                animate="animate"
                exit="exit"
                className="inline-block whitespace-pre"
              >
                {char}
              </motion.span>
            ),
          )}
        </motion.span>
      </AnimatePresence>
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
