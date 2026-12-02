"use client";

import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { motion } from "framer-motion";

import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

// One id per group, so the dot glides from the old choice to the new one
// (beui.dev/components/motion/radio) and never jumps to another group.
const RadioGroupContext = React.createContext<string | null>(null);

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  const id = `radio-dot-${React.useId()}`;
  return (
    <RadioGroupContext.Provider value={id}>
      <RadioGroupPrimitive.Root
        data-slot="radio-group"
        className={cn("grid gap-3", className)}
        {...props}
      />
    </RadioGroupContext.Provider>
  );
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  const layoutId = React.useContext(RadioGroupContext);
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        "border-input text-primary focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 aspect-square size-4 shrink-0 cursor-pointer rounded-full border shadow-xs transition-[color,box-shadow,border-color,scale] outline-none focus-visible:ring-[3px] enabled:active:scale-90 motion-reduce:enabled:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="relative flex size-full items-center justify-center"
      >
        <motion.span
          layoutId={layoutId ?? undefined}
          transition={SPRING_LAYOUT}
          className="block size-2 rounded-full bg-primary"
        />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };
