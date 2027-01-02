"use client";

import { useState, type ElementType } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";

interface RundownStep {
  title: string;
  description: string;
  icon: ElementType;
  color?: string;
  isSpecial?: boolean;
}

interface RundownDialogProps {
  steps: RundownStep[];
  title: string;
  triggerLabel?: string;
}

export function RundownDialog({
  steps,
  title,
  triggerLabel = "How Scorpio Works",
}: RundownDialogProps) {
  const [index, setIndex] = useState(0);
  const current = Math.min(index, steps.length - 1);
  const step = steps[current];
  if (!step) return null;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) setIndex(0);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Info aria-hidden />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="flex items-center gap-2 px-5 pt-5 pr-12 text-[13px] text-muted-foreground sm:px-6 sm:pt-6">
          <step.icon aria-hidden className="size-4 shrink-0 text-accent-foreground" />
          <DialogTitle className="text-[13px] font-normal">{title}</DialogTitle>
        </div>
        <div
          key={current}
          aria-live="polite"
          className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-3 pb-5 sm:px-6"
        >
          <h3
            aria-label={step.title}
            className="text-xl font-semibold leading-tight tracking-tight"
          >
            {step.title.replace(/^\d+\.\s*/, "")}
          </h3>
          <DialogDescription className="mt-2 leading-relaxed">{step.description}</DialogDescription>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-2 border-t p-4 sm:px-6">
          <span className="text-xs tabular-nums text-muted-foreground">
            {current + 1} of {steps.length}
          </span>
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              className="max-md:h-10"
              disabled={current === 0}
              onClick={() => setIndex(current - 1)}
            >
              <ChevronLeft aria-hidden />
              Previous
            </Button>
            {current < steps.length - 1 ? (
              <Button size="sm" className="max-md:h-10" onClick={() => setIndex(current + 1)}>
                Next
                <ChevronRight aria-hidden />
              </Button>
            ) : (
              <DialogClose asChild>
                <Button size="sm" className="max-md:h-10">
                  Done
                </Button>
              </DialogClose>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
