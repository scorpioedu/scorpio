"use client";
import { gradeReleased } from "@/components/student/grade-state";

import { RouteLoading } from "@/components/route-loading";
import { useCallback, useState, useMemo } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useRefreshStudentPortalOnOpen, useStudentPortal } from "@/contexts/student-portal-context";
import { invalidateCache } from "@/lib/portal-cache";
import { usePortalResource } from "@/hooks/use-portal-resource";
import {
  loadStudentGradeDetails,
  missingStudentGradeAssignments,
  studentGradeDetailsKey,
} from "@/lib/student-grade-details";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowUpRightIcon as AnimatedArrowUpRight } from "@animateicons/react/lucide/arrow-up-right-icon";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { reviewQuestions, responseHref } from "@/lib/student-review";
import { TONE, pillClass, scoreTone } from "@/components/student/tones";
import {
  buildSubmissionRows,
  type AssignmentInfo,
  type RawSubmission,
} from "@/lib/student-submissions";
import { WorkspaceHeader } from "@/components/ui/workspace";
import { MarkdownRenderer } from "@/components/markdown-renderer";

interface Submission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  submittedAt: Date | null;
  score: number | null;
  graded: boolean;
  feedback?: string;
  answers?: GradedAnswer[];
  status?: string;
}

/** One graded answer as stored on a submission. */
interface GradedAnswer {
  questionId?: string;
  questionText: string;
  answer?: string;
  feedback?: string;
  score?: number;
}

/** How many recent scores the average card shows. */
const RECENT_SLOTS = 12;

const hasAnswers = (s: Submission) => s.graded && Array.isArray(s.answers) && s.answers.length > 0;

