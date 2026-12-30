"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { assignmentHref } from "@/lib/assignment-actions";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { QuestionEvidence, TagRow } from "@/lib/insights";
import { Button } from "@/components/ui/button";
import { Maths } from "../courses/maths";

// Discussion prompts are teaching suggestions, never inferred student reasoning.
const prompts: Record<string, string> = {
  "normal-force-equals-weight":
    "Which forces act perpendicular to the surface? What does the acceleration in that direction tell you about the normal force?",
  "distance-displacement-confusion":
    "If you return to your starting point, what happens to your displacement? What happens to the distance traveled?",
  "acceleration-sign-means-slowing":
    "Which way are the velocity and acceleration pointing? What does that tell you about the speed?",
  "projectile-components-coupled":
    "Without air resistance, what changes in the vertical motion if you double only the initial horizontal velocity?",
  "velocity-acceleration-confusion":
    "Can the velocity be zero while the acceleration is nonzero? Sketch an example.",
  "force-implies-motion": "How would the velocity change if the net force were zero?",
  "momentum-not-vector":
    "Which direction is positive? How does that choice affect the signs of the individual momenta?",
};

export function QuestionExample({
  row,
  query,
  assignment,
}: {
  row: TagRow;
  query: string;
  assignment: TagRow["assignments"][number];
}) {
  const [result, setResult] = useState<QuestionEvidence[] | "error">();
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    params.set("assignmentId", assignment.id);
    params.set("example", row.tag);
    async function load() {
      try {
        const response = await authenticatedFetch(`/api/teacher/insights?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { examples } = await response.json();
        if (!controller.signal.aborted) setResult(examples);
      } catch {
        if (!controller.signal.aborted) setResult("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [assignment.id, row.tag, query, attempt]);

  const example = result && result !== "error" ? result[index] : undefined;
  const prompt =
    row.tag === "normal-force-equals-weight" &&
    /elevator/i.test(example?.text ?? "") &&
    /downward/i.test(example?.text ?? "") &&
    /slowing down/i.test(example?.text ?? "")
      ? "The elevator is moving down but slowing down. Which way is its acceleration, and what does that tell you about the scale reading?"
      : prompts[row.tag];

  return (
    <div className="min-w-0 space-y-3 rounded-xl border bg-muted px-4 py-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">
          {assignment.title}
          {example && ` · Q${example.number}`}
        </h4>
        <Link
          href={assignmentHref(assignment.id, "problems")}
          prefetch={false}
          className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground hover:underline"
        >
          Open assignment <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {!result ? (
        <p role="status" className="text-muted-foreground">
          Loading question…
        </p>
      ) : result === "error" ? (
        <p role="alert">
          Couldn’t load the example.{" "}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setResult(undefined);
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </Button>
        </p>
      ) : !example ? (
        <p className="text-muted-foreground">
          No matching responses available for this assignment.
        </p>
      ) : (
        <>
          <Maths>{example.text}</Maths>
          <div className="space-y-2 border-t border-foreground/10 pt-3 text-[13px]">
            <div className="flex flex-wrap justify-between gap-2 text-muted-foreground">
              {example.choice ? (
                <div>
                  {example.choiceCount} of {example.respondents} answered{" "}
                  <div className="inline font-semibold text-foreground [&>div]:inline">
                    <Maths inline>{example.choice}</Maths>
                  </div>
                </div>
              ) : (
                <span>
                  {example.students.length} of {example.respondents} responses flagged
                </span>
              )}
              {example.correct && (
                <div>
                  Correct answer{" "}
                  <div className="inline font-semibold text-foreground [&>div]:inline">
                    <Maths inline>{example.correct}</Maths>
                  </div>
                </div>
              )}
            </div>
            <ul aria-label="Flagged submissions" className="flex flex-wrap gap-x-4 gap-y-1">
              {example.students.map((student) => (
                <li key={student.submissionId}>
                  <Link
                    href={`/teacher/submission/grade?id=${encodeURIComponent(student.submissionId)}&question=${encodeURIComponent(example.questionId)}`}
                    prefetch={false}
                    className="inline-flex min-h-7 items-center gap-1 font-medium text-accent-foreground hover:underline max-sm:min-h-9"
                  >
                    {student.name}
                    {student.pending && " (pending)"}{" "}
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {prompt && (
            <div className="space-y-1 border-t border-foreground/10 pt-3">
              <p className="text-[13px] text-muted-foreground">Ask the class</p>
              <p>{prompt}</p>
            </div>
          )}
          {result.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 border-t border-foreground/10 pt-2">
              {result.map((item, i) => (
                <Button
                  key={item.number}
                  size="sm"
                  variant={i === index ? "outline" : "ghost"}
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                >
                  Q{item.number}
                </Button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
