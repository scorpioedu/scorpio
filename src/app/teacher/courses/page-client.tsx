"use client";

// Courses: a ready-made path through the year for one class. Everything is changed where it is shown:
// assign a unit or one set, change a due date, skip a set or reorder units right on the roadmap;
// the Schedule tab moves many dates at once and holds the class's days off.
import { RouteLoading } from "@/components/route-loading";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  CalendarDays,
  CalendarRange,
  ChartNoAxesColumn,
  History,
  List as ListIcon,
  ListOrdered,
  UserPlus,
  Lock,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import { EllipsisIcon as AnimatedEllipsis } from "@animateicons/react/lucide/ellipsis-icon";
import { PlusIcon as AnimatedPlus } from "@animateicons/react/lucide/plus-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { guideUnits } from "@/lib/guides";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import {
  CURRICULA,
  curriculumNamedIn,
  curriculumUnits,
  getCurriculum,
  hasContent,
  type Curriculum,
} from "@/data/curricula";
import { defaultFirstDue, parseDateInput } from "@/lib/first-run";
import { deriveRoadmap, nextUnit, type RoadmapUnit } from "@/lib/curriculum-roadmap";
import {
  livePlan,
  normalisePlan,
  planStartingAt,
  type CurriculumPlan,
} from "@/lib/curriculum-plan";
import { boardColumns, boardStats, plannedDates } from "@/lib/course-board";
import { paceCourse } from "@/lib/course-pacing";
import { classCalendar, schoolDays } from "@/lib/school-calendar";
import { apiError, undoToast } from "@/lib/undo-toast";
import { useAdminAccess } from "@/lib/use-admin-access";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { ClassPicker } from "@/components/teacher/class-picker";
import { CourseOptionList } from "@/components/teacher/course-select";
import { CourseBadge, CourseIcon, courseLook, courseSize } from "@/components/teacher/course-icon";
import { useSelectedClass } from "@/contexts/selected-class-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AssignDialog } from "./assign-dialog";

/** Per class, how many old-course sets the teacher has seen and put the note about away. */
const ELSEWHERE_KEY = "scorpio.courses.elsewhere-seen";
import { assignmentHref } from "@/lib/assignment-actions";
import { parseProblemsPerSet } from "@/lib/assignment-defaults";
import { CourseStats } from "./course-stats";
import { UnitFilter } from "./unit-filter";
import { CourseCalendar } from "./calendar/course-calendar";
import { PlanEditor } from "./plan-editor";
import { RoadmapTab } from "./roadmap-tab";
import { ScheduleTab } from "./schedule-tab";
import { StartPointPicker } from "./start-point";
import { SetPreviewDialog, type PreviewTarget } from "./set-preview-dialog";
import { useCourseData } from "./use-course-data";
import { useSetActions, type Assigning } from "./use-set-actions";

/** List: the roadmap, unit by unit (the default). Calendar: every set on the day it is due. */
type View = "list" | "calendar";