export default function StudentGradesPage() {
  const { user } = useAuth();
  const {
    courseId: portalCourseId,
    teacherId: portalTeacherId,
    assignments: portalAssignments,
    submissions: portalSubmissions,
    dataReady,
    enrollmentError,
    dataError,
    refresh,
  } = useStudentPortal();
  useRefreshStudentPortalOnOpen();
  const [openRows, setOpenRows] = useState(new Set<string>());
  const [oldest, setOldest] = useState(false);
  const uid = user?.uid;

  const rawSubmissions = useMemo<RawSubmission[]>(
    () => portalSubmissions.map((s) => ({ id: s.id, data: s as RawSubmission["data"] })),
    [portalSubmissions],
  );

  const portalAssignmentMap = useMemo(() => {
    const map = new Map<string, AssignmentInfo | null>();
    for (const a of portalAssignments) {
      map.set(a.id, {
        title: a.title,
        courseId: a.courseId,
        teacherId: a.teacherId,
      });
    }
    return map;
  }, [portalAssignments]);

  const missingIds = useMemo(
    () => missingStudentGradeAssignments(portalAssignments, portalSubmissions),
    [portalAssignments, portalSubmissions],
  );
  const needsDetails = missingIds.length > 0 || (!!portalTeacherId && !portalCourseId);
  const lookupKey =
    uid && dataReady && needsDetails
      ? studentGradeDetailsKey(uid, portalCourseId, portalTeacherId, missingIds)
      : null;
  const loadDetails = useCallback(
    async () =>
      uid && needsDetails
        ? loadStudentGradeDetails(uid, portalCourseId, portalTeacherId, missingIds)
        : undefined,
    [uid, needsDetails, portalCourseId, portalTeacherId, missingIds],
  );
  const details = usePortalResource(lookupKey, loadDetails);
  const loadError = enrollmentError || dataError || details.failed;
  const loading = !loadError && !dataReady;
  const loadingDetails = !!lookupKey && !details.data && !details.failed;

  const submissions = useMemo<Submission[]>(() => {
    if (!dataReady) return [];
    const mergedAssignments = new Map(portalAssignmentMap);
    for (const [id, info] of details.data?.assignments ?? []) {
      if (!mergedAssignments.has(id)) mergedAssignments.set(id, info);
    }
    const scope = details.data?.scope ?? { courseId: portalCourseId, teacherId: portalTeacherId };
    return buildSubmissionRows(rawSubmissions, mergedAssignments, scope) as Submission[];
  }, [
    dataReady,
    portalAssignmentMap,
    details.data,
    portalCourseId,
    portalTeacherId,
    rawSubmissions,
  ]);

  const stats = useMemo(() => {
    const graded = submissions.filter((s) => gradeReleased(s) && s.score !== null);
    const scores = graded.map((s) => s.score as number);
    const average = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const highest = scores.length > 0 ? Math.max(...scores) : 0;
    const total = submissions.length;
    const pending = submissions.filter((s) => !gradeReleased(s)).length;

    // Oldest first, for the trend strip (the list itself is newest first).
    const recent = graded.slice(0, RECENT_SLOTS).reverse();
    return { average, highest, total, pending, hasScores: scores.length > 0, recent };
  }, [submissions]);

  if (loading) {
    return <RouteLoading layout="report" label="Loading grades…" heading />;
  }

  const shown = openRows;
  const latest = submissions.find(gradeReleased);
  const questions = latest
    ? reviewQuestions(
        portalAssignments.find((a) => a.id === latest.assignmentId),
        latest.answers ?? [],
      )
    : [];
  const target = questions.find((q) => q.tag) ?? questions.find((q) => q.result === "missed");
  const waiting = submissions.filter((s) => !gradeReleased(s));
  const graded = submissions.filter(gradeReleased);
  if (oldest) graded.reverse();

  const toggleRow = (id: string) => {
    const next = new Set(shown);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenRows(next);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader title="Grades" />

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
        >
          <span>Couldn&apos;t load your grades right now.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (lookupKey) invalidateCache(lookupKey);
              void refresh({ force: true });
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {loadingDetails && (
        <p role="status" className="text-sm text-muted-foreground">
          Checking older assignments. Your average may update.
        </p>
      )}
      <section
        aria-label="Grade summary"
        className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
      >
        {latest && (
          <div className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <CheckCircle2 className="size-4 text-primary" />
              Latest feedback
            </h2>
            <div className="flex items-start justify-between gap-3 text-xl font-semibold tracking-tight sm:text-2xl">
              <h3 className="min-w-0 break-words">{latest.assignmentTitle}</h3>
              {latest.score !== null && <span>{latest.score}%</span>}
            </div>
            {questions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {questions.map((q) => (
                  <Link
                    key={q.id}
                    aria-label={`Question ${q.number}${q.result ? ", " + q.result : ""}`}
                    className={`grid size-9 pointer-coarse:size-11 place-items-center rounded-full text-sm font-medium hover:ring-2 hover:ring-primary/40 ${q.result === "correct" ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : q.result === "missed" ? "bg-amber-500/15 text-amber-900 dark:text-amber-300" : "bg-muted"}`}
                    href={responseHref(latest.assignmentId, q.id)}
                  >
                    {q.number}
                  </Link>
                ))}
              </div>
            )}
            {target && (
              <p className="text-sm text-muted-foreground">
                {target.tag
                  ? `Possible mix-up on question ${target.number} · ${target.tag.label}`
                  : `Revisit question ${target.number} for the points you missed.`}
              </p>
            )}
            <Button asChild className="mt-auto w-fit rounded-full">
              <Link href={responseHref(latest.assignmentId, target?.id)}>
                {target ? `Review question ${target.number}` : "Review assignment"}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        )}
        <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
          <p className="text-sm font-medium text-muted-foreground">Average score</p>
          <p className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums tracking-tight">
            {stats.hasScores ? `${stats.average.toFixed(1)}%` : "—"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {portalCourseId
              ? "Current class"
              : portalTeacherId
                ? "Your teacher’s assignments"
                : "Your assignment history"}{" "}
            · equally weighted scores.
          </p>
          {stats.recent.length > 0 ? (
            <div className="mt-4 hidden sm:block">
              <p className="mb-3 text-xs text-muted-foreground">
                Last {stats.recent.length} graded {stats.recent.length === 1 ? "set" : "sets"} by
                submission date, oldest first
              </p>
              <div className="overflow-x-auto pb-2">
                <ol
                  className="grid min-w-max gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${stats.recent.length}, minmax(2.75rem, 1fr))`,
                  }}
                >
                  {stats.recent.map((s) => (
                    <li
                      key={s.id}
                      title={s.assignmentTitle}
                      className="flex min-w-0 flex-col items-center gap-2 text-center"
                    >
                      <span className="text-sm font-semibold tabular-nums">{s.score}%</span>
                      <div className="flex h-14 w-full items-end" aria-hidden>
                        <div
                          className="mx-auto w-3/4 rounded-t-md bg-primary/70"
                          style={{ height: `${Math.min(100, Math.max(4, s.score as number))}%` }}
                        />
                      </div>
                      <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {s.submittedAt?.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        }) ?? "No date"}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              Your average shows here once your teacher grades something.
            </p>
          )}
        </div>
      </section>
      {waiting.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Awaiting a grade</h2>
          <ul className="divide-y rounded-2xl border bg-card">
            {waiting.map((submission) => (
              <li key={submission.id} className="flex items-center gap-3 p-4">
                <Clock className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{submission.assignmentTitle}</p>
                  <p className="text-sm text-muted-foreground">
                    Submitted {submission.submittedAt?.toLocaleDateString()}
                  </p>
                </div>
                <FullViewLink submission={submission} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="grade-history" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="grade-history" className="text-lg font-semibold">
            Graded work
          </h2>
          {graded.length > 1 && (
            <Button variant="ghost" size="sm" onClick={() => setOldest(!oldest)}>
              {oldest ? "Oldest first" : "Newest first"}
              <ClickIcon icon={AnimatedChevronDown} />
            </Button>
          )}
        </div>
        {loadingDetails && submissions.length === 0 && (
          <RouteLoading layout="compact" label="Checking older assignments…" />
        )}
        {graded.length === 0 ? (
          !loadingDetails && (
            <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              Work you turn in shows up here, with its score once your teacher grades it.
            </p>
          )
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
            {graded.map((submission) => {
              const scored = submission.graded && submission.score !== null;
              const tone = scored ? scoreTone(submission.score) : "quiet";
              const isOpen = shown.has(submission.id);
              return (
                <li key={submission.id}>
                  <div className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                    <div
                      className={`grid size-12 shrink-0 place-items-center rounded-xl text-sm font-semibold tabular-nums ${TONE[tone].tile}`}
                      aria-hidden
                    >
                      {scored ? `${submission.score}%` : <Clock className="size-4" />}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="break-words text-sm font-medium">
                        {submission.assignmentTitle}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {!submission.graded && (
                          <span className={pillClass("quiet")}>Awaiting grade</span>
                        )}
                        <span>
                          {submission.submittedAt
                            ? `Turned in ${submission.submittedAt.toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}`
                            : "—"}
                        </span>
                      </div>
                    </div>
                    {(hasAnswers(submission) || !!submission.feedback?.trim()) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        aria-label={`${isOpen ? "Hide" : "Show"} details for ${submission.assignmentTitle}`}
                        aria-expanded={isOpen}
                        aria-controls={`problems-${submission.id}`}
                        onClick={() => toggleRow(submission.id)}
                      >
                        <span className="hidden sm:inline">
                          {isOpen
                            ? "Hide details"
                            : hasAnswers(submission)
                              ? "Problems"
                              : "Feedback"}
                        </span>
                        <ClickIcon
                          icon={AnimatedChevronDown}
                          className={`size-4 transition-transform sm:ml-1 ${isOpen ? "rotate-180" : ""}`}
                        />
                      </Button>
                    )}
                    <FullViewLink submission={submission} />
                  </div>
                  {isOpen && (
                    <div
                      id={`problems-${submission.id}`}
                      className="space-y-4 border-t border-border bg-muted/10 px-4 py-4 sm:px-5"
                    >
                      {submission.feedback?.trim() && (
                        <div className="rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm">
                          <p className="text-xs font-medium text-muted-foreground">
                            Teacher feedback
                          </p>
                          <div className="mt-1 break-words">
                            <MarkdownRenderer noProse>{submission.feedback}</MarkdownRenderer>
                          </div>
                        </div>
                      )}
                      {hasAnswers(submission) && (
                        <QuestionList answers={submission.answers!} compact />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * Opens the assignment itself, which for handed-in work is the full graded copy: the problem as set
 * (choices, diagrams), the student's answer, points, feedback and the worked solution.
 */
function FullViewLink({ submission }: { submission: Submission }) {
  return (
    <Button asChild variant="ghost" size="sm" className="shrink-0">
      <Link
        href={`/student/assignment-view?id=${encodeURIComponent(submission.assignmentId)}&from=grades`}
        aria-label={`Open ${submission.assignmentTitle} in full`}
      >
        <span className="hidden sm:inline">Full view</span>
        <ClickIcon icon={AnimatedArrowUpRight} className="size-4 sm:ml-1" />
      </Link>
    </Button>
  );
}

/**
 * Each problem with the student's answer, the points and the feedback. `compact` (inline under a
 * row) clamps long problem text; the full view shows everything.
 */
function QuestionList({
  answers,
  compact = false,
}: {
  answers: GradedAnswer[];
  compact?: boolean;
}) {
  return (
    <ol className={compact ? "space-y-4" : "space-y-6"}>
      {answers.map((q, idx) => (
        <li
          key={q.questionId || idx}
          className={`space-y-3 border-b border-border last:border-0 last:pb-0 ${compact ? "pb-4" : "pb-5"}`}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-semibold">Problem {idx + 1}</p>
            <span
              className={pillClass(
                typeof q.score === "number" && q.score === 0 ? "alert" : "quiet",
              )}
            >
              Points: {typeof q.score === "number" ? q.score : "-"}
            </span>
          </div>

          <div className={`break-words text-sm ${compact ? "line-clamp-3" : "font-medium"}`}>
            <MarkdownRenderer noProse>{q.questionText}</MarkdownRenderer>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Your answer</p>
              <div className="break-words rounded-lg bg-muted/40 p-3 text-sm">
                {q.answer?.trim() ? (
                  <MarkdownRenderer noProse>{q.answer}</MarkdownRenderer>
                ) : (
                  <span className="italic opacity-50">No answer provided</span>
                )}
              </div>
            </div>

            {q.feedback?.trim() && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-primary">Feedback</p>
                <div className="break-words rounded-lg border-l-2 border-primary bg-primary/5 p-3 text-sm">
                  <MarkdownRenderer noProse>{q.feedback}</MarkdownRenderer>
                </div>
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
