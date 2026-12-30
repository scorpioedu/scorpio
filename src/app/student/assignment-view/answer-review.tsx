import { AlertTriangle, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
export function AnswerReview({
  questions,
  answers,
  onJump,
  submitted,
}: {
  questions: { id: string; type: string; options?: string[] }[];
  answers: Record<string, string>;
  onJump: (index: number) => void;
  submitted: boolean;
}) {
  const blanks = questions.flatMap(({ id }, i) => (answers[id]?.trim() ? [] : [i + 1]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold tracking-tight">
          {submitted ? "All questions" : "Review answers"}
        </h2>
        <span className="text-sm text-muted-foreground">
          {questions.length - blanks.length} of {questions.length} answered
        </span>
      </div>
      <ol className="divide-y rounded-2xl border bg-card px-4">
        {questions.map((q, i) => {
          const answer = answers[q.id]?.trim();
          const index = q.options?.indexOf(answers[q.id]) ?? -1;
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onJump(i)}
                className="flex w-full items-center gap-3 rounded-md py-4 text-left hover:text-primary"
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full border text-sm",
                    answer && "border-primary/20 bg-primary/10 text-primary",
                  )}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium">
                  {q.type === "multiple-choice"
                    ? "Multiple choice"
                    : q.type === "numeric"
                      ? "Numeric"
                      : q.type === "true-false"
                        ? "True or false"
                        : "Written response"}
                  <span className="block truncate font-normal text-muted-foreground">
                    {index >= 0 && index < 26 ? String.fromCharCode(65 + index) + " · " : ""}
                    {answer || (submitted ? "Left blank" : "No answer yet")}
                  </span>
                </span>
                <span className={cn("text-sm", !answer && "text-primary")}>
                  {submitted ? "View" : answer ? "Edit" : "Answer"}
                </span>
                <ChevronRight className="size-4" />
              </button>
            </li>
          );
        })}
      </ol>
      {!submitted && (
        <div
          className={cn(
            "flex gap-3 rounded-2xl p-4 text-sm leading-relaxed",
            blanks.length ? "bg-amber-500/10" : "bg-muted/40",
          )}
        >
          {!!blanks.length && <AlertTriangle className="mt-1 size-4 shrink-0 text-amber-600" />}
          <p>
            {!!blanks.length && (
              <strong>
                {blanks.length === 1
                  ? `Question ${blanks[0]} is blank.`
                  : `Questions ${blanks.join(", ")} are blank.`}{" "}
                Blank answers get no points.{" "}
              </strong>
            )}
            Once you submit, you can’t change your answers.
          </p>
        </div>
      )}
    </div>
  );
}
