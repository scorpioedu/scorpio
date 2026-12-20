"use client";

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
  planAssignments,
  runAssignments,
  type PlannedAssignment,
} from "@/lib/assign-sets";
import { classInvitePath } from "@/lib/onboarding-links";
import {
  WELCOME_SKIPPED_KEY,
  formatClassName,
  parseDateInput,
  randomClassCode,
  defaultFirstDue,
  studentMessage,
} from "@/lib/first-run";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { SpacingSelect } from "@/components/teacher/spacing-select";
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
import { withArticle } from "@/lib/article";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface UnitSet {
  id: string;
  key: string;
  title: string;
  apUnit: number;
  questionCount: number;
}
interface CreatedClass {
  id: string;
  name: string;
  code: string;
}
interface Scheduled {
  key: string;
  title: string;
  due: Date;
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
  const [unit, setUnit] = useState("");
  // A new class has no calendar of its own yet: US default holidays and winter break are skipped.
  const [isSchoolDay] = useState(() => schoolDays(defaultCalendar()));
  const [start, setStart] = useState(() => defaultFirstDue(isSchoolDay));
  const [spacing, setSpacing] = useState("2");
  const [amount, setAmount] = useState<"unit" | "first">("unit");
  const [projecting, setProjecting] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [done, setDone] = useState<Scheduled[]>([]);
  // Planned once per unit, so a retry after a failure keeps the same due dates.
  const [planState, setPlan] = useState<{ sig: string; items: PlannedAssignment[] }>({
    sig: "",
    items: [],
  });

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
                return p
                  ? [
                      {
                        id: p.id,
                        key: def.key,
                        title: p.title,
                        apUnit: u.unit,
                        questionCount: p.questionCount,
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
    setPaperUnit("");
  };

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of sets ?? []) m.set(s.apUnit, (m.get(s.apUnit) ?? 0) + 1);
    return m;
  }, [sets]);
  const units = getCurriculum(curriculumId) ? curriculumUnits(curriculumId) : [];
  const unitsWithSets = units.filter((u) => counts.has(u.unit));
  const wholeUnit = useMemo(
    () => (sets ?? []).filter((s) => String(s.apUnit) === unit),
    [sets, unit],
  );
  // "Just the first set" is the smallest way to try Scorpio with a class; the rest of the unit can
  // be assigned later from Course.
  const unitSets = useMemo(
    () => (amount === "first" ? wholeUnit.slice(0, 1) : wholeUnit),
    [wholeUnit, amount],
  );
  // The first worksheet of the unit a paper class starts at (the course's first set by default).
  const paperStart = (sets ?? []).find((s) => String(s.apUnit) === paperUnit) ?? sets?.[0];
  const startDate = parseDateInput(start);
  const planSig = `${unit}|${amount}|${start}|${spacing}`;
  // A plan made for different inputs is ignored (and replaced on the next Assign).
  const plan = planState.sig === planSig ? planState.items : [];
  const preview = useMemo(
    () =>
      startDate
        ? planAssignments(
            unitSets.map((s) => ({ sourceId: s.id, key: s.key, title: s.title })),
            new Set(),
            startDate,
            Number(spacing),
            isSchoolDay,
          )
        : [],
    [startDate, unitSets, spacing, isSchoolDay],
  );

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
    if (!user || !className.trim()) return;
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

  async function assignUnit() {
    if (!course || !startDate || unitSets.length === 0) return;
    setAssignError("");
    setAssigning(true);
    const from = pressed();
    // Resume safely after a partial failure: sets already copied are not copied again, and the
    // remaining ones keep the due dates planned the first time.
    const planned = plan.length ? plan : preview;
    if (!plan.length) setPlan({ sig: planSig, items: planned });
    const finished = new Set(done.map((d) => d.key));
    try {
      await runAssignments(
        planned.filter((p) => !finished.has(p.key)),
        (item) => cloneSetToClass(authenticatedFetch, course.id, item),
        (item) => {
          finished.add(item.key);
          setDone((cur) => [...cur, { key: item.key, title: item.title, due: item.due }]);
        },
      );
      toast.success("Unit assigned.");
      if (user)
        celebrateFirst("assignments", user.uid, `first-assignment:${user.uid}`, {
          justMade: planned.length,
          from: from,
        });
    } catch (e) {
      setAssignError(
        `${e instanceof Error ? e.message : "Could not assign this unit."} Press Assign again to continue; sets already assigned are kept.`,
      );
    } finally {
      setAssigning(false);
    }
  }

  const assigned = done.length > 0 && done.length === unitSets.length;
  const noOrg = !!profile && !profile.organizationId;

  return (
    <div className="space-y-6">
      <TeacherPageHeader
        title="Get started"
        description={
          onPaper
            ? "Create a class and print its first worksheet. It takes about a minute."
            : "Create a class, assign its first unit, and share the join code. It takes about five minutes."
        }
      >
        <Button variant="ghost" onClick={skip}>
          Skip for now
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
              ? "Your class is ready."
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
              className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                createClass();
              }}
            >
              <div className="space-y-2 sm:col-span-3">
                <p className="text-sm font-medium">How will students do the work?</p>
                <ClassModeChoice id="welcome-mode" onPaper={onPaper} onChange={setOnPaper} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-name">Class name</Label>
                <Input
                  id="class-name"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-period">Period (optional)</Label>
                <Input
                  id="class-period"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  maxLength={20}
                  placeholder="3"
                />
              </div>
              <StatefulButton
                type="submit"
                disabled={creating || noOrg || !className.trim()}
                state={busyState(creating)}
                loadingText="Creating…"
              >
                Create class
              </StatefulButton>
              <div className="space-y-2 sm:col-span-3">
                <Label htmlFor="class-course">Course</Label>
                <Select value={curriculumId} onValueChange={chooseCourse}>
                  <SelectTrigger id="class-course" className="w-full sm:w-80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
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
                <div className="space-y-2 sm:col-span-3">
                  <Label htmlFor="paper-unit">Where is the class now?</Label>
                  <Select
                    value={paperUnit || String(unitsWithSets[0].unit)}
                    onValueChange={setPaperUnit}
                  >
                    <SelectTrigger id="paper-unit" className="w-full sm:w-80">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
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
                  checked={follow}
                  onCheckedChange={(c) => setFollow(c === true)}
                />
                <Label htmlFor="follow-course" className="font-normal">
                  Follow the {courseName} course (students see assignments grouped by unit)
                </Label>
              </div>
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
              <p role="status" className="text-sm text-muted-foreground">
                Loading sets…
              </p>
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
              <CardTitle>2. Assign {withArticle(courseName)} unit</CardTitle>
              <CardDescription>
                Ready-made, auto-graded, answer keys included. Each assignment gets a due date.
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
                <p role="status" className="text-sm text-muted-foreground">
                  Loading units…
                </p>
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
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2 sm:col-span-3">
                      <Label htmlFor="unit">Unit</Label>
                      <Select
                        value={unit}
                        onValueChange={setUnit}
                        disabled={!course || assigning || done.length > 0}
                      >
                        <SelectTrigger id="unit" className="w-full">
                          <SelectValue placeholder="Choose a unit" />
                        </SelectTrigger>
                        <SelectContent>
                          {units.map((u) => {
                            const n = counts.get(u.unit) ?? 0;
                            return (
                              <SelectItem key={u.unit} value={String(u.unit)} disabled={n === 0}>
                                {apUnitLabel(u.unit)}{" "}
                                {n
                                  ? `(${n} assignment${n === 1 ? "" : "s"})`
                                  : "(not published yet)"}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Available now: {unitsWithSets.map((u) => `Unit ${u.unit}`).join(", ")}.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="amount">How much</Label>
                      <Select
                        value={amount}
                        onValueChange={(v) => setAmount(v as "unit" | "first")}
                        disabled={!course || assigning || done.length > 0}
                      >
                        <SelectTrigger id="amount" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unit">
                            The whole unit{wholeUnit.length ? ` (${wholeUnit.length})` : ""}
                          </SelectItem>
                          <SelectItem value="first">Just the first set</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="start">First due date</Label>
                      <Input
                        id="start"
                        type="date"
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                        disabled={!course || assigning || done.length > 0}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="spacing">Spacing</Label>
                      <SpacingSelect
                        id="spacing"
                        value={spacing}
                        onChange={setSpacing}
                        disabled={!course || assigning || done.length > 0}
                      />
                    </div>
                  </div>

                  {unit && unitSets.length > 0 && (
                    <ul className="divide-y divide-border rounded-xl border border-border">
                      {unitSets.map((s, i) => {
                        const ok = done.some((d) => d.key === s.key);
                        return (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                          >
                            <span className="min-w-0 break-words font-medium">{s.title}</span>
                            <span className="flex items-center gap-2 text-muted-foreground">
                              {ok && (
                                <Check className="size-4 text-green-600" aria-label="Assigned" />
                              )}
                              {(plan[i] ?? preview[i])
                                ? `Due ${(plan[i] ?? preview[i]).due.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`
                                : "Pick a start date"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {assignError && (
                    <p role="alert" className="text-sm text-destructive">
                      {assignError}
                    </p>
                  )}
                  {assigned ? (
                    <p className="flex items-center gap-2 text-sm">
                      <Check className="size-4 text-green-600" aria-hidden />
                      All {done.length} assignment{done.length === 1 ? "" : "s"} assigned to{" "}
                      {course?.name}.
                    </p>
                  ) : (
                    <StatefulButton
                      onClick={assignUnit}
                      disabled={
                        !course || !unit || !startDate || assigning || unitSets.length === 0
                      }
                      state={busyState(assigning)}
                      loadingText="Assigning…"
                    >
                      {unit
                        ? unitSets.length === 1
                          ? "Assign it to my class"
                          : `Assign all ${unitSets.length} to my class`
                        : "Assign unit"}
                    </StatefulButton>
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
                <CardDescription>You don’t need to do anything else today.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ol className="list-decimal space-y-2 pl-5 text-sm">
                  <li>
                    Students open the link or enter the code, make an account, and land in{" "}
                    {course.name}. They show up under Classes as they join.
                  </li>
                  <li>
                    {first
                      ? `They do ${first.title}. Scorpio grades it as each one turns it in.`
                      : "Once you assign work, Scorpio grades it as each student turns it in."}
                  </li>
                  <li>
                    Scores appear on Home and in the Gradebook, and Misconceptions shows what the
                    class got wrong and why.
                  </li>
                </ol>
                <p className="text-sm text-muted-foreground">
                  We’ll email you when your first student joins and when the first results are in.
                  Home keeps a short checklist until then.
                </p>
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
                  {joinHost}/signup
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">2. Enter this class code</p>
                <p className="font-mono text-5xl font-bold tracking-[0.2em] sm:text-7xl">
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
