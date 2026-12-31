"use client";

import { RouteLoading } from "@/components/route-loading";
import { useEffect, useMemo, useState } from "react";
import { pressed } from "@/lib/confetti";
import { celebrateFirst } from "@/lib/first-time";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Link2, Printer } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { PresentationIcon as AnimatedPresentation } from "@animateicons/react/lucide/presentation-icon";
import { planStartingAt } from "@/lib/curriculum-plan";
import { toast } from "@/lib/toast";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { useIdlePrefetch, prefetchOnce } from "@/hooks/use-idle-prefetch";
import { invalidateTeacherAssignments } from "@/lib/teacher-portal-cache";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { updateUserProfile } from "@/lib/firebase";
import { apUnitLabel } from "@/data/ap";
import {
  CURRICULA,
  curriculumUnits,
  getCurriculum,
  hasContent,
  setSequence,
} from "@/data/curricula";
import { CourseIcon, courseLook } from "@/components/teacher/course-icon";
import { loadPublishedSets, type PublishedSetInfo } from "@/lib/curriculum-client";
import { defaultCalendar, schoolDays } from "@/lib/school-calendar";
import {
  cloneSetToClass,
  sizeFor,
  runAssignments,
  type PlannedAssignment,
} from "@/lib/assign-sets";
import { classInvitePath } from "@/lib/onboarding-links";
import {
  WELCOME_SKIPPED_KEY,
  formatClassName,
  randomClassCode,
  defaultFirstDue,
  studentMessage,
} from "@/lib/first-run";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { AssignDialog } from "../courses/assign-dialog";
import { guideUnits } from "@/lib/guides";
import { welcomeSetSelection, type UnitSet } from "./set-selection";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { ClassModeChoice } from "@/components/teacher/class-mode-choice";
import { rememberClassOnPaper } from "@/lib/class-mode";
import { printHref } from "@/lib/print-href";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CreatedClass {
  id: string;
  name: string;
  code: string;
}

