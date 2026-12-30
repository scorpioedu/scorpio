"use client";

// The row of question numbers in the assignment's top bar: filled once a question has an answer,
// green or red once it is graded. A number jumps to its question.
import { useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

export interface QuestionNavItem {
  id: string;
  number: number;
  answered: boolean;
  result: "right" | "partial" | "wrong" | null;
}

export function QuestionNav({
  items,
  current,
  onJump,
}: {
  items: QuestionNavItem[];
  current: number;
  onJump: (index: number) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rail.current;
    const active = el?.querySelector<HTMLButtonElement>("button[aria-current]");
    if (!el || !active) return;
    // The rail also shrinks when a student opens the hint panel or rotates a phone.
    const reveal = () => {
      el.scrollLeft = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    return () => observer.disconnect();
  }, [current]);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Questions" className="min-w-0">
      <div ref={rail} className="relative overflow-x-auto">
        <ol className="flex w-fit items-center @2xl:mx-auto">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onJump(item.number - 1)}
                aria-current={item.number === current + 1 ? "step" : undefined}
                className="group grid size-11 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                aria-label={`Question ${item.number}${
                  item.result === "right"
                    ? ", correct"
                    : item.result === "partial"
                      ? ", partly correct"
                      : item.result === "wrong"
                        ? ", not yet correct"
                        : item.answered
                          ? ", answered"
                          : ", not answered"
                }`}
              >
                <span
                  className={cn(
                    "grid size-8 place-items-center rounded-full border text-sm font-medium tabular-nums transition-colors group-hover:border-primary",
                    item.number === current + 1 &&
                      "ring-2 ring-primary/35 ring-offset-2 ring-offset-background",
                    item.result === "right" &&
                      "border-transparent bg-emerald-600/10 text-emerald-700 dark:text-emerald-300",
                    item.result === "partial" &&
                      "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200",
                    item.result === "wrong" &&
                      "border-orange-500/60 bg-orange-500/10 text-orange-800 dark:text-orange-300",
                    !item.result &&
                      (item.number === current + 1
                        ? "bg-primary text-primary-foreground border-primary"
                        : item.answered
                          ? "border-primary/20 bg-primary/10 text-primary"
                          : "text-muted-foreground"),
                  )}
                >
                  {item.number}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
