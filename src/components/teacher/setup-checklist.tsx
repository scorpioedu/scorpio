"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";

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
}: {
  progress: SetupProgress;
  /** The first class's name, once there is one. */
  className?: string;
  classId?: string;
  onCreateClass: () => void;
  onCopyLink: () => Promise<boolean>;
  onCopyCode: () => Promise<boolean>;
}) {
  const { done, next, completed } = setupSteps(progress);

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
      title: "Wait for the first submission",
      detail: done.results
        ? "Work has been turned in and graded for you."
        : "Your grading queue and activity calendar will appear here when students turn in work.",
    },
  ];

  const current = steps.find((step) => step.key === next);
  if (!current) return null;
  return (
    <section
      aria-label="Classroom setup"
      className="grid gap-7 rounded-[22px] bg-card/95 p-5 sm:p-7 lg:grid-cols-[1.23fr_1fr] lg:gap-10"
    >
      <div className="self-center">
        <p className="text-sm font-medium text-muted-foreground">
          Classroom setup · {completed} of 4 complete
        </p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.15, ease: EASE_OUT }}
          >
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">{current.title}</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {current.detail}
            </p>
            {current.actions && (
              <div className="mt-5 flex flex-wrap gap-2 max-sm:[&>*]:min-h-10 max-sm:[&>*]:flex-auto">
                {current.actions}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <ol className="grid gap-3 border-t pt-5 lg:border-t-0 lg:border-l lg:py-2 lg:pl-8">
        {steps.map(({ key, title }, i) => (
          <li
            key={key}
            aria-current={key === next ? "step" : undefined}
            className={cn(
              "flex items-center gap-3 text-sm",
              key === next ? "font-semibold" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full text-xs",
                done[key]
                  ? "bg-accent text-accent-foreground"
                  : key === next
                    ? "bg-primary text-primary-foreground"
                    : "border",
              )}
            >
              {done[key] ? <Check className="size-4" aria-label="Completed" /> : i + 1}
            </span>
            {title}
          </li>
        ))}
      </ol>
    </section>
  );
}