export default function WelcomeClient() {
  const { user, profile } = useAuth();
  const { refreshClasses } = useSelectedClass({ mirror: false });
  const router = useRouter();

  // The course the first class takes: its sets fill step 2. Fixed once the class exists.
  const [curriculumId, setCurriculumId] = useState(CURRICULA[0].id);
  const courseName = getCurriculum(curriculumId)?.name ?? "";
  const [className, setClassName] = useState(CURRICULA[0].name);
  const [period, setPeriod] = useState("");
  const [follow, setFollow] = useState(true);
  // Online, or on paper: a paper class is worksheets only, so its setup ends at the first worksheet.
  const [onPaper, setOnPaper] = useState(false);
  // A paper class joining mid-year: the unit it is on now. Earlier sets are left out of its plan.
  const [paperUnit, setPaperUnit] = useState("");
  const [creating, setCreating] = useState(false);
  const [classError, setClassError] = useState("");
  const [course, setCourse] = useState<CreatedClass | null>(null);

  const [sets, setSets] = useState<UnitSet[] | null>(null);
  const [setsError, setSetsError] = useState(false);
  const [chosenUnit, setUnit] = useState("");
  const [chosenSet, setChosenSet] = useState("");
  const [calendar] = useState(() => defaultCalendar());
  const [start, setStart] = useState(() => defaultFirstDue(schoolDays(calendar)));
  const [spacing, setSpacing] = useState("2");
  const [projecting, setProjecting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [done, setDone] = useState<PlannedAssignment[]>([]);
  // Keep the exact confirmed dates and picks for a retry, even if the first response was lost.
  const [plan, setPlan] = useState<PlannedAssignment[]>([]);

  useIdlePrefetch(
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" && !!course,
    () => {
      prefetchOnce("teacher:welcome:next-routes", () => {
        router.prefetch("/teacher");
        router.prefetch("/teacher/courses");
      });
    },
    [course, router],
  );

  useEffect(() => {
    let active = true;
    loadPublishedSets(curriculumId)
      .then((published: PublishedSetInfo[]) => {
        if (!active) return;
        const byKey = new Map(published.map((p) => [p.curriculumSetKey, p]));
        // Roadmap order comes from the course definition, not from when sets were published.
        setSets(
          curriculumUnits(curriculumId)
            .flatMap((u) =>
              u.sets.flatMap((def) => {
                const p = byKey.get(def.key);
                return p && p.questionCount > 0
                  ? [
                      {
                        sourceId: p.id,
                        key: def.key,
                        title: p.title,
                        apUnit: u.unit,
                        poolSize: p.questionCount,
                      },
                    ]
                  : [];
              }),
            )
            .sort((a, b) => setSequence(curriculumId, a.key) - setSequence(curriculumId, b.key)),
        );
      })
      .catch(() => {
        if (active) setSetsError(true);
      });
    return () => {
      active = false;
    };
  }, [curriculumId]);

  const chooseCourse = (id: string) => {
    const next = getCurriculum(id);
    if (!next || id === curriculumId) return;
    // A class still called after the old course is renamed with it; a name the teacher typed stays.
    if (className.trim() === courseName) setClassName(next.name);
    setCurriculumId(id);
    setSets(null);
    setSetsError(false);
    setUnit("");
    setChosenSet("");
    setPaperUnit("");
  };

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of sets ?? []) m.set(s.apUnit, (m.get(s.apUnit) ?? 0) + 1);
    return m;
  }, [sets]);
  const units = curriculumUnits(curriculumId);
  const unitsWithSets = units.filter((u) => counts.has(u.unit));
  const { unit, key, wholeUnit, selected, suggested, unavailable } = welcomeSetSelection(
    sets ?? [],
    curriculumId,
    profile?.warmUpSlug,
    chosenUnit,
    chosenSet,
  );
  const unitLabel = (n: number) => apUnitLabel(n, getCurriculum(curriculumId)?.apCourse);
  const paperStart = (sets ?? []).find((s) => String(s.apUnit) === paperUnit) ?? sets?.[0];

  const joinUrl = course ? new URL(classInvitePath(course.code), window.location.origin).href : "";
  const joinHost = course ? window.location.host : "";
  const first = done[0];
  const message = course
    ? studentMessage({
        className: course.name,
        code: course.code,
        joinUrl,
        firstTitle: first?.title,
        firstDue: first?.due,
      })
    : "";

  function skip() {
    try {
      localStorage.setItem(WELCOME_SKIPPED_KEY, "1");
    } catch {
      /* storage unavailable: still skip */
    }
    // Also on the profile, so another browser or device doesn't send them back here.
    if (user)
      updateUserProfile(user.uid, {
        preferences: { ...profile?.preferences, welcomeSkipped: true },
      }).catch(() => {});
    router.push("/teacher");
  }

  async function createClass() {
    if (!user || creating || !className.trim()) return;
    setClassError("");
    setCreating(true);
    const from = pressed();
    const name = formatClassName(className, period).slice(0, 120);
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const code = randomClassCode();
        const res = await authenticatedFetch("/api/courses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            code,
            // A paper class always follows its course: the worksheets come from it.
            ...(follow || onPaper ? { curriculumId: curriculumId } : {}),
            ...(onPaper ? { onPaper: true } : {}),
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          // Part-way through the course: the sets before this unit are skipped in the class's plan
          // (any of them can be brought back in Course). A failure here leaves the whole course.
          if (onPaper && paperStart && paperStart.key !== sets?.[0]?.key) {
            const planned = await authenticatedFetch(
              `/api/courses/${encodeURIComponent(body.id)}/plan`,
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ plan: planStartingAt(curriculumId, paperStart.key) }),
              },
            ).catch(() => null);
            if (!planned?.ok)
              toast.error(
                "The class was made, but its starting unit was not saved. Skip the earlier sets in Course.",
              );
          }
          setCourse({ id: body.id, name, code });
          void refreshClasses().catch(() => undefined);
          rememberClassOnPaper(onPaper);
          // The paper setup is done here: Home should not send the teacher back to this page.
          if (onPaper)
            updateUserProfile(user.uid, {
              preferences: { ...profile?.preferences, welcomeSkipped: true },
            }).catch(() => {});
          celebrateFirst("courses", user.uid, `first-class:${user.uid}`, { from });
          return;
        }
        if (body.error !== "Class code already exists")
          throw new Error(body.error || "Could not create the class.");
      }
      throw new Error("Could not create a unique class code. Try again.");
    } catch (e) {
      setClassError(e instanceof Error ? e.message : "Could not create the class. Try again.");
    } finally {
      setCreating(false);
    }
  }

  async function assign(planned: PlannedAssignment[]) {
    if (!course || assigning || !planned.length) return;
    setAssignError("");
    setAssigning(true);
    setPlan(planned);
    const from = pressed();
    const finished = new Set(done.map((d) => d.key));
    try {
      await runAssignments(
        planned.filter((p) => !finished.has(p.key)),
        (item) => cloneSetToClass(authenticatedFetch, course.id, item),
        (item) => setDone((cur) => [...cur, item]),
      );
      setReviewing(false);
      toast.success(planned.length === 1 ? "Set assigned." : "Unit assigned.");
      if (user)
        celebrateFirst("assignments", user.uid, `first-assignment:${user.uid}`, {
          justMade: planned.length,
          from,
        });
    } catch (e) {
      // A lost response can still mean a committed copy. Home must re-read before reporting progress.
      if (user) invalidateTeacherAssignments(user.uid);
      const error = e instanceof Error ? e.message : "Could not confirm this assignment.";
      setAssignError(error);
      setReviewing(false);
    } finally {
      setAssigning(false);
    }
  }

  const assigned = done.length > 0 && done.length === plan.length;
  const confirmed =
    plan.length === 1
      ? `Set ${plan[0].key} ${assigned ? "confirmed" : "awaiting confirmation"}`
      : `${done.length} of ${plan.length} sets confirmed`;
  const noOrg = !!profile && !profile.organizationId;

  return (
    <div className="space-y-6">
      <TeacherPageHeader
        title="Get started"
        description={
          onPaper
            ? "Create a class and print its first worksheet. It takes about a minute."
            : "Create a class, choose a problem set or a whole unit, then share the join code."
        }
      >
        <Button variant="ghost" onClick={skip}>
          {course ? "Back to Home" : "Skip for now"}
        </Button>
      </TeacherPageHeader>

      {noOrg && (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Join a Network first</CardTitle>
            <CardDescription>Classes belong to a Network.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/teacher/network">Set up your Network</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle>1. Create your class</CardTitle>
          <CardDescription>
            {course
              ? "Class created."
              : onPaper
                ? "A paper class has no join code: students never sign in."
                : "Students join with a code Scorpio generates."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {course ? (
            <p className="flex items-center gap-2 text-sm">
              <Check className="size-4 text-green-600" aria-hidden />
              {course.name}
              {onPaper && (
                <span className="text-muted-foreground">· on paper, worksheets only</span>
              )}
            </p>
          ) : (
            <form
              className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                createClass();
              }}
            >
              <div className="space-y-2 sm:col-span-3">
                <p className="text-sm font-medium">How will students do the work?</p>
                <ClassModeChoice
                  id="welcome-mode"
                  onPaper={onPaper}
                  onChange={setOnPaper}
                  disabled={creating}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-name">Class name</Label>
                <Input
                  id="class-name"
                  disabled={creating}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-period">Period (optional)</Label>
                <Input
                  id="class-period"
                  disabled={creating}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  maxLength={20}
                  placeholder="3"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="class-course">Course</Label>
                <Select value={curriculumId} onValueChange={chooseCourse} disabled={creating}>
                  <SelectTrigger
                    id="class-course"
                    className="w-full [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate"
                  >
                    <SelectValue>{courseName}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-2rem)]">
                    {CURRICULA.filter(hasContent).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <CourseIcon curriculumId={c.id} />
                        {c.name}
                        <span className="text-xs text-muted-foreground">
                          {courseLook(c.id).level} · {c.sets.length} sets
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {onPaper && unitsWithSets.length > 1 && (
                <div className="min-w-0 space-y-2 sm:col-span-3">
                  <Label htmlFor="paper-unit">Where is the class now?</Label>
                  <Select
                    value={paperUnit || String(unitsWithSets[0].unit)}
                    disabled={creating}
                    onValueChange={setPaperUnit}
                  >
                    <SelectTrigger
                      id="paper-unit"
                      className="w-full sm:w-80 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-w-[calc(100vw-2rem)]">
                      {unitsWithSets.map((u) => (
                        <SelectItem key={u.unit} value={String(u.unit)}>
                          Unit {u.unit}
                          {u.info?.title ? `: ${u.info.title}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Starting part-way leaves the earlier units out of this class&rsquo;s plan. You
                    can still print them, and bring them back in Course.
                  </p>
                </div>
              )}
              <div className={onPaper ? "hidden" : "flex items-center gap-2 sm:col-span-3"}>
                <Checkbox
                  id="follow-course"
                  disabled={creating}
                  checked={follow}
                  onCheckedChange={(c) => setFollow(c === true)}
                />
                <Label htmlFor="follow-course" className="font-normal">
                  Follow the {courseName} course (students see assignments grouped by unit)
                </Label>
              </div>
              <StatefulButton
                type="submit"
                className="sm:col-span-3 sm:justify-self-start"
                disabled={creating || noOrg || !className.trim()}
                state={busyState(creating)}
                loadingText="Creating…"
              >
                Create class
              </StatefulButton>
              {classError && (
                <p role="alert" className="text-sm text-destructive sm:col-span-3">
                  {classError}
                </p>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      {onPaper && (
        <Card className={`shadow-none ${course ? "" : "opacity-60"}`}>
          <CardHeader>
            <CardTitle>2. Print your first worksheet</CardTitle>
            <CardDescription>
              Every set of {courseName} prints as a worksheet with an answer key. You can change the
              problems, the title and the layout before printing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {setsError ? (
              <p role="alert" className="text-sm text-destructive">
                Could not load the sets. Refresh to try again, or print from{" "}
                <Link className="underline" href="/teacher/courses">
                  Course
                </Link>
                .
              </p>
            ) : sets === null ? (
              <RouteLoading layout="compact" label="Loading sets…" />
            ) : sets.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This course has no worksheets yet. Pick another course above.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {course ? (
                    <Button asChild>
                      <Link
                        href={printHref(curriculumId, (paperStart ?? sets[0]).key, course.id)}
                        target="_blank"
                      >
                        <Printer /> Print worksheet {(paperStart ?? sets[0]).key}
                      </Link>
                    </Button>
                  ) : (
                    <Button disabled>
                      <Printer /> Print worksheet {(paperStart ?? sets[0]).key}
                    </Button>
                  )}
                  {course && suggested && suggested.key !== paperStart?.key && (
                    <Button variant="outline" asChild>
                      <Link
                        href={printHref(curriculumId, suggested.key, course.id)}
                        target="_blank"
                      >
                        Print set {suggested.key} from your warm-up
                      </Link>
                    </Button>
                  )}
                  {course && (
                    <Button variant="outline" asChild>
                      <Link href="/teacher/courses">See every set</Link>
                    </Button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  After printing, Scorpio asks whether to count the set as done, so Course shows
                  where the class is. This class is worksheets only: to assign work online, switch
                  it to On Scorpio in its class settings.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {!onPaper && (
        <>
          <Card className={`shadow-none ${course ? "" : "opacity-60"}`}>
            <CardHeader>
              <CardTitle>2. Assign a problem set or unit</CardTitle>
              <CardDescription>
                {plan.length > 0
                  ? `${confirmed} for ${course?.name}.`
                  : "Preview problems and answers, choose how many to give, and check the due date before assigning."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {setsError ? (
                <p role="alert" className="text-sm text-destructive">
                  Could not load the unit library. Refresh to try again, or assign from{" "}
                  <Link className="underline" href="/teacher/courses">
                    Course
                  </Link>
                  .
                </p>
              ) : sets === null ? (
                <RouteLoading layout="compact" label="Loading units…" />
              ) : unitsWithSets.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No AP units are published yet. You can still{" "}
                  <Link className="underline" href="/teacher/create">
                    create your own assignment
                  </Link>
                  .
                </p>
              ) : (
                <>
                  {!plan.length ? (
                    <>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="min-w-0 space-y-2">
                          <Label htmlFor="unit">Unit</Label>
                          <Select
                            value={unit}
                            onValueChange={(v) => {
                              setUnit(v);
                              setChosenSet("");
                            }}
                            disabled={!course}
                          >
                            <SelectTrigger
                              id="unit"
                              className="w-full [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate"
                            >
                              <SelectValue placeholder="Choose a unit" />
                            </SelectTrigger>
                            <SelectContent className="max-w-[calc(100vw-2rem)]">
                              {units.map((u) => (
                                <SelectItem
                                  key={u.unit}
                                  value={String(u.unit)}
                                  disabled={!counts.has(u.unit)}
                                >
                                  {unitLabel(u.unit)}
                                  {!counts.has(u.unit) && " (not published yet)"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="min-w-0 space-y-2">
                          <Label htmlFor="welcome-set">Problem set</Label>
                          <Select
                            value={key}
                            onValueChange={setChosenSet}
                            disabled={!course || !wholeUnit.length}
                          >
                            <SelectTrigger
                              id="welcome-set"
                              className="w-full [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate"
                            >
                              <SelectValue placeholder="Choose a set" />
                            </SelectTrigger>
                            <SelectContent className="max-w-[calc(100vw-2rem)]">
                              {wholeUnit.map((s) => (
                                <SelectItem key={s.key} value={s.key}>
                                  {s.key} · {s.title.split(" · ").at(-1)}
                                </SelectItem>
                              ))}
                              {wholeUnit.length > 1 && (
                                <SelectItem value="unit">
                                  Whole unit ({wholeUnit.length} sets)
                                </SelectItem>
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      {suggested && key === suggested.key && (
                        <p className="text-sm text-muted-foreground">
                          Set {suggested.key} follows your warm-up. You can choose another set
                          before assigning.
                        </p>
                      )}
                      {unavailable && (
                        <p className="text-sm text-muted-foreground">
                          The set from your warm-up is unavailable. Choose another set to continue.
                        </p>
                      )}
                      <Button
                        disabled={!course || !selected.length}
                        onClick={() => setReviewing(true)}
                      >
                        {selected.length === 1
                          ? `Review set ${key}`
                          : selected.length
                            ? `Review ${selected.length} sets`
                            : "Review assignment"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <ul className="divide-y divide-border rounded-xl border border-border">
                        {plan.map((item) => (
                          <li
                            key={item.key}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                          >
                            <div className="min-w-0 break-words">
                              <p className="font-medium">{item.title}</p>
                              <p className="text-muted-foreground">
                                {item.pick?.length ?? sizeFor(item, item.count)}{" "}
                                {(item.pick?.length ?? sizeFor(item, item.count)) === 1
                                  ? "problem"
                                  : "problems"}{" "}
                                · Due{" "}
                                {item.due.toLocaleString(undefined, {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                                {item.readFirst && " · Reading required first"}
                              </p>
                            </div>
                            {done.some((d) => d.key === item.key) ? (
                              <span className="flex items-center gap-2">
                                <Check className="size-4 text-green-600" aria-hidden /> Visible to
                                students
                              </span>
                            ) : (
                              "Awaiting confirmation"
                            )}
                          </li>
                        ))}
                      </ul>
                      {assignError && (
                        <div className="space-y-3">
                          <p role="alert" className="text-sm text-destructive">
                            {assignError} Retry to finish the same plan. Sets already assigned stay
                            in place.
                          </p>
                          <Button onClick={() => assign(plan)} disabled={assigning}>
                            Retry assignment
                          </Button>
                          {course && (
                            <Button variant="link" asChild>
                              <Link
                                href={`/teacher/courses?class=${encodeURIComponent(course.id)}`}
                              >
                                Check Course
                              </Link>
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                  {reviewing && course && selected.length > 0 && (
                    <AssignDialog
                      unitLabel={
                        selected.length === 1 ? selected[0].title : unitLabel(Number(unit))
                      }
                      className={course.name}
                      sets={selected}
                      lessonsCourse={guideUnits(curriculumId).length ? curriculumId : null}
                      start={start}
                      spacing={spacing}
                      calendar={calendar}
                      busy={assigning}
                      onStart={setStart}
                      onSpacing={setSpacing}
                      onConfirm={assign}
                      onClose={() => setReviewing(false)}
                    />
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card className={`shadow-none ${course ? "" : "opacity-60"}`}>
            <CardHeader>
              <CardTitle>3. Invite your students</CardTitle>
              <CardDescription>Send this to your class by email, LMS or a slide.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {course ? (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-muted-foreground">Class code</span>
                    <code className="rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-base tracking-wider">
                      {course.code}
                    </code>
                    <CopyButton
                      text={course.code}
                      label="Copy code"
                      error="Could not copy the class code. Select the text and copy it instead."
                      variant="outline"
                      size="sm"
                    />
                    <CopyButton
                      text={joinUrl}
                      label="Copy link"
                      icon={<Link2 />}
                      error="Could not copy the invite link. Select the text and copy it instead."
                      variant="outline"
                      size="sm"
                    />
                    <Button variant="outline" size="sm" onClick={() => setProjecting(true)}>
                      <ClickIcon icon={AnimatedPresentation} />
                      Show on screen
                    </Button>
                  </div>
                  <Label htmlFor="student-message" className="sr-only">
                    Message for students
                  </Label>
                  <Textarea
                    id="student-message"
                    readOnly
                    value={message}
                    rows={6}
                    className="font-sans text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton
                      text={message}
                      label="Copy message"
                      error="Could not copy the message. Select the text and copy it instead."
                    />
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Create your class to get a join code.
                </p>
              )}
            </CardContent>
          </Card>

          {course && (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle>What happens next</CardTitle>
                <CardDescription role="status">
                  {assigned
                    ? "Students can see the assigned work. Share the class link or code with them."
                    : plan.length
                      ? "Check the unconfirmed work in step 2 before inviting students."
                      : "Your class is ready. No work has been assigned yet."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ol className="list-decimal space-y-2 pl-5 text-sm">
                  {!assigned && <li>Finish step 2 when you’re ready for students to start.</li>}
                  <li>
                    Students open the link or enter the code at {joinHost}/join, then sign in or
                    create an account. Check Classes to see who has joined {course.name}.
                  </li>
                  <li>
                    After students submit work, open Results to review answers and check the
                    Gradebook for scores.
                  </li>
                </ol>
                <Button asChild>
                  <Link href="/teacher">Go to Home</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {course && !onPaper && (
        <Dialog open={projecting} onOpenChange={setProjecting}>
          <DialogContent className="sm:max-w-3xl">
            <DialogTitle className="text-center text-2xl">Join {course.name}</DialogTitle>
            <DialogDescription className="text-center text-base">
              Put this on the projector. Students go to the address and enter the code.
            </DialogDescription>
            <div className="space-y-6 py-4 text-center">
              <div>
                <p className="text-sm text-muted-foreground">1. Go to</p>
                <p className="break-all font-mono text-2xl font-semibold sm:text-3xl">
                  {joinHost}/join
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">2. Enter this class code</p>
                <p className="font-mono text-[min(9vw,4.5rem)] font-bold tracking-[0.15em]">
                  {course.code}
                </p>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
