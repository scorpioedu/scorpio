"use client";

// What a graded question shows under the student's answer, in the same cards Study practice uses:
// whether it is right, the common mix-up behind a wrong answer (from the list written by people,
// functions/src/misconceptions.ts), the grader's own note when there is one, and the worked solution.
// No AI: the mix-up comes from the answer the student picked, and the note is the teacher's or a
// released grade.
import { useEffect, useState } from "react";
import { questionGrade } from "@/components/student/grade-state";
import { typesetQuantities } from "@/lib/physics-typography";
import { ProblemFigure } from "@/components/student/problem-figure";
import { Check, Minus, X } from "lucide-react";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { ClickIcon } from "@/components/ui/click-icon";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { cn } from "@/lib/utils";
import type { QuestionSolution } from "@/app/api/assignments/[id]/solutions/types";
import { GuideLink, LessonButton } from "./guide-links";

type Tag = { id: string; label: string; description: string };

/** Mix-up labels by id, loaded the first time a graded page needs them (the list is long). */
function useMixUps(ids: string[]): Tag[] {
  const key = ids.join("|");
  const [tags, setTags] = useState<Tag[]>([]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    import("../../../../functions/src/misconceptions").then(({ misconceptionTag }) => {
      if (!active) return;
      setTags(
        key
          .split("|")
          .map((id) => misconceptionTag(id))
          .filter((t): t is NonNullable<typeof t> => !!t)
          .map(({ id, label, description }) => ({ id, label, description })),
      );
    });
    return () => {
      active = false;
    };
  }, [key]);
  return key ? tags : [];
}

/** The grader's note is worth showing unless it only repeats the verdict. */
function realNote(note: unknown): string | null {
  if (typeof note !== "string") return null;
  const t = note.trim();
  return t && !/^(in)?correct\.?$/i.test(t) ? t : null;
}

export function FeedbackCards({
  score,
  points,
  answer,
  note,
  misconceptions,
  keyAnswer,
  keyShownAbove,
  pending,
  mistakeHref,
  lessonHref,
  onOpenLesson,
}: {
  score: number | undefined;
  points: number | null;
  /** What the student handed in. */
  answer: string;
  /** The grader's feedback on this answer. */
  note?: unknown;
  misconceptions?: unknown;
  /** The right answer, when the student may see it. */
  keyAnswer?: string;
  /** The choices above already mark the right one, so the verdict need not repeat it. */
  keyShownAbove?: boolean;
  /** When worked solutions are still to come. */
  pending?: string | null;
  mistakeHref?: string | null;
  lessonHref?: string | null;
  /** Opens the lesson in the dialog (at an entry, by id) instead of following the links. */
  onOpenLesson?: (anchor?: string) => void;
}) {
  const { earned, result: verdict } = questionGrade({ score }, points ?? undefined);
  const ids = Array.isArray(misconceptions)
    ? misconceptions.filter((m): m is string => typeof m === "string")
    : [];
  const mixUps = useMixUps(verdict === "right" ? [] : ids);
  const noteText = realNote(note);
  const blank = !answer.trim();
  const mistakeAnchor = mistakeHref?.split("#")[1];
  const mistakeLink = mistakeHref ? (
    onOpenLesson ? (
      <LessonButton onClick={() => onOpenLesson(mistakeAnchor)}>
        Why this is a common mistake
      </LessonButton>
    ) : (
      <GuideLink href={mistakeHref}>Why this is a common mistake</GuideLink>
    )
  ) : null;

  return (
    <div className="space-y-3" aria-live="polite">
      {(verdict || noteText || (keyAnswer && !keyShownAbove) || (!keyAnswer && pending)) && (
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl px-4 py-3 text-sm",
            verdict === null && "bg-muted/40",
            verdict === "right" &&
              "bg-emerald-600/10 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200",
            verdict === "partial" && "bg-amber-500/10",
            verdict === "wrong" && "bg-amber-500/10",
          )}
        >
          {verdict === "right" ? (
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          ) : verdict === "partial" ? (
            <Minus aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          ) : verdict === "wrong" ? (
            <X aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          ) : null}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-medium">
              <span>
                {verdict === "right"
                  ? "Correct"
                  : verdict === "partial"
                    ? "Partly correct"
                    : verdict === null
                      ? "Feedback"
                      : blank
                        ? "Left blank"
                        : "Not yet"}
              </span>
              {verdict && (
                <span className="text-xs font-normal tabular-nums text-muted-foreground">
                  {earned} / {points} points
                </span>
              )}
            </p>
            {noteText && <p className="text-muted-foreground">{noteText}</p>}
            {verdict !== "right" && keyAnswer && !keyShownAbove && (
              <div className="flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground">
                <span>The answer is</span>
                <MarkdownRenderer
                  noProse
                  className="font-medium text-foreground [&_p]:m-0 [&_p]:inline"
                >
                  {keyAnswer}
                </MarkdownRenderer>
              </div>
            )}
            {verdict !== "right" && !keyAnswer && pending && (
              <p className="text-muted-foreground">{pending}</p>
            )}
          </div>
        </div>
      )}

      {mixUps.map((tag) => (
        <div key={tag.id} className="space-y-1 px-1 py-2 text-[15px] leading-relaxed">
          <p className="text-sm font-semibold text-primary">Common mix-up</p>
          <p className="font-medium">{tag.label}</p>
          <p className="text-muted-foreground">{tag.description}</p>
          {mistakeLink && <div className="pt-1">{mistakeLink}</div>}
        </div>
      ))}
      {/* A tag the list doesn't know still has its guide section. */}
      {mixUps.length === 0 && verdict !== "right" && mistakeLink}

      {verdict &&
        verdict !== "right" &&
        lessonHref &&
        (onOpenLesson ? (
          <LessonButton onClick={() => onOpenLesson()}>Read the lesson on this topic</LessonButton>
        ) : (
          <GuideLink href={lessonHref}>Read the lesson on this topic</GuideLink>
        ))}
    </div>
  );
}

export function WorkedSolution({
  solution,
  showForceDiagram,
  expanded,
}: {
  solution: QuestionSolution;
  showForceDiagram: boolean;
  expanded: boolean;
}) {
  const [open, setOpen] = useState(expanded);
  const worked = solution.solution;
  return (
    <>
      {worked && (
        <div className="rounded-2xl border bg-card">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
          >
            Worked solution
            <ClickIcon
              icon={AnimatedChevronDown}
              aria-hidden
              className={cn("size-4 transition-transform", open && "rotate-180")}
            />
          </button>
          {open && (
            <div className="space-y-2 border-t border-border px-4 py-3 text-sm">
              {showForceDiagram && <ProblemFigure kind="force" />}
              {solution?.answer && (
                <MarkdownRenderer className="text-foreground">{`**Answer:** ${solution.answer}`}</MarkdownRenderer>
              )}
              <MarkdownRenderer className="text-[15px] leading-relaxed">
                {typesetQuantities(worked)}
              </MarkdownRenderer>
            </div>
          )}
        </div>
      )}
    </>
  );
}
