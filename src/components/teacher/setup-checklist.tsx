"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

export interface SetupProgress {
  hasClass: boolean;
  hasAssignment: boolean;
  students: number;
  submissions: number;
}

export type SetupStepKey = "class" | "assign" | "invite" | "results";

/** The four steps in order, and which one the teacher should do next (null when all are done). */
export function setupSteps(p: SetupProgress): {
  done: Record<SetupStepKey, boolean>;
  next: SetupStepKey | null;
  completed: number;
} {
  const done: Record<SetupStepKey, boolean> = {
    class: p.hasClass,
    assign: p.hasAssignment,
    invite: p.students > 0,
    results: p.submissions > 0,
  };
  const order: SetupStepKey[] = ["class", "assign", "invite", "results"];
  return {
    done,
    next: order.find((k) => !done[k]) ?? null,
    completed: order.filter((k) => done[k]).length,
  };
}

/**
 * Teacher Home's setup card. It stays until students have turned in work, because a class with an
 * assignment and nobody in it is not set up yet. Progress is read from the teacher's own data, so
 * it is the same on every device.
 */
export function SetupChecklist({
  progress,
  className,
  classId,
  onCreateClass,
  onCopyLink,
  onCopyCode,
  onDismiss,
}: {
  progress: SetupProgress;
  /** The first class's name, once there is one. */
  className?: string;
  classId?: string;
  onCreateClass: () => void;
  onCopyLink: () => Promise<boolean>;
  onCopyCode: () => Promise<boolean>;
  /** Shown only when every step is done. */
  onDismiss: () => void;
}) {
  const { done, next, completed } = setupSteps(progress);
  const allDone = next === null;
  const reduce = useReducedMotion() ?? false;

  const steps: Array<{
    key: SetupStepKey;
    title: string;
    detail: string;
    actions?: React.ReactNode;
  }> = [
    {
      key: "class",
      title: "Create a class",
      detail: done.class
        ? `${className ?? "Your class"} is ready.`
        : "Name it and pick a course. Scorpio makes the join code.",
      actions: (
        <>
          <Button asChild size="sm">
            <Link href="/teacher/welcome">Guided setup (5 minutes)</Link>
          </Button>
          <Button size="sm" variant="outline" onClick={onCreateClass}>
            Create a class
          </Button>
        </>
      ),
    },
    {
      key: "assign",
      title: "Assign the first work",
      detail: done.assign
        ? "Your class has an assignment waiting."
        : "Ready-made sets are auto-graded and come with answer keys.",
      actions: (
        <>
          <Button asChild size="sm">
            <Link href="/teacher/courses">Choose a ready-made unit</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link
              href={
                classId
                  ? `/teacher/create?courseId=${encodeURIComponent(classId)}`
                  : "/teacher/create"
              }
            >
              Write your own
            </Link>
          </Button>
        </>
      ),
    },
    {
      key: "invite",
      title: "Get your students in",
      detail: done.invite
        ? `${progress.students} ${progress.students === 1 ? "student has" : "students have"} joined.`
        : "No one has joined yet. Send the link, or put the code on the board.",
      actions: (
        <>
          <CopyButton
            size="sm"
            onCopy={onCopyLink}
            label="Copy student invite link"
            copiedLabel="Link copied"
          />
          <CopyButton
            size="sm"
            variant="outline"
            onCopy={onCopyCode}
            label="Copy class code"
            copiedLabel="Code copied"
          />
        </>
      ),
    },
    {
      key: "results",
      title: "See the first results",
      detail: done.results
        ? "Work has been turned in and graded for you."
        : "Nothing to do here. Scores and common mistakes appear as students turn work in.",
    },
  ];

  return (
    <Card className="shadow-none" aria-labelledby="setup-heading">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle id="setup-heading" className="break-words">
            {allDone
              ? "You’re set up"
              : done.class && className
                ? `Get ${className} ready`
                : "Get your first class ready"}
          </CardTitle>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {completed} of 4 done
          </span>
        </div>
        {allDone ? (
          <CardDescription>
            Your class is running on Scorpio. The Gradebook has the scores, and Misconceptions shows
            what to reteach.
          </CardDescription>
        ) : (
          <ol
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
            aria-label="Setup steps"
          >
            {steps.map((step, i) => {
              const isDone = done[step.key];
              const isNext = step.key === next;
              return (
                <li
                  key={step.key}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                    isDone
                      ? "border-border/60 bg-muted/30 text-muted-foreground"
                      : isNext
                        ? "border-primary/40 bg-primary/5 font-medium text-foreground"
                        : "border-border/50 text-muted-foreground/75",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4.5 shrink-0 items-center justify-center rounded-full text-[10px] font-medium tabular-nums",
                      isDone
                        ? "bg-green-600 text-white"
                        : isNext
                          ? "border border-foreground text-foreground"
                          : "border border-border text-muted-foreground",
                    )}
                  >
                    {isDone ? <Check className="size-3" aria-hidden /> : i + 1}
                  </span>
                  <span className="truncate">
                    {step.title}
                    <span className="sr-only">{isDone ? " (done)" : isNext ? " (next)" : ""}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </CardHeader>
      <CardContent>
        <AnimatePresence mode="wait" initial={false}>
          {allDone ? (
            <motion.div
              key="setup-done"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
              className="flex flex-wrap gap-2"
            >
              <Button asChild size="sm">
                <Link href="/teacher/grades">Open Gradebook</Link>
              </Button>
              <Button size="sm" variant="outline" onClick={onDismiss}>
                Hide this
              </Button>
            </motion.div>
          ) : (
            steps
              .filter((step) => step.key === next)
              .map((step) => (
                <motion.div
                  key={step.key}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-4 py-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground">Next: {step.title}</p>
                    <p className="break-words text-sm text-muted-foreground">{step.detail}</p>
                  </div>
                  {step.actions && <div className="flex flex-wrap gap-2">{step.actions}</div>}
                </motion.div>
              ))
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
