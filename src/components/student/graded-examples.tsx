"use client";
import { gradeReleased } from "@/components/student/grade-state";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useStudentPortal } from "@/contexts/student-portal-context";
import { reviewQuestions, responseHref } from "@/lib/student-review";
import { buildSubmissionRows, type SubmissionData } from "@/lib/student-submissions";

/** Private to the signed-in portal. Never included on a shared progress page. */
export function GradedExamples({ courseId, limit }: { courseId?: string; limit?: number }) {
  const portal = useStudentPortal();
  if (!portal.dataReady) return null;
  const assignments = new Map(
    portal.assignments
      .filter((a) => !courseId || a.curriculumId === courseId)
      .map((a) => [a.id, a]),
  );
  const rows = buildSubmissionRows(
    portal.submissions.map((s) => ({ id: s.id, data: s as SubmissionData })),
    assignments,
    portal,
  );
  const examples = rows
    .flatMap((row) =>
      !gradeReleased(row)
        ? []
        : reviewQuestions(
            assignments.get(row.assignmentId),
            row.answers as Parameters<typeof reviewQuestions>[1],
          ).flatMap((q) => (q.tag ? [{ q, row }] : [])),
    )
    .slice(0, limit);
  if (!examples.length) return null;
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">From graded work</h2>
        <Link
          href="/student/grades"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          View grades
        </Link>
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {examples.map(({ row, q }) => (
          <li key={row.id + "-" + q.id}>
            <Link
              className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset"
              href={responseHref(row.assignmentId, q.id)}
            >
              <div className="min-w-0 break-words">
                <p className="font-medium">{q.tag?.label}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {row.assignmentTitle} · Question {q.number}
                  {row.submittedAt
                    ? " · " +
                      row.submittedAt.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })
                    : ""}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
