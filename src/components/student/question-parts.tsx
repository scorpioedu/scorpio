"use client";

// A problem as students see it, shared by the student assignment page and the teacher's student
// preview so the two never drift: the stem, and the choices of a multiple-choice or true/false
// question (one row per choice with its letter). Both go through the Markdown renderer, so $…$ and
// $$…$$ math typesets and ```dg diagrams draw. After grading the picked row and the right one are
// marked, as in Study practice.
import { Check, X } from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { cn } from "@/lib/utils";

/** The question text: Markdown with math and diagrams. */
export function QuestionStem({ children }: { children: string }) {
  return (
    <MarkdownRenderer className="prose prose-sm dark:prose-invert max-w-none text-[15px] leading-relaxed text-foreground [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden">
      {children}
    </MarkdownRenderer>
  );
}

export type ChoiceState = "picked-right" | "picked-wrong" | "key" | null;

export function ChoiceList({
  name,
  options,
  value,
  onChange,
  disabled,
  keyAnswer,
  graded,
  label,
}: {
  /** Unique per question: the radio group's name. */
  name: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The right choice, when the student may see it. */
  keyAnswer?: string;
  /** Marks the picked choice right or wrong. */
  graded?: { correct: boolean } | null;
  label: string;
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {options.map((option, i) => {
        const chosen = value === option;
        const isKey = !!graded && keyAnswer !== undefined && option === keyAnswer;
        const state: ChoiceState = graded
          ? chosen
            ? graded.correct
              ? "picked-right"
              : "picked-wrong"
            : isKey
              ? "key"
              : null
          : null;
        const id = `${name}-${i}`;
        return (
          <label
            key={id}
            htmlFor={id}
            className={cn(
              "group relative flex items-start gap-3 rounded-xl border border-border px-4 py-3 text-sm transition-colors",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              !disabled && "cursor-pointer hover:border-foreground/20 hover:bg-muted/50",
              !graded &&
                chosen &&
                "border-primary bg-primary/5 hover:border-primary hover:bg-primary/5",
              (state === "picked-right" || state === "key") &&
                "border-emerald-600/60 bg-emerald-600/5",
              state === "picked-wrong" && "border-destructive/60 bg-destructive/5",
            )}
          >
            <input
              type="radio"
              id={id}
              name={name}
              value={option}
              checked={chosen}
              onChange={() => onChange(option)}
              // Invisible but the size of the row, so the whole row is the real radio button.
              className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-xl opacity-0 disabled:cursor-default"
            />
            <span
              aria-hidden
              className={cn(
                "mt-px grid size-6 shrink-0 place-items-center rounded-full border border-border text-xs font-medium text-muted-foreground transition-colors",
                !graded && chosen && "border-primary bg-primary text-primary-foreground",
                (state === "picked-right" || state === "key") &&
                  "border-emerald-600 bg-emerald-600 text-white",
                state === "picked-wrong" && "border-destructive bg-destructive text-white",
              )}
            >
              {state === "picked-right" || state === "key" ? (
                <Check className="size-3.5" />
              ) : state === "picked-wrong" ? (
                <X className="size-3.5" />
              ) : (
                String.fromCharCode(65 + i)
              )}
            </span>
            <MarkdownRenderer
              noProse
              className="min-w-0 flex-1 break-words leading-relaxed text-foreground [&_p]:m-0 [&_.katex-display]:my-1 [&_.katex-display]:overflow-x-auto"
            >
              {option}
            </MarkdownRenderer>
            {state === "picked-right" || state === "picked-wrong" ? (
              <span className="shrink-0 self-center text-xs text-muted-foreground">
                Your answer
              </span>
            ) : state === "key" ? (
              <span className="shrink-0 self-center text-xs text-emerald-700 dark:text-emerald-400">
                Right answer
              </span>
            ) : null}
          </label>
        );
      })}
    </fieldset>
  );
}
