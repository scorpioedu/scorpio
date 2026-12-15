"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  Compass,
  LayoutTemplate,
  Link2,
  Paintbrush,
  PenTool,
  Shapes,
  Sigma,
  StickyNote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const CANVAS_TOUR_STORAGE_KEY = "scorpio:canvas-tour-seen:v1";

interface TourStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  visual: React.ReactNode;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    badge: "1 / 5",
    title: "Welcome to Blend",
    description: "Blend live diagrams, formulas, and notes together on one workspace.",
    tips: ["Drag the grid to pan.", "Scroll to zoom."],
    visual: (
      <div className="flex items-center justify-center gap-3 rounded-xl border border-border/80 bg-muted/30 p-4">
        <div className="flex flex-col items-center gap-1 rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs">
          <Shapes className="size-5 text-primary" />
          <span className="text-[11px] font-medium">Diagrams</span>
        </div>
        <ArrowRight className="size-4 text-muted-foreground" />
        <div className="flex flex-col items-center gap-1 rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs">
          <Sigma className="size-5 text-primary" />
          <span className="text-[11px] font-medium">Formulas</span>
        </div>
        <ArrowRight className="size-4 text-muted-foreground" />
        <div className="flex flex-col items-center gap-1 rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs">
          <StickyNote className="size-5 text-amber-500" />
          <span className="text-[11px] font-medium">Notes</span>
        </div>
      </div>
    ),
  },
  {
    id: "wiring",
    badge: "2 / 5",
    title: "Connect Tiles with Wires",
    description: "Link an output circle to an input square so numbers update live.",
    tips: [
      "Click a circle (right) → click a square (left).",
      "Click a wire or its × to remove it.",
    ],
    visual: (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-muted/30 p-4">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-xs">
          <span className="font-mono font-semibold text-primary">I = 2 A</span>
          <span className="size-3 rounded-full border-2 border-primary bg-primary" />
        </div>
        <div className="flex items-center gap-1 text-primary">
          <div className="h-0.5 w-8 rounded-full bg-primary" />
          <Link2 className="size-4" />
          <div className="h-0.5 w-8 rounded-full bg-primary" />
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-xs">
          <span className="size-3 rounded-[4px] border-2 border-primary bg-primary" />
          <span className="font-mono">P = I · V</span>
        </div>
      </div>
    ),
  },
  {
    id: "dock",
    badge: "3 / 5",
    title: "Add Tiles & Sketch",
    description: "Use the bottom Dock to draw or drop new tiles.",
    tips: [
      "Arrows & lines: click start, then click end.",
      "Eraser: drag over any stroke to erase.",
    ],
    visual: (
      <div className="flex items-center justify-center rounded-xl border border-border/80 bg-muted/30 p-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 shadow-sm">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <PenTool className="size-4" />
          </span>
          <span className="h-4 w-px bg-border" />
          <span className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground">
            <Shapes className="size-4" />
          </span>
          <span className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground">
            <Sigma className="size-4" />
          </span>
          <span className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground">
            <StickyNote className="size-4" />
          </span>
        </div>
      </div>
    ),
  },
  {
    id: "notes",
    badge: "4 / 5",
    title: "Rich Math Notes",
    description: "Click a Note tile to type math and open the floating formula bar.",
    tips: ["Type 3/4, x^2, or \\theta for instant math.", "Pick a color dot to organize notes."],
    visual: (
      <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 p-3.5 text-xs dark:border-amber-800/60 dark:bg-amber-950/25">
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
          <span>Derivation Note</span>
          <span className="flex gap-1">
            <span className="size-2.5 rounded-full bg-amber-400" />
            <span className="size-2.5 rounded-full bg-sky-400" />
            <span className="size-2.5 rounded-full bg-emerald-400" />
          </span>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">F = ma · v² = u² + 2as</p>
      </div>
    ),
  },
  {
    id: "templates-tidy",
    badge: "5 / 5",
    title: "Templates, Tidy & Undo",
    description: "Everything autosaves as you work.",
    tips: [
      "Templates (top bar) load ready-made physics labs.",
      "Paintbrush (bottom-right) tidies your layout; ⌘Z undoes.",
    ],
    visual: (
      <div className="flex items-center justify-center gap-2.5 rounded-xl border border-border/80 bg-muted/30 p-4 text-xs">
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 font-medium shadow-xs">
          <LayoutTemplate className="size-3.5 text-primary" />
          Templates
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 font-medium shadow-xs">
          <Paintbrush className="size-3.5 text-primary" />
          Tidy
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 font-medium shadow-xs">
          <Compass className="size-3.5 text-primary" />
          Fit
        </div>
      </div>
    ),
  },
];

interface CanvasTourProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CanvasTour({ open, onOpenChange }: CanvasTourProps) {
  const [stepIndex, setStepIndex] = React.useState(0);
  const reducedMotion = useReducedMotion() ?? false;
  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const markSeenAndClose = () => {
    try {
      window.localStorage.setItem(CANVAS_TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
    onOpenChange(false);
    setStepIndex(0);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          markSeenAndClose();
        } else {
          setStepIndex(0);
          onOpenChange(true);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg p-6">
        <DialogHeader className="space-y-2">
          <div className="flex items-center justify-between pr-6">
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {step.badge}
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  className={cn(
                    "h-2 cursor-pointer rounded-full transition-all",
                    idx === stepIndex ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30",
                  )}
                />
              ))}
            </div>
          </div>
          <DialogTitle className="pt-1 text-xl">{step.title}</DialogTitle>
          <DialogDescription className="text-sm">{step.description}</DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-4 py-2"
          >
            {step.visual}
            <ul className="space-y-2 text-sm text-muted-foreground">
              {step.tips.map((tip) => (
                <li key={tip} className="flex items-center gap-2.5">
                  <span className="size-1.5 shrink-0 rounded-full bg-primary/70" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="cursor-pointer text-muted-foreground"
            onClick={markSeenAndClose}
          >
            Skip
          </Button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer gap-1"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="size-4" />
                Back
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="cursor-pointer gap-1"
              onClick={() => {
                if (isLast) markSeenAndClose();
                else setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
              }}
            >
              {isLast ? "Done" : "Next"}
              {!isLast && <ArrowRight className="size-4" />}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