/** Keep ?course=, ?view=, ?unit= and ?tab= in the address bar without a navigation. */
function setParam(name: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

export default function CoursesClient() {
  const isAdmin = useAdminAccess() === "admin";
  const params = useSearchParams();
  const router = useRouter();
  // A class has one course (or none), so the page shows the chosen class's course. Only a teacher
  // with no class yet browses courses freely (?course=).
  const [browse, setBrowse] = useState<Curriculum>(
    () => getCurriculum(params?.get("course") ?? "") ?? CURRICULA[0],
  );
  const chosen = useSelectedClass();
  const classCourse = getCurriculum(
    chosen.classes?.find((c) => c.id === chosen.classId)?.curriculumId,
  );
  const curriculum = classCourse ?? browse;
  // The List is where the page opens; ?view=calendar opens the Calendar. Anything else (an old
  // ?view=board link included) is the List.
  const [view, setViewState] = useState<View>(() =>
    params?.get("view") === "calendar" ? "calendar" : "list",
  );
  const [unit, setUnitState] = useState<number | null>(() => Number(params?.get("unit")) || null);
  // Schedule and days off opens in a side sheet; an old ?tab=schedule link opens it straight away.
  const [scheduleOpen, setScheduleOpen] = useState(() => params?.get("tab") === "schedule");
  const data = useCourseData(curriculum.id);
  const { classes, selected, published, loadError, classAssignments, progress } = data;

  const [spacing, setSpacing] = useState("2");
  const [startInput, setStartInput] = useState("");
  const [followBusy, setFollowBusy] = useState(false);
  /** The "Change course" dialog: the course picked in it, or undefined while it is closed. */
  const [courseDraft, setCourseDraftState] = useState<string | null | undefined>(undefined);
  /** In that dialog: the set the class starts the picked course at (null = from the beginning). */
  const [startKey, setStartKey] = useState<string | null>(null);
  const setCourseDraft = (next: string | null | undefined) => {
    setCourseDraftState(next);
    // The start point belongs to the course it was picked for.
    setStartKey(null);
  };
  const [assigning, setAssigning] = useState<Assigning | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [editing, setEditing] = useState(false);
  // The progress strip is out of the way until asked for, from the ⋯ menu.
  const [showProgress, setShowProgress] = useState(false);

  const setCurriculum = (c: Curriculum) => {
    setBrowse(c);
    setParam("course", c.id === CURRICULA[0].id ? null : c.id);
  };
  const setView = (v: View) => {
    setViewState(v);
    setParam("view", v === "list" ? null : v);
  };
  const setUnit = (u: number | null) => {
    setUnitState(u);
    setParam("unit", u === null ? null : String(u));
  };

  // The class on screen has a course, which is the one shown.
  const follows = !!selected && !!classCourse;
  /** The class has no course yet: the page asks for one instead of showing a roadmap. */
  const needsCourse = !!selected && !classCourse;
  // Sets the class was assigned from a course it no longer follows: kept, but not on this roadmap.
  const elsewhere = follows
    ? classAssignments.filter(
        (a) =>
          !a.archived &&
          typeof a.curriculumSetKey === "string" &&
          typeof a.curriculumId === "string" &&
          a.curriculumId !== curriculum.id,
      )
    : [];
  // A teacher can put the note about them away; it comes back if more turn up.
  const [elsewhereSeen, setElsewhereSeen] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem(ELSEWHERE_KEY) ?? "{}") ?? {};
    } catch {
      return {};
    }
  });
  const dismissElsewhere = (classId: string, count: number) => {
    const next = { ...elsewhereSeen, [classId]: count };
    setElsewhereSeen(next);
    try {
      localStorage.setItem(ELSEWHERE_KEY, JSON.stringify(next));
    } catch {
      // Private window: dismissed for this visit only.
    }
  };
  const shownElsewhere =
    elsewhere.length > 0 && !!selected && (elsewhereSeen[selected.id] ?? 0) < elsewhere.length;
  const elsewhereCourses = [
    ...new Set(elsewhere.map((a) => getCurriculum(a.curriculumId)?.name ?? "another course")),
  ];
  // A class called "AP Physics 2 - Period 3" is most likely taking AP Physics 2.
  const suggested = needsCourse ? curriculumNamedIn(selected.name)?.id : undefined;
  // A set the class has assigned is not skipped, whatever an older stored plan says.
  const plan = useMemo(
    () =>
      follows
        ? livePlan(
            normalisePlan(curriculum.id, selected?.curriculumPlan),
            new Set(
              classAssignments
                .filter(
                  (a) =>
                    !a.archived &&
                    typeof a.curriculumSetKey === "string" &&
                    (a.curriculumId === undefined || a.curriculumId === curriculum.id),
                )
                .map((a) => a.curriculumSetKey as string),
            ),
          )
        : null,
    [follows, curriculum.id, selected?.curriculumPlan, classAssignments],
  );
  const calendar = useMemo(() => classCalendar(selected?.daysOff), [selected?.daysOff]);
  const isSchoolDay = useMemo(() => schoolDays(calendar), [calendar]);
  // Until the teacher picks a date, the next set is due two school days from today.
  const start = startInput || defaultFirstDue(isSchoolDay);
  const startDate = parseDateInput(start);
  const actions = useSetActions({
    data,
    curriculum,
    follows,
    plan,
    startDate,
    spacing: Number(spacing),
    isSchoolDay,
    openAssign: setAssigning,
    closeAssign: () => setAssigning(null),
  });
  const { error, setError, toAssignable, assign, rowActions } = actions;
  const busy = followBusy ? "follow" : actions.busy;

  const roadmap = useMemo(
    () => deriveRoadmap(curriculum.id, published ?? [], selected ? classAssignments : [], plan),
    [curriculum.id, published, classAssignments, selected, plan],
  );
  const next = selected ? nextUnit(roadmap) : undefined;
  const pacing = useMemo(
    () =>
      paceCourse(roadmap, {
        start: startDate ?? new Date(),
        spacing: Number(spacing),
        isSchoolDay,
      }),
    // startDate is derived from `start`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roadmap, start, spacing, isSchoolDay],
  );

  const planned = useMemo(() => plannedDates(pacing), [pacing]);
  const publishedCount = published?.length ?? 0;
  const written = hasContent(curriculum);
  // The views are a class's look at its course: without a class (or before the course is written)
  // there is only the roadmap to browse.
  const canView = follows && written && published !== null && !loadError;
  const onCalendar = canView && view === "calendar";
  /** The class's course is loaded, so its actions can be offered. */
  const ready = canView;
  // The same numbers above every view.
  const stats = useMemo(
    () => boardStats(boardColumns(roadmap, progress?.sets, progress?.students ?? 0)),
    [roadmap, progress],
  );
  const assignedDated = useMemo(
    () =>
      roadmap.flatMap((u) =>
        u.sets
          .filter((s) => s.assignmentId && s.dueDate)
          .map((s) => ({ key: s.set.key, id: s.assignmentId!, due: s.dueDate! })),
      ),
    [roadmap],
  );

  /** Give the class its course, change it, or take it away (null). Assignments are never touched. */
  async function setClassCourse(next: string | null, startKey: string | null = null) {
    if (!selected || next === selected.curriculumId) return;
    // Starting part-way through skips the earlier sets in the class's plan.
    const startPlan = next ? planStartingAt(next, startKey) : null;
    const before = selected.curriculumId;
    // The plan belongs to the old course and is dropped with it; Undo puts it back.
    const planBefore = (selected.curriculumPlan ?? null) as CurriculumPlan | null;
    const change = async (curriculumId: string | null) => {
      const res = await authenticatedFetch(`/api/courses/${selected.id}/curriculum`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ curriculumId }),
      });
      if (!res.ok) throw new Error(await apiError(res, "Could not update the class."));
      data.patchClass(selected.id, { curriculumId, curriculumPlan: null });
    };
    setFollowBusy(true);
    setError("");
    try {
      await change(next);
      if (next && startPlan && startPlan.skipped.length > 0) await actions.savePlan(startPlan);
      setEditing(false);
      // Units are numbered per course, so the filter does not carry over.
      setUnit(null);
      undoToast(
        next
          ? `${selected.name} now follows ${getCurriculum(next)?.name}${
              startPlan?.skipped.length
                ? `, starting at ${startKey} (${startPlan.skipped.length} earlier sets skipped)`
                : ""
            }.`
          : `${selected.name} follows no course now. Its assignments are unchanged.`,
        async () => {
          await change(before);
          if (before && planBefore) await actions.savePlan(planBefore);
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the class.");
    } finally {
      setFollowBusy(false);
    }
  }

  const openUnit = useCallback(
    (unit: RoadmapUnit) =>
      setAssigning({
        label: `Unit ${unit.unit}: ${unit.info?.title ?? ""}`,
        sets: toAssignable(unit.assignable),
        unit,
      }),
    [toAssignable],
  );

  // /teacher/courses?assign=4 (from a unit guide) opens the assign dialog for that unit once;
  // ?assign=4C opens it for that one set.
  const assignParam = useRef(params?.get("assign"));
  useEffect(() => {
    const want = assignParam.current;
    if (!want || !selected || published === null) return;
    assignParam.current = null;
    setParam("assign", null);
    if (selected.onPaper) return;
    const unit = roadmap.find((u) => String(u.unit) === want);
    if (unit) {
      if (unit.assignable.length) openUnit(unit);
      return;
    }
    const s = roadmap.flatMap((u) => u.sets).find((x) => x.set.key === want);
    if (s && s.published && !s.assigned && !s.skipped && !s.paper)
      setAssigning({ label: `${s.set.key}: ${s.set.title}`, sets: toAssignable([s]) });
  }, [roadmap, selected, published, openUnit, toAssignable]);

  const look = courseLook(curriculum.id);

  // List or Calendar: on the Calendar it heads the page with the unit filter; on the List it sits
  // at the end of the class's figures.
  const viewToggle = (
    <div
      role="group"
      aria-label="View"
      className="inline-flex rounded-full border border-border bg-muted/40 p-1"
    >
      {(
        [
          ["list", "List", ListIcon],
          ["calendar", "Calendar", CalendarRange],
        ] as const
      ).map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => setView(value)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${view === value ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Icon className="size-4" aria-hidden /> {label}
        </button>
      ))}
    </div>
  );

  const schedule = selected && (
    <ScheduleTab
      course={curriculum.apCourse}
      classId={selected.id}
      roadmap={roadmap}
      classAssignments={classAssignments}
      pacing={pacing}
      start={start}
      spacing={spacing}
      calendar={calendar}
      customCalendar={selected.daysOff != null}
      isSchoolDay={isSchoolDay}
      onStart={setStartInput}
      onSpacing={setSpacing}
      onMoved={() => data.refreshClass()}
      onDaysOffSaved={(daysOff) => data.patchClass(selected.id, { daysOff })}
    />
  );

  return (
    <div className="space-y-6 md:pb-16">
      <TeacherPageHeader
        // With a course on screen, the course is the heading: its name, level and what it covers.
        title={
          needsCourse ? (
            "Course"
          ) : (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {curriculum.name}
              {look.level && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium tracking-normal ${look.tint}`}
                >
                  {look.level}
                </span>
              )}
            </span>
          )
        }
        leading={
          needsCourse ? undefined : (
            <CourseBadge
              curriculumId={curriculum.id}
              className="size-12 shrink-0 rounded-2xl"
              iconClassName="size-7"
            />
          )
        }
        description={
          needsCourse ? (
            "A class follows one course: its units in order, each with short auto-graded sets."
          ) : (
            <>
              {look.covers} <span className="whitespace-nowrap">{courseSize(curriculum)}.</span>
            </>
          )
        }
      >
        <ClassPicker
          onBeforeChange={(change) =>
            editing ? toast.info("Save or discard the new order first.") : change()
          }
        />
        {classes?.length === 0 && CURRICULA.length > 1 && (
          <Select
            value={curriculum.id}
            onValueChange={(id) => {
              const c = getCurriculum(id);
              if (c) setCurriculum(c);
            }}
          >
            <SelectTrigger aria-label="Course" className="w-64 max-w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRICULA.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  <span className="text-xs text-muted-foreground">
                    {hasContent(c) ? `${c.sets.length} sets` : "Planned"}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {/* On the List each unit has its own Assign button; the Calendar gets this one. */}
        {ready && next && !editing && onCalendar && !selected?.onPaper && (
          <Button
            onClick={() => openUnit(next)}
            disabled={busy !== null}
            title={`Unit ${next.unit}: ${next.info?.title ?? ""}`}
          >
            <ClickIcon icon={AnimatedPlus} aria-hidden /> Assign next {next.assignable.length}
            <span className="sr-only">
              {next.assignable.length === 1 ? " set" : " sets"}, from Unit {next.unit}
            </span>
          </Button>
        )}
        {/* Everything a teacher does now and then, the course included, behind one button. */}
        {selected && follows && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More course actions">
                <ClickIcon icon={AnimatedEllipsis} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuItem
                disabled={busy !== null || editing}
                onSelect={() => setCourseDraft(selected.curriculumId)}
              >
                <CourseIcon curriculumId={curriculum.id} />
                <span className="min-w-0 flex-1">
                  Change course
                  <span className="block truncate text-xs text-muted-foreground">
                    Now {curriculum.name}
                  </span>
                </span>
              </DropdownMenuItem>
              {ready && !editing && (
                <DropdownMenuItem onSelect={() => setShowProgress((v) => !v)}>
                  <ChartNoAxesColumn /> {showProgress ? "Hide" : "Show"} course progress
                </DropdownMenuItem>
              )}
              {ready && (
                <DropdownMenuItem onSelect={() => setScheduleOpen(true)}>
                  <CalendarDays /> Schedule &amp; days off
                </DropdownMenuItem>
              )}
              {ready && follows && plan && !editing && (
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <ListOrdered /> Reorder or skip sets
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TeacherPageHeader>

      {/* What used to be the class card: only the lines that have something to say. */}
      {written && classes === null && (
        <RouteLoading layout="compact" label="Loading your classes…" />
      )}
      {written && classes?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          You have no classes yet.{" "}
          <Link className="underline" href="/teacher/welcome">
            Create one
          </Link>{" "}
          to assign units. You can still browse and preview every set below.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {needsCourse && selected ? (
        <section aria-labelledby="choose-course" className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-primary">
              One step to set up
            </p>
            <h2 id="choose-course" className="text-2xl font-semibold tracking-tight">
              Which course is {selected.name} taking?
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Pick one and the class gets its whole year laid out: every unit in a teaching order,
              each with short auto-graded sets you can assign in a click, and a calendar of what is
              due when.
            </p>
          </div>
          <ul className="grid gap-4 lg:grid-cols-3">
            {CURRICULA.map((c) => {
              const look = courseLook(c.id);
              const units = curriculumUnits(c.id).filter((u) => u.sets.length > 0);
              const ready = hasContent(c);
              return (
                <li
                  key={c.id}
                  className="group flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-lg"
                >
                  <div className="flex items-start gap-4">
                    <CourseBadge
                      curriculumId={c.id}
                      className="size-14 rounded-2xl transition-transform group-hover:scale-105"
                      iconClassName="size-8"
                    />
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-lg font-semibold leading-tight">{c.name}</h3>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs">
                        {look.level && (
                          <span className={`rounded-full px-2 py-0.5 font-medium ${look.tint}`}>
                            {look.level}
                          </span>
                        )}
                        {c.id === suggested && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                            Matches the class name
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">{look.covers}</p>
                  <ol className="flex flex-wrap gap-1.5" aria-label={`Units of ${c.name}`}>
                    {units.map((u) => (
                      <li
                        key={u.unit}
                        className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"
                      >
                        <span className="tabular-nums text-foreground">{u.unit}</span>{" "}
                        {u.info?.title}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <span className="text-xs text-muted-foreground">{courseSize(c)}</span>
                    <Button
                      variant={c.id === suggested || !suggested ? "default" : "outline"}
                      disabled={busy !== null || !ready}
                      onClick={() => setCourseDraft(c.id)}
                    >
                      {ready ? `Start ${c.name}` : "Not ready yet"}
                      {ready && <ClickIcon icon={AnimatedArrowRight} aria-hidden />}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">
            Not teaching one of these? {selected.name} can stay without a course and keep using{" "}
            <Link className="underline underline-offset-2" href="/teacher/assignments">
              My Assignments
            </Link>
            . You can change the course at any time; assignments are never removed.
          </p>
        </section>
      ) : classes === null ? null : (
        <>
          {selected?.onPaper && canView && (
            // Said once, at the top: what this class can and cannot do.
            <p className="flex items-start gap-2.5 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium text-foreground">
                  {selected.name} is on paper: worksheets only.
                </span>{" "}
                Print a set, then mark it done. Nothing can be assigned online. To change that,
                switch the class to On Scorpio in its settings under{" "}
                <Link className="underline underline-offset-2" href="/teacher/students">
                  Classes
                </Link>
                .
              </span>
            </p>
          )}
          {selected &&
            (shownElsewhere || (canView && progress?.students === 0 && !selected.onPaper)) && (
              // The class's loose ends, as one quiet box with a line each.
              <ul className="space-y-1.5 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                {canView && progress?.students === 0 && !selected.onPaper && (
                  <li className="flex gap-2.5">
                    <UserPlus className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      No students yet. Share the join code{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {selected.code}
                      </span>{" "}
                      or an invite link from{" "}
                      <Link className="underline underline-offset-2" href="/teacher/students">
                        Classes
                      </Link>
                      . Sets you assign now will be waiting for them.
                    </span>
                  </li>
                )}
                {shownElsewhere && (
                  <li className="flex gap-2.5">
                    <History className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      {elsewhere.length === 1 ? "1 set" : `${elsewhere.length} sets`} from{" "}
                      {elsewhereCourses.join(" and ")} {elsewhere.length === 1 ? "is" : "are"} still
                      assigned from before the course changed. Students see{" "}
                      {elsewhere.length === 1 ? "it" : "them"} under Other assignments; find{" "}
                      {elsewhere.length === 1 ? "it" : "them"} in{" "}
                      <Link className="underline underline-offset-2" href="/teacher/assignments">
                        My Assignments
                      </Link>
                      .
                    </span>
                    <button
                      type="button"
                      onClick={() => dismissElsewhere(selected.id, elsewhere.length)}
                      className="-my-0.5 ml-auto shrink-0 rounded-md p-0.5 hover:bg-muted hover:text-foreground"
                      aria-label="Dismiss this note"
                      title="Dismiss"
                    >
                      <ClickIcon icon={AnimatedX} className="size-4" aria-hidden />
                    </button>
                  </li>
                )}
              </ul>
            )}

          {!written ? (
            <Card className="shadow-none" role="status">
              <CardHeader>
                <CardTitle>{curriculum.name} is planned</CardTitle>
                <CardDescription>
                  The units and sets below are the outline. Their problems are not written yet, so
                  nothing can be previewed or assigned yet. Classes can follow it once its first
                  sets are published.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            published !== null &&
            !loadError &&
            publishedCount < curriculum.sets.length && (
              <Card className="shadow-none" role="status">
                <CardHeader>
                  <CardTitle>
                    {publishedCount === 0
                      ? `${curriculum.name} is not published here yet`
                      : `${curriculum.sets.length - publishedCount} sets are not published here yet`}
                  </CardTitle>
                  <CardDescription>
                    {publishedCount === 0
                      ? `All ${curriculum.sets.length} sets are written. You can browse the roadmap now; sets can be assigned once they have been reviewed and published in this workspace.`
                      : "Sets marked “Not published yet” are written and can be assigned once they have been reviewed and published in this workspace."}
                  </CardDescription>
                </CardHeader>
                {isAdmin && (
                  <CardContent className="space-y-2 text-sm">
                    <p>
                      You are an admin. To publish: import the drafts into this project, approve
                      each problem, then press <strong>Publish set</strong> on the Sets tab.
                    </p>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/admin/content?tab=sets">Open Admin · Content · Sets</Link>
                    </Button>
                  </CardContent>
                )}
              </Card>
            )
          )}

          {canView && !editing && onCalendar && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              {viewToggle}
              {onCalendar && (
                <UnitFilter
                  units={roadmap.map((u) => ({ unit: u.unit, title: u.info?.title ?? "" }))}
                  value={roadmap.some((u) => u.unit === unit) ? unit : null}
                  onChange={setUnit}
                />
              )}
            </div>
          )}

          {canView && !editing && showProgress && (
            <CourseStats
              stats={stats}
              finish={pacing.finish}
              remaining={pacing.remaining}
              students={progress?.students ?? 0}
              loading={progress === null}
            />
          )}
          {loadError ? (
            <p role="alert" className="text-sm text-destructive">
              Could not load the roadmap. Refresh to try again.
            </p>
          ) : published === null || (selected && !data.classLoaded) ? (
            // Wait for the class's assignments too, so the roadmap never flashes "0 of 4 assigned".
            <RouteLoading layout="list" label="Loading roadmap…" />
          ) : editing && selected && follows && plan ? (
            <PlanEditor
              key={selected.id}
              classId={selected.id}
              className={selected.name}
              curriculumId={curriculum.id}
              saved={plan}
              assigned={assignedDated}
              onSaved={(saved) => data.patchClass(selected.id, { curriculumPlan: saved })}
              onDatesMoved={() => data.refreshClass()}
              onDone={() => setEditing(false)}
            />
          ) : onCalendar && selected && rowActions ? (
            <CourseCalendar
              key={`${selected.id}-${curriculum.id}`}
              curriculum={curriculum}
              roadmap={roadmap}
              progress={progress}
              pacing={pacing}
              daysOff={calendar}
              isSchoolDay={isSchoolDay}
              unit={unit}
              loaded={data.classLoaded}
              busy={busy !== null}
              onPreview={setPreview}
              actions={rowActions}
            />
          ) : (
            <RoadmapTab
              curriculum={curriculum}
              roadmap={roadmap}
              className={written ? (selected?.name ?? null) : null}
              progress={progress}
              nextUnitNumber={next?.unit}
              planned={planned}
              busy={busy !== null}
              onAssign={openUnit}
              onPreview={setPreview}
              actions={rowActions}
              toolbar={canView && !editing ? viewToggle : undefined}
            />
          )}
        </>
      )}

      {selected && (
        <Sheet open={scheduleOpen} onOpenChange={setScheduleOpen}>
          <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-2xl">
            <SheetHeader>
              <SheetTitle>Schedule and days off</SheetTitle>
              <SheetDescription>
                The pacing guide, moving due dates together, and the days {selected.name} does not
                meet.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{schedule}</div>
          </SheetContent>
        </Sheet>
      )}

      {selected && (
        <Dialog
          open={courseDraft !== undefined}
          onOpenChange={(open) => !open && setCourseDraft(undefined)}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Course for {selected.name}</DialogTitle>
              <DialogDescription>
                {selected.curriculumId
                  ? "A class follows one course, or none. Sets already assigned stay in the class with students’ work and show under Other assignments; the class’s own order and skipped sets belong to the old course and are dropped."
                  : "A class follows one course. Pick it, and where the class starts; both can be changed later."}
              </DialogDescription>
            </DialogHeader>
            <CourseOptionList
              value={courseDraft ?? null}
              current={selected.curriculumId}
              onChange={setCourseDraft}
            />
            {courseDraft && courseDraft !== selected.curriculumId && (
              <StartPointPicker
                key={courseDraft}
                curriculumId={courseDraft}
                value={startKey}
                onChange={setStartKey}
              />
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setCourseDraft(undefined)}>
                Cancel
              </Button>
              <Button
                disabled={busy !== null || (courseDraft ?? null) === selected.curriculumId}
                onClick={() => {
                  const next = courseDraft ?? null;
                  const start = startKey;
                  setCourseDraft(undefined);
                  void setClassCourse(next, start);
                }}
              >
                {!courseDraft
                  ? "Remove course"
                  : selected.curriculumId
                    ? "Change course"
                    : `Start ${getCurriculum(courseDraft)?.name ?? "course"}`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {assigning && selected && (
        <AssignDialog
          unitLabel={assigning.label}
          className={selected.name}
          studentCount={progress?.students}
          sets={assigning.sets}
          problemsPerSet={parseProblemsPerSet(selected.assignmentDefaults)}
          lessonsCourse={curriculum && guideUnits(curriculum.id).length > 0 ? curriculum.id : null}
          start={start}
          spacing={spacing}
          isSchoolDay={isSchoolDay}
          busy={busy === "assign"}
          onStart={setStartInput}
          onSpacing={setSpacing}
          onConfirm={(planned) => assign(assigning, planned)}
          onEditFirst={async (planned) => {
            const id = await actions.editFirst(planned);
            if (id) router.push(`${assignmentHref(id, "problems")}&review=1`);
          }}
          onClose={() => setAssigning(null)}
        />
      )}
      <SetPreviewDialog
        canShowKey
        classId={selected?.id}
        target={preview}
        onClose={() => setPreview(null)}
        onAssign={
          selected && preview && !selected.onPaper
            ? () => {
                const s = roadmap.flatMap((u) => u.sets).find((x) => x.set.key === preview.set.key);
                if (s && s.published && !s.assigned && !s.skipped && !s.paper) {
                  setPreview(null);
                  setAssigning({ label: `${s.set.key}: ${s.set.title}`, sets: toAssignable([s]) });
                }
              }
            : undefined
        }
      />
    </div>
  );
}
