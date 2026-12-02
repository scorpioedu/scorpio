"use client";
// Motion from beui.dev/components/motion/switch, on our own button so <Label htmlFor>,
// aria-describedby and the rest of the button props keep working.

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";

// Heavy, deliberate thumb: high mass keeps the travel weighty without wobble.
const THUMB_SPRING = { type: "spring", stiffness: 800, damping: 80, mass: 4 } as const;
const THUMB = 16;
/** How far the thumb stretches toward the other side while it is held. */
const STRETCH = 3;
const OFF_X = 1;
const ON_X = 17;

/**
 * An on/off toggle for a setting that takes effect at once. A real button with role="switch", so a
 * <Label htmlFor> toggles it and Space or Enter work without extra code.
 */
function Switch({
  checked,
  onCheckedChange,
  className,
  disabled,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  ...props
}: Omit<React.ComponentProps<"button">, "onChange" | "role" | "type"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const reduce = useReducedMotion() ?? false;
  const [pressed, setPressed] = React.useState(false);
  const state = checked ? "checked" : "unchecked";
  const held = pressed && !disabled && !reduce;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="switch"
      data-state={state}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      onPointerDown={(event) => {
        setPressed(true);
        onPointerDown?.(event);
      }}
      onPointerUp={(event) => {
        setPressed(false);
        onPointerUp?.(event);
      }}
      onPointerLeave={(event) => {
        setPressed(false);
        onPointerLeave?.(event);
      }}
      onPointerCancel={(event) => {
        setPressed(false);
        onPointerCancel?.(event);
      }}
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent shadow-xs transition-colors duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80",
        className,
      )}
      {...props}
    >
      {/* x and width, not a layout animation: a layout one also chases the switch when the page or
          dialog around it moves. */}
      <motion.span
        data-slot="switch-thumb"
        data-state={state}
        initial={false}
        animate={{
          x: checked ? ON_X - (held ? STRETCH : 0) : OFF_X,
          width: held ? THUMB + STRETCH : THUMB,
        }}
        transition={reduce ? { duration: 0 } : THUMB_SPRING}
        className="pointer-events-none block h-4 rounded-full bg-background shadow-sm dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground"
      />
    </button>
  );
}

export { Switch };
