"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ArrowLeft, Check, ChevronRight, ChevronUp, AlertTriangle, X } from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RaiseLogo } from "@/components/ui/raise-logo";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { StudentWork } from "./student-work";
import { useSubmissionGrades } from "./use-submission-grades";

export type EditorGuard = { leave: (action: () => void) => void };

type EditorProps = {
  id: string;
  requestedQuestion?: string | null;
  onClose: () => void;
  panel?: { guard: Ref<EditorGuard>; next?: () => void };
};

function jumpToQuestion(id: string) {
  const target = document.getElementById(`response-${id}`);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

export default function SubmissionEditor({ id, requestedQuestion, onClose, panel }: EditorProps) {
  const state = useSubmissionGrades(id);
  const jumpAfterClose = useRef<string | null>(null);
  const [confirmSave, setConfirmSave] = useState<"next" | "close" | null>(null);
  const {
    assignment,
    submission,
    loading,
    currentResult,
    grades,
    feedback,
    setFeedback,
    saving,
    draftCount,
    gradingQuestion,
    dirty,
    runGuarded,
    setConfirmRegrade,
    totalEarnedPoints,
    totalPossiblePoints,
    percentageScore,
  } = state;
  const busy = saving || !!gradingQuestion;
  useImperativeHandle(
    panel?.guard,
    () => ({
      leave(action) {
        if (!busy) runGuarded(action);
      },
    }),
    [busy, runGuarded],
  );

  useEffect(() => {
    if (requestedQuestion && !loading && !currentResult?.error) jumpToQuestion(requestedQuestion);
  }, [requestedQuestion, loading, currentResult?.error]);

  if (id && loading) {
    return (
      <div role="status" className={cn("space-y-5", panel && "px-5 py-4")}>
        <span className="sr-only">Loading submission…</span>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  if (currentResult?.error || !submission || !assignment) {
    return (
      <div role="alert" className="mx-auto max-w-lg space-y-4 px-5 py-10 text-center">
        <h2 className="text-lg font-semibold">Could not load submission</h2>
        <p className="text-sm text-muted-foreground">
          {currentResult?.error || "No submission selected."}
        </p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={onClose}>
            {panel ? "Close" : "Back"}
          </Button>
          {id && <Button onClick={() => state.setLoadAttempt((n) => n + 1)}>Retry</Button>}
        </div>
      </div>
    );
  }

  const questions = new Map(assignment.questions.map((q) => [q.id, q]));
  const unscored = submission.answers.filter((answer) => grades[answer.questionId] == null).length;
  const submitted = Number.isFinite(submission.submittedAt.getTime())
    ? submission.submittedAt.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const next = panel?.next;
  const reviewed = !dirty && submission.graded && !draftCount;
  function finish(destination: "next" | "close") {
    const leave = destination === "next" && next ? next : onClose;
    if (reviewed) leave();
    else if (unscored) setConfirmSave(destination);
    else void state.handleSave(leave);
  }
  const showTotal = unscored < submission.answers.length;
  const note = unscored
    ? `${unscored} unscored · Counted as zero on save`
    : dirty
      ? "Unsaved changes"
      : draftCount
        ? "Awaiting release"
        : submission.graded
          ? "Graded"
          : "Ready to grade";
  const score = (
    <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
      <span className="text-xl font-semibold tracking-tight">
        {showTotal ? `${percentageScore}%` : "Ungraded"}
      </span>
      <span className="text-sm text-muted-foreground">
        {showTotal ? `${totalEarnedPoints} / ` : ""}
        {totalPossiblePoints} points
      </span>
    </span>
  );
  const links = submission.answers.map(({ questionId }, i) => ({
    questionId,
    content: (
      <>
        Question {i + 1}
        <span className="text-xs tabular-nums text-muted-foreground">
          {grades[questionId] == null
            ? "Ungraded"
            : `${grades[questionId]} / ${questions.get(questionId)?.points || 10}`}
        </span>
      </>
    ),
  }));
  const compactScore =
    links.length < 2 ? (
      score
    ) : (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="-mx-1 flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-1 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            type="button"
          >
            {score}
            <ChevronUp className="size-4 text-muted-foreground" />
            <span className="sr-only">Jump to question</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-60"
          onCloseAutoFocus={(event) => {
            if (!jumpAfterClose.current) return;
            event.preventDefault();
            jumpToQuestion(jumpAfterClose.current);
            jumpAfterClose.current = null;
          }}
        >
          {links.map(({ questionId, content }) => (
            <DropdownMenuItem
              key={questionId}
              className="min-h-10 justify-between"
              onSelect={() => {
                jumpAfterClose.current = questionId;
              }}
            >
              {content}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        className="h-10 flex-1"
        variant={next ? "outline" : "default"}
        disabled={busy}
        onClick={() => finish("close")}
      >
        {saving ? "Saving…" : reviewed ? "Done" : draftCount ? "Save and release" : "Save grades"}
      </Button>
      {next && (
        <Button className="h-10 flex-1" disabled={busy} onClick={() => finish("next")}>
          {reviewed ? "View next" : draftCount ? "Release and next" : "Save and next"}{" "}
          <ChevronRight />
        </Button>
      )}
    </div>
  );
  const regrade = (
    <Button
      size="sm"
      variant="ghost"
      disabled={busy}
      className="h-10 text-sm font-medium text-muted-foreground"
      onClick={() =>
        dirty || draftCount || state.handGraded.length
          ? setConfirmRegrade(true)
          : state.handleAiGrade("all")
      }
    >
      <RaiseLogo aria-hidden size={16} className="text-foreground" />
      {gradingQuestion ? "Grading…" : "Re-grade with Raise"}
    </Button>
  );

  return (
    <>
      <div
        className={cn(
          panel
            ? "relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6"
            : "@container/editor mx-auto max-w-6xl",
        )}
      >
        {!panel && (
          <header className="mb-6 [@media(max-height:500px)]:mb-3 [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-[auto_minmax(0,1fr)] [@media(max-height:500px)]:gap-x-3">
            <Button
              onClick={() => runGuarded(onClose)}
              disabled={busy}
              variant="ghost"
              size="sm"
              className="-ml-2 mb-3 text-muted-foreground [@media(max-height:500px)]:row-span-2 [@media(max-height:500px)]:mb-0"
            >
              <ArrowLeft />
              Back
            </Button>
            <h1 className="wrap-anywhere text-2xl font-semibold tracking-tight sm:text-3xl [@media(max-height:500px)]:text-lg">
              {submission.studentName || "Student submission"}
            </h1>
            <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">{assignment.title}</p>
          </header>
        )}
        <div
          className={cn(
            !panel &&
              "grid items-start gap-6 @3xl/editor:grid-cols-[minmax(0,1fr)_16rem] @5xl/editor:gap-9",
          )}
        >
          <div className={cn("min-w-0", !panel && "rounded-2xl border bg-card px-4 sm:px-6")}>
            <div className="flex flex-wrap items-center justify-between gap-x-2 border-b py-2 text-xs text-muted-foreground">
              <span>
                {submitted ? (
                  <>
                    <span className="max-sm:sr-only">Submitted </span>
                    {submitted}
                  </>
                ) : (
                  "Submitted"
                )}
              </span>
              {regrade}
            </div>
            {!!submission.unfocusCount && submission.unfocusCount > 0 && (
              <p className="flex items-start gap-2 border-b py-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                The student left the page {submission.unfocusCount}{" "}
                {submission.unfocusCount === 1 ? "time" : "times"} for more than a few seconds.
              </p>
            )}
            {draftCount > 0 && (
              <div role="status" className="my-4 rounded-xl bg-primary/5 p-3 text-sm">
                Raise drafted {draftCount} {draftCount === 1 ? "grade" : "grades"}. Review the
                scores and feedback before releasing them to the student.
              </div>
            )}
            <StudentWork files={submission.workFiles} />
            <ol className="divide-y">
              {submission.answers.map((answer, index) => {
                const qid = answer.questionId;
                const question = questions.get(qid);
                const choice =
                  question?.type === "multiple-choice" || question?.type === "true-false";
                const max = question?.points || 10;
                const n = index + 1;
                return (
                  <li
                    key={qid}
                    id={`response-${qid}`}
                    tabIndex={-1}
                    className={cn(
                      "@container/answer min-w-0 space-y-4 py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      panel ? "scroll-mt-1" : "scroll-mt-20",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold tracking-tight">Question {n}</h2>
                      {choice ? (
                        <div
                          className="flex items-center gap-1"
                          role="group"
                          aria-label={`Question ${n} grade`}
                        >
                          <span className="mr-1 text-xs tabular-nums text-muted-foreground">
                            {grades[qid] ?? "–"} / {max}
                          </span>
                          {[true, false].map((correct) => {
                            const value = correct ? max : 0;
                            const label = correct ? "Correct" : "Incorrect";
                            return (
                              <Button
                                key={label}
                                title={label}
                                aria-label={label}
                                aria-pressed={grades[qid] === value}
                                disabled={busy}
                                size="sm"
                                variant={grades[qid] === value ? "default" : "outline"}
                                className="h-10 min-w-10"
                                onClick={() => state.setGrades({ ...grades, [qid]: value })}
                              >
                                {correct ? <Check /> : <X />}
                                <span className="hidden @md/answer:inline">{label}</span>
                              </Button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Label htmlFor={`score-${qid}`} className="text-xs text-muted-foreground">
                            Points{" "}
                            <span className="sr-only">
                              earned for question {n} out of {max}
                            </span>
                          </Label>
                          <Input
                            id={`score-${qid}`}
                            value={grades[qid] ?? ""}
                            type="number"
                            min={0}
                            max={max}
                            step="any"
                            inputMode="decimal"
                            placeholder="–"
                            disabled={busy}
                            className="h-10 w-20 rounded-lg px-2 text-center font-medium tabular-nums"
                            onChange={(event) => {
                              const value = event.target.valueAsNumber;
                              const updated = { ...grades };
                              if (Number.isFinite(value))
                                updated[qid] = Math.max(0, Math.min(max, value));
                              else delete updated[qid];
                              state.setGrades(updated);
                            }}
                          />
                          <span className="text-sm tabular-nums text-muted-foreground">
                            / {max}
                          </span>
                        </div>
                      )}
                    </div>
                    <MarkdownRenderer className="text-[15px] leading-relaxed text-foreground [overflow-wrap:anywhere]">
                      {answer.questionText || question?.text || ""}
                    </MarkdownRenderer>
                    <div
                      className={cn(
                        "grid gap-3",
                        question?.correctAnswer && "@md/answer:grid-cols-2",
                      )}
                    >
                      <div className="min-w-0 rounded-xl bg-muted/60 px-3.5 py-3">
                        <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
                          Student answer
                        </h3>
                        {answer.answer ? (
                          <MarkdownRenderer className="text-foreground [overflow-wrap:anywhere]">
                            {answer.answer}
                          </MarkdownRenderer>
                        ) : (
                          <span className="text-sm italic text-muted-foreground">No response</span>
                        )}
                      </div>
                      {question?.correctAnswer && (
                        <div className="min-w-0 rounded-xl border px-3.5 py-3">
                          <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
                            Answer key
                          </h3>
                          <MarkdownRenderer className="text-foreground [overflow-wrap:anywhere]">
                            {question.correctAnswer}
                          </MarkdownRenderer>
                        </div>
                      )}
                    </div>
                    {state.aiReasoning[qid] && (
                      <details
                        className="text-sm text-muted-foreground"
                        open={state.drafts[qid] != null}
                      >
                        <summary className="cursor-pointer font-medium">Raise reasoning</summary>
                        <p className="mt-2 whitespace-pre-wrap wrap-anywhere leading-relaxed">
                          {state.aiReasoning[qid]}
                        </p>
                      </details>
                    )}
                    <div className="space-y-2">
                      <Label htmlFor={`feedback-${qid}`} className="text-sm">
                        Feedback for student<span className="sr-only"> on question {n}</span>
                      </Label>
                      <Textarea
                        id={`feedback-${qid}`}
                        value={feedback[qid] ?? ""}
                        disabled={busy}
                        rows={2}
                        onChange={(e) => setFeedback({ ...feedback, [qid]: e.target.value })}
                        className={cn(
                          "min-h-16 resize-y rounded-xl bg-transparent",
                          !panel && "scroll-mb-36",
                        )}
                        placeholder="Add feedback…"
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          {!panel && (
            <aside className="sticky top-20 hidden min-w-0 rounded-2xl border bg-card p-5 @3xl/editor:block">
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">Overall score</h2>
              {score}
              <p className="mt-1 text-xs text-muted-foreground">{note}</p>
              <div className="my-4">{actions}</div>
              <nav
                aria-label="Jump to question"
                className="max-h-[40dvh] overflow-y-auto border-t pt-2"
              >
                {links.map(({ questionId, content }) => (
                  <button
                    key={questionId}
                    type="button"
                    onClick={() => jumpToQuestion(questionId)}
                    className="flex w-full cursor-pointer items-center justify-between gap-1 rounded-md px-2 py-2.5 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    {content}
                  </button>
                ))}
              </nav>
              {dirty && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  className="mt-2 w-full text-muted-foreground"
                  onClick={() => {
                    state.setGrades(state.baseline.grades);
                    setFeedback(state.baseline.feedback);
                  }}
                >
                  Reset edits
                </Button>
              )}
            </aside>
          )}
          {!panel && (
            <footer className="sticky bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-3 pr-16 shadow-sm sm:pr-28 @3xl/editor:hidden max-sm:[&>div:last-child]:grow">
              <div className="min-w-0 flex-1 basis-44">
                {compactScore}
                <p className="text-xs text-muted-foreground">{note}</p>
              </div>
              {actions}
            </footer>
          )}
        </div>
      </div>
      {panel && (
        <footer className="shrink-0 border-t bg-background px-4 pt-1.5 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-6 [@media(max-height:500px)_and_(min-width:540px)]:flex [@media(max-height:500px)_and_(min-width:540px)]:items-center [@media(max-height:500px)_and_(min-width:540px)]:justify-between">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 [@media(max-height:500px)_and_(min-width:540px)]:mb-0 [@media(max-height:500px)_and_(min-width:540px)]:max-w-52">
            {compactScore}
            <span className="text-xs text-muted-foreground">{note}</span>
          </div>
          {actions}
        </footer>
      )}
      <ConfirmDialog
        open={confirmSave !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmSave(null);
        }}
        variant="default"
        title={`Save ${unscored} unscored ${unscored === 1 ? "answer" : "answers"} as zero?`}
        description={`This will release a grade of ${percentageScore}% to the student. Enter a score for each remaining answer to avoid counting it as zero.`}
        confirmText={confirmSave === "next" ? "Save and next" : "Save and release"}
        cancelText="Continue grading"
        onConfirm={() => void state.handleSave(confirmSave === "next" && next ? next : onClose)}
      />
      <ConfirmDialog
        open={state.confirmRegrade}
        onOpenChange={setConfirmRegrade}
        variant="default"
        title="Re-grade the whole submission?"
        description={`Raise grades every answer again and replaces the scores and feedback${state.handGraded.length ? ", including manual grades" : ""}${dirty ? " and your unsaved changes" : ""}.`}
        confirmText="Re-grade"
        cancelText="Keep my grades"
        onConfirm={() => state.handleAiGrade("all")}
      />
      {state.guardDialog}
    </>
  );
}
