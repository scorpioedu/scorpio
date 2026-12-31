"use client";

// "Assign": shows exactly which sets will be copied into the class, when each is due, and every
// problem with its answer, before anything is created. The teacher can leave problems out, take
// others from the set, or open the copy in the editor first (it stays hidden from students).
import { useMemo, useState } from "react";
import {
  cappedSets,
  planAssignments,
  restoresArchived,
  sizeChoice,
  type AssignableSet,
  type PlannedAssignment,
  type SizeChoice,
} from "@/lib/assign-sets";
import { DEFAULT_SET_SIZE, curriculumSet, getCurriculum } from "@/data/curricula";
import { apTopic as apTopicInfo } from "@/data/ap";
import { lessonTopics } from "@/lib/read-first";
import { ClickIcon } from "@/components/ui/click-icon";
import { BookOpenIcon as AnimatedBookOpen } from "@animateicons/react/lucide/book-open-icon";
import { LessonDialog, useLessons, type LessonTarget } from "@/components/guide/lesson-dialog";
import { nextSchoolDay, parseDateInput } from "@/lib/first-run";
import { dayOffOn, schoolDays, type DayOff } from "@/lib/school-calendar";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SpacingSelect } from "@/components/teacher/spacing-select";
import { AssignProblems } from "./assign-problems";

export { SpacingSelect };

function dateLabel(date: Date) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * "Problems per set": how many of each set's problems the class gets (its first n). Not shown while
 * no set being assigned has more than five, so there is nothing to choose.
 */
export function ProblemsPerSetField({
  choice,
  sets,
  value,
  customCount,
  onChange,
  disabled,
}: {
  choice: SizeChoice;
  sets: AssignableSet[];
  value: number;
  customCount?: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  if (!choice.offered) return null;
  const capped = cappedSets(sets, value);
  const pool = capped[0]?.poolSize ?? DEFAULT_SET_SIZE;
  return (
    <div className="space-y-2">
      <Label htmlFor="assign-count">{sets.length === 1 ? "Problems" : "Problems per set"}</Label>
      <Select
        value={customCount ? "custom" : String(value)}
        onValueChange={(v) => onChange(Number(v))}
        disabled={disabled}
      >
        <SelectTrigger id="assign-count" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {customCount && (
            <SelectItem value="custom" disabled>
              {customCount} selected by hand
            </SelectItem>
          )}
          {Array.from({ length: choice.max - choice.min + 1 }, (_, i) => choice.min + i).map(
            (n) => (
              <SelectItem key={n} value={String(n)}>
                {n} problems
              </SelectItem>
            ),
          )}
        </SelectContent>
      </Select>
      {capped.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {capped.length === 1
            ? `${capped[0].key} has ${pool} problems, so it gets all ${pool}.`
            : `${capped.map((s) => s.key).join(", ")} have fewer than ${value}, so they get all they have.`}
        </p>
      )}
    </div>
  );
}

