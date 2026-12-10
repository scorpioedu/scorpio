"use client";

// The row of question numbers in the assignment's top bar: filled once a question has an answer,
// green or red once it is graded. A number jumps to its question.
import { cn } from "@/lib/utils";

export interface QuestionNavItem {
  id: string;
  number: number;
  answered: boolean;
  result: "right" | "partial" | "wrong" | null;
}

export function QuestionNav({ items }: { items: QuestionNavItem[] }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="Questions" className="min-w-0 overflow-x-auto">
      <ol className="mx-auto flex w-fit items-center gap-1 py-0.5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById(`question-${item.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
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
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-medium tabular-nums transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                item.result === "right" && "border-emerald-600 bg-emerald-600 text-white",
                item.result === "partial" && "border-amber-500 bg-amber-500 text-white",
                item.result === "wrong" && "border-destructive bg-destructive text-white",
                !item.result &&
                  (item.answered
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"),
              )}
            >
              {item.number}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
