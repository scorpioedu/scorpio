"use client";
// Radix checkbox with the draw-on mark of beui.dev/components/motion/checkbox. The mark is drawn in
// CSS from Radix's data-state, so long tables of checkboxes carry no animation code each.

import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

import { cn } from "@/lib/utils";

// Each path is one unit long, so an offset of 1 hides it and 0 draws it in full.
const PATH =
  "opacity-0 [stroke-dasharray:1] [stroke-dashoffset:1] transition-[stroke-dashoffset,opacity] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none";

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/checkbox peer border-input dark:bg-input/30 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground dark:data-[state=indeterminate]:bg-primary data-[state=indeterminate]:border-primary focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive size-4 shrink-0 cursor-pointer rounded-[6px] border shadow-xs transition-[color,background-color,border-color,box-shadow,scale] duration-200 outline-none focus-visible:ring-[3px] enabled:active:scale-[0.92] motion-reduce:enabled:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        forceMount
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          className="size-3.5 scale-50 opacity-0 blur-[2px] transition-[scale,opacity,filter] duration-[160ms] group-data-[state=checked]/checkbox:scale-100 group-data-[state=checked]/checkbox:opacity-100 group-data-[state=checked]/checkbox:blur-none group-data-[state=indeterminate]/checkbox:scale-100 group-data-[state=indeterminate]/checkbox:opacity-100 group-data-[state=indeterminate]/checkbox:blur-none motion-reduce:transition-none"
        >
          <path
            d="M5 13l4 4L19 7"
            pathLength={1}
            className={cn(
              PATH,
              "group-data-[state=checked]/checkbox:opacity-100 group-data-[state=checked]/checkbox:[stroke-dashoffset:0] group-data-[state=checked]/checkbox:delay-[40ms] group-data-[state=checked]/checkbox:duration-300",
            )}
          />
          <path
            d="M6 12h12"
            pathLength={1}
            className={cn(
              PATH,
              "group-data-[state=indeterminate]/checkbox:opacity-100 group-data-[state=indeterminate]/checkbox:[stroke-dashoffset:0] group-data-[state=indeterminate]/checkbox:delay-[40ms] group-data-[state=indeterminate]/checkbox:duration-200",
            )}
          />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