export function AssignDialog({
  unitLabel,
  className,
  studentCount,
  sets,
  problemsPerSet,
  lessonsCourse = null,
  start,
  spacing,
  calendar,
  busy,
  onStart,
  onSpacing,
  onConfirm,
  onEditFirst,
  onClose,
}: {
  unitLabel: string;
  className: string;
  studentCount?: number;
  /** Published, unassigned, not skipped; in roadmap order. */
  sets: AssignableSet[];
  /** The number of problems this class was last given per set; the control opens on it. */
  problemsPerSet?: number | null;
  /** The course, when it has lessons: offers "Read the lessons first", with a preview of each. */
  lessonsCourse?: string | null;
  start: string;
  spacing: string;
  calendar: readonly DayOff[];
  busy: boolean;
  onStart: (v: string) => void;
  onSpacing: (v: string) => void;
  /** A returned error keeps this exact plan in the dialog for a safe retry. */
  onConfirm: (plan: PlannedAssignment[]) => Promise<void | string>;
  /**
   * "Edit problems first" for a single set: make the class's copy hidden from students and open it
   * in the editor, where it is assigned when the teacher is ready.
   */
  onEditFirst?: (plan: PlannedAssignment[]) => void;
  onClose: () => void;
}) {
  const [none] = useState(() => new Set<string>());
  const [keepStart, setKeepStart] = useState(false);
  const [retry, setRetry] = useState<{ error: string; plan: PlannedAssignment[] } | null>(null);
  const locked = busy || !!retry;
  const isSchoolDay = useMemo(() => schoolDays(calendar), [calendar]);
  const choice = sizeChoice(sets, problemsPerSet);
  const [count, setCountState] = useState(choice.initial);
  /** Problems the teacher chose by hand, by set key (positions in the set). */
  const [picks, setPicks] = useState<Record<string, number[]>>({});
  const [readFirst, setReadFirst] = useState(false);
  // The lessons the sets cover, in course order: what students would read.
  const lessonList = useMemo(
    () =>
      lessonsCourse
        ? lessonTopics({
            curriculumId: lessonsCourse,
            apTopics: sets.flatMap((s) => curriculumSet(lessonsCourse, s.key)?.topics ?? []),
          })
        : [],
    [lessonsCourse, sets],
  );
  const lessons = lessonList.length > 0;
  const lessonGuides = useLessons(lessonsCourse, lessonList);
  const [previewing, setPreviewing] = useState<LessonTarget | null>(null);
  const apCourse = lessonsCourse ? getCurriculum(lessonsCourse)?.apCourse : undefined;
  // Another size is another pick: a hand-made choice does not carry over.
  const setCount = (n: number) => {
    setCountState(n);
    setPicks({});
  };
  const startDate = parseDateInput(start);
  const adjusted =
    startDate && !isSchoolDay(startDate) ? nextSchoolDay(startDate, isSchoolDay) : null;
  const preview = useMemo(
    () =>
      (startDate
        ? planAssignments(sets, none, startDate, Number(spacing), isSchoolDay, keepStart)
        : []
      ).map(
        // Without the control nothing is chosen, and the copy gets the usual five.
        (p): PlannedAssignment => ({
          ...p,
          ...(choice.offered ? { count } : {}),
          ...(picks[p.key] ? { pick: picks[p.key] } : {}),
          ...(lessons && readFirst ? { readFirst: true } : {}),
        }),
      ),
    // startDate is derived from `start`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sets,
      none,
      start,
      spacing,
      isSchoolDay,
      keepStart,
      choice.offered,
      count,
      picks,
      lessons,
      readFirst,
    ],
  );

  const plan = retry?.plan ?? preview;
  async function confirm() {
    const error = await onConfirm(plan);
    if (error) setRetry({ error, plan });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto max-sm:gap-3 max-sm:p-5 sm:max-w-3xl lg:max-w-4xl">
        <DialogHeader className="pr-5">
          <DialogTitle className="break-words">Assign {unitLabel}</DialogTitle>
          <DialogDescription>
            {className}
            {studentCount !== undefined &&
              ` · ${studentCount} student${studentCount === 1 ? "" : "s"}`}
            {sets.length > 1 && ` · ${sets.length} sets`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="assign-start">{sets.length > 1 ? "First due date" : "Due date"}</Label>
            <Input
              id="assign-start"
              type="date"
              className="dark:[color-scheme:dark]"
              disabled={locked}
              value={start}
              onChange={(e) => {
                setKeepStart(false);
                onStart(e.target.value);
              }}
            />
          </div>
          {sets.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="assign-spacing">Then one</Label>
              <SpacingSelect
                id="assign-spacing"
                value={spacing}
                onChange={onSpacing}
                disabled={locked}
              />
            </div>
          )}
          <ProblemsPerSetField
            choice={choice}
            sets={sets}
            value={count}
            customCount={sets.length === 1 ? picks[sets[0].key]?.length : undefined}
            onChange={setCount}
            disabled={locked}
          />
        </div>
        {adjusted && startDate && (
          <div className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
            <p role="status">
              {dateLabel(startDate)} falls on a day off (
              {dayOffOn(startDate, calendar)?.label ?? "weekend"}).{" "}
              {keepStart
                ? "The selected date will be used."
                : `The due date moves to ${dateLabel(adjusted)}, the next school day.`}
            </p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="assign-keep-start"
                checked={keepStart}
                onCheckedChange={(checked) => setKeepStart(checked === true)}
                disabled={locked}
              />
              <Label htmlFor="assign-keep-start">Keep {dateLabel(startDate)} instead</Label>
            </div>
          </div>
        )}
        {lessons && (
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-4 py-3">
            <Checkbox
              id="assign-read-first"
              checked={readFirst}
              onCheckedChange={(v) => setReadFirst(v === true)}
              disabled={locked}
              aria-describedby="assign-read-first-help"
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <Label htmlFor="assign-read-first">Read the lessons first</Label>
              <p id="assign-read-first-help" className="text-xs text-muted-foreground">
                Students mark {lessonList.length === 1 ? "the lesson" : "each lesson"} as read
                before starting.
              </p>
              {apCourse && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                  <span className="text-xs text-muted-foreground">Preview:</span>
                  {lessonList.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPreviewing({ topic: t })}
                      disabled={!lessonGuides.guide}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-xs hover:border-primary/60 hover:text-primary disabled:opacity-60"
                    >
                      <ClickIcon icon={AnimatedBookOpen} className="size-3 shrink-0" aria-hidden />
                      <span className="font-semibold tabular-nums">{t}</span>
                      <span className="truncate">{apTopicInfo(t, apCourse)?.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {apCourse && (
          // What students would read, as they would see it (no teacher notes).
          <LessonDialog
            course={apCourse}
            guide={lessonGuides.guide}
            topics={lessonList}
            target={previewing}
            onTarget={setPreviewing}
          />
        )}
        {startDate ? (
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {plan.map((p) => (
              <li key={p.key} className="space-y-1 px-4 py-2.5">
                <AssignProblems
                  set={p}
                  count={choice.offered ? count : undefined}
                  pick={picks[p.key]}
                  onPick={(next) =>
                    setPicks((current) => {
                      if (next) return { ...current, [p.key]: next };
                      const rest = { ...current };
                      delete rest[p.key];
                      return rest;
                    })
                  }
                  single={sets.length === 1}
                  restoring={
                    p.archivedCount !== undefined &&
                    restoresArchived(p, { questionCount: p.archivedCount })
                  }
                  disabled={locked}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            Choose the first due date.
          </p>
        )}
        {retry ? (
          <p role="alert" className="text-sm text-destructive">
            {retry.error} Retry to finish the same plan. Sets already assigned stay in place.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Assigning makes {sets.length > 1 ? "all these sets" : "this set"} visible to students in{" "}
            {className} immediately.
            {sets.length > 1 && " Later due dates skip weekends and days off."}
            {onEditFirst &&
              plan.length === 1 &&
              " “Edit problems first” keeps the copy hidden until you assign it in the editor."}
          </p>
        )}
        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {retry ? "Close" : "Cancel"}
          </Button>
          {!retry && onEditFirst && plan.length === 1 && (
            <Button
              variant="outline"
              onClick={() => onEditFirst(plan)}
              disabled={locked}
              title="Opens this set in the editor. Students do not see it until you assign it there."
            >
              Edit problems first
            </Button>
          )}
          <StatefulButton
            onClick={confirm}
            disabled={busy || plan.length === 0}
            state={busyState(busy)}
            loadingText="Assigning…"
          >
            {retry
              ? "Retry assignment"
              : sets.length === 1
                ? "Assign set"
                : `Assign ${sets.length} sets`}
          </StatefulButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
