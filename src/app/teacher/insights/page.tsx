"use client";

import { RouteLoading } from "@/components/route-loading";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QuestionExample } from "./question-example";
import { useIsMobile } from "@/hooks/use-mobile";
import { Filter, Lightbulb } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { TeacherPageHeader, TeacherSummary } from "@/components/teacher/workspace";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apCourseOf, parseApUnitKey } from "@/data/ap";
import { ApUnitSelectItems } from "@/components/ap-unit-select-items";
import type { GroupRow, InsightsReport, TagRow } from "@/lib/insights";

interface InsightsResponse extends InsightsReport {
  assignments: {
    id: string;
    title: string;
    courseId: string | null;
    apCourse?: string | null;
    apUnit: number | null;
  }[];
  truncated: boolean;
  scopeLimited?: boolean;
  error?: string;
}

const ALL = "all";

function pct(share: number) {
  return `${Math.round(share * 100)}%`;
}

function TagCard({
  row,
  rank,
  denominator,
  query,
}: {
  query: string;
  row: TagRow;
  rank: number;
  denominator: number;
}) {
  const [open, setOpen] = useState(false);
  const [assignment, setAssignment] = useState(row.assignments[0]);
  const share = denominator ? row.studentCount / denominator : 0;
  const id = `tag-${row.tag}`;
  return (
    <li className="rounded-xl border border-border bg-card">
      <button
        type="button"
        className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-4 py-3 text-left hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-ring sm:px-5"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="mt-0.5 w-6 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">
          {rank}
        </span>
        <span className="min-w-0 flex-1 space-y-2">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.label}</span>
            {row.category === "procedural" && (
              <Badge variant="outline" className="text-xs font-normal">
                Procedural slip
              </Badge>
            )}
          </span>
          <span className="flex items-center gap-3">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${share * 100}%` }}
              />
            </span>
            <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
              <strong className="font-semibold text-foreground">
                {row.studentCount} of {denominator}
                <span className="sr-only"> students</span>
              </strong>{" "}
              · {share > 0 && share < 0.01 ? "<1%" : pct(share)}
            </span>
          </span>
        </span>
        <ClickIcon
          icon={AnimatedChevronDown}
          className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      <div id={id} hidden={!open} className="space-y-4 border-t px-4 py-4 text-sm sm:px-5 sm:pl-14">
        {row.description && <p className="text-muted-foreground">{row.description}</p>}
        {open && assignment && (
          <QuestionExample key={assignment.id} row={row} assignment={assignment} query={query} />
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Students
            </h4>
            <ul className="space-y-0.5">
              {row.students.map((s) => (
                <li key={s.id}>
                  <Link
                    className="hover:text-primary hover:underline"
                    href={`/teacher/grades/student?studentId=${s.id}`}
                  >
                    {s.name}
                  </Link>
                </li>
              ))}
              {row.studentCount > row.students.length && (
                <li className="text-muted-foreground">
                  and {row.studentCount - row.students.length} more
                </li>
              )}
            </ul>
          </div>
          <div className="space-y-1.5">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Assignments
            </h4>
            <ul className="space-y-0.5">
              {row.assignments.map((a) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <button
                    type="button"
                    className="min-w-0 cursor-pointer break-words text-left hover:underline aria-pressed:font-medium aria-pressed:text-accent-foreground"
                    aria-label={`Show example from ${a.title}`}
                    aria-pressed={assignment?.id === a.id}
                    onClick={() => setAssignment(a)}
                  >
                    {a.title}
                  </button>
                  <span className="tabular-nums text-muted-foreground">{a.studentCount}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              AP topics
            </h4>
            {row.topics.length ? (
              <ul className="space-y-0.5">
                {row.topics.map((t) => (
                  <li key={t.id} className="flex justify-between gap-2">
                    <span className="min-w-0 break-words">{t.label}</span>
                    <span className="tabular-nums text-muted-foreground">{t.studentCount}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No AP topic tagged</p>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function GroupCard({ title, rows, empty }: { title: string; rows: GroupRow[]; empty: string }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="px-4 py-4 sm:px-5">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="border-t px-4 py-3 sm:px-5">
        {rows.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((g) => (
              <li key={g.id} className="space-y-1 py-2.5">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words font-medium">{g.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {g.studentCount} {g.studentCount === 1 ? "student" : "students"}
                  </span>
                </div>
                <ol className="space-y-0.5 text-sm text-muted-foreground">
                  {g.top.map((t) => (
                    <li key={t.tag} className="flex justify-between gap-2">
                      <span className="min-w-0 break-words">{t.label}</span>
                      <span className="tabular-nums">{t.studentCount}</span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function TeacherInsightsPage() {
  const { user } = useAuth();
  // The class is shared with the other teacher pages (remembered, and in the URL as ?class=).
  const {
    classId: courseId,
    setClassId: setCourseId,
    classes,
    classesError,
    refreshClasses,
  } = useSelectedClass({ allowAll: true });
  const uid = user?.uid;
  const classNames = new Map(
    (classes ?? []).map((course) => [
      course.id,
      [course.name, course.period].filter(Boolean).join(" · "),
    ]),
  );
  const [assignmentId, setAssignmentId] = useState(ALL);
  const [apUnit, setApUnit] = useState(ALL);
  const changeClass = (v: string) => {
    setCourseId(v);
    setApUnit(ALL);
    setAssignmentId(ALL);
  };
  const [includePending, setIncludePending] = useState(true);
  const [showProcedural, setShowProcedural] = useState(true);
  const mobile = useIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{
    uid: string;
    query: string;
    refresh: number;
    assignments: InsightsResponse["assignments"];
    data?: InsightsResponse;
    error?: string;
  }>();

  const query = useMemo(() => {
    // An unresolved URL or remembered choice is not a request for all classes.
    if (!courseId) return null;
    const params = new URLSearchParams();
    if (courseId !== ALL) params.set("courseId", courseId);
    if (assignmentId !== ALL) params.set("assignmentId", assignmentId);
    // The picker's value names the course and the unit ("4", or "physics-2:9").
    const unit = apUnit === ALL ? null : parseApUnitKey(apUnit);
    if (unit) {
      params.set("apUnit", String(unit.unit));
      if (unit.course !== "physics-1") params.set("apCourse", unit.course);
    }
    if (!includePending) params.set("pending", "0");
    return params.toString();
  }, [courseId, assignmentId, apUnit, includePending]);

  useEffect(() => {
    if (!uid || query === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const request = { uid, query, refresh };
    async function load() {
      try {
        const res = await authenticatedFetch(`/api/teacher/insights?${query}`, { signal });
        const body = (await res.json()) as InsightsResponse;
        if (!res.ok) throw new Error(body.error || "Could not load the report");
        if (!signal.aborted) setResult({ ...request, data: body, assignments: body.assignments });
      } catch (e) {
        if (!signal.aborted) {
          setResult((last) => ({
            ...request,
            assignments: last?.uid === request.uid ? last.assignments : [],
            error: e instanceof Error ? e.message : "Could not load the report",
          }));
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [uid, query, refresh]);

  // Assignment choices cover every class, but the totals and rows belong to one query only.
  const previous = result?.uid === uid ? result : undefined;
  const current = previous?.query === query ? previous : undefined;
  const data = current?.data;
  const classFailed = classes === null && classesError;
  const loading = !classFailed && current?.refresh !== refresh;
  const error = classFailed
    ? "Could not load classes. Try refreshing."
    : !loading && current?.error;
  const assignments = useMemo(
    () =>
      (previous?.assignments ?? []).filter((a) => {
        const unit = apUnit === ALL ? null : parseApUnitKey(apUnit);
        return (
          (courseId === ALL || a.courseId === courseId) &&
          (!unit ||
            a.apUnit === null ||
            (a.apUnit === unit.unit && apCourseOf(a.apCourse) === unit.course))
        );
      }),
    [previous?.assignments, courseId, apUnit],
  );
  const rows = (data?.top || []).filter((r) => showProcedural || r.category === "conceptual");
  const filterCount =
    Number(apUnit !== ALL) +
    Number(assignmentId !== ALL) +
    Number(!includePending) +
    Number(!showProcedural);
  const denominator = data?.totals.studentsInScope ?? 0;

  return (
    <div className="space-y-6">
      <TeacherPageHeader
        title="Misconceptions"
        description={
          !mobile && "See which mistakes came up most often. Open a row to review student work."
        }
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/teacher/courses">By unit in Course</Link>
        </Button>
        <RefreshButton
          variant="ghost"
          loading={loading}
          failed={!!error}
          onClick={() => {
            if (classFailed) void refreshClasses().catch(() => {});
            else setRefresh((n) => n + 1);
          }}
        />
      </TeacherPageHeader>

      <Card className="min-w-0 gap-0 py-0">
        <CardHeader className="flex flex-wrap items-end gap-4 px-4 py-4 sm:px-5">
          <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-3 md:grid-cols-3">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="insights-class"
                className="block text-xs font-medium text-muted-foreground"
              >
                Class
              </label>
              <Select value={courseId} disabled={classes === null} onValueChange={changeClass}>
                <SelectTrigger id="insights-class" className="w-full min-w-0 cursor-pointer">
                  <SelectValue
                    placeholder={classFailed ? "Classes unavailable" : "Loading classes…"}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All classes</SelectItem>
                  {(classes ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {classNames.get(c.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9 md:hidden"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Filter aria-hidden /> Filters{filterCount > 0 && ` (${filterCount})`}
            </Button>
            <div
              className={`min-w-0 space-y-1.5 max-md:col-span-full ${filtersOpen ? "" : "max-md:hidden"}`}
            >
              <label
                htmlFor="insights-unit"
                className="block text-xs font-medium text-muted-foreground"
              >
                AP unit
              </label>
              <Select
                value={apUnit}
                onValueChange={(v) => {
                  setApUnit(v);
                  setAssignmentId(ALL);
                }}
              >
                <SelectTrigger id="insights-unit" className="w-full min-w-0 cursor-pointer">
                  <SelectValue placeholder="All units" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All units</SelectItem>
                  <ApUnitSelectItems />
                </SelectContent>
              </Select>
            </div>
            <div
              className={`min-w-0 space-y-1.5 max-md:col-span-full ${filtersOpen ? "" : "max-md:hidden"}`}
            >
              <label
                htmlFor="insights-assignment"
                className="block text-xs font-medium text-muted-foreground"
              >
                Assignment
              </label>
              <Select value={assignmentId} onValueChange={setAssignmentId}>
                <SelectTrigger id="insights-assignment" className="w-full min-w-0 cursor-pointer">
                  <SelectValue placeholder="All assignments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All assignments</SelectItem>
                  {assignments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.title}
                      {courseId === ALL && a.courseId && classNames.has(a.courseId)
                        ? ` · ${classNames.get(a.courseId)}`
                        : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className={`flex flex-wrap gap-4 text-sm ${filtersOpen ? "" : "max-md:hidden"}`}>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={includePending}
                onCheckedChange={(v) => setIncludePending(v === true)}
              />
              Include work awaiting review
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={showProcedural}
                onCheckedChange={(v) => setShowProcedural(v === true)}
              />
              Show procedural slips
            </label>
          </div>
        </CardHeader>
      </Card>

      {data && (data.truncated || data.scopeLimited) && (
        <p role="status" className="text-sm text-muted-foreground">
          Partial report. {data.truncated && "Only 20,000 records were read before filtering. "}
          {data.scopeLimited &&
            "Counts cover the 90 newest matching assignments. Filter by class, unit or assignment to narrow the scope."}
        </p>
      )}
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 px-4 py-6 text-center text-sm text-destructive"
        >
          {error}
        </p>
      ) : loading && !data ? (
        <RouteLoading layout="report" label="Loading report…" />
      ) : data && data.top.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Lightbulb className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">No misconceptions recorded yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Each time Scorpio grades a submission it records the misconceptions it finds. Assign a
              unit from your{" "}
              <Link href="/teacher/courses" className="text-primary hover:underline">
                Course
              </Link>{" "}
              and this report fills in as students submit.
            </p>
          </CardContent>
        </Card>
      ) : data ? (
        <>
          <TeacherSummary
            label="Report summary"
            items={[
              {
                label: mobile ? "Students flagged" : "Students with a misconception",
                value: `${data.totals.students} of ${data.totals.studentsInScope}`,
              },
              { label: "Submissions", value: data.totals.submissions },
              { label: "Answers flagged", value: data.totals.answers },
              {
                label: mobile ? "Misconceptions" : "Different misconceptions",
                value: data.totals.tags,
              },
            ]}
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section aria-labelledby="top-heading" className="min-w-0 space-y-3">
              <div>
                <h2 id="top-heading" className="text-lg font-semibold">
                  Top misconceptions
                  <span className="ml-3 hidden text-[13px] font-normal text-muted-foreground md:inline">
                    {courseId === ALL ? "All classes" : classNames.get(courseId)}
                  </span>
                </h2>
                <p className="text-sm text-muted-foreground">
                  <span className="max-md:sr-only">
                    Each student counts once per misconception.{" "}
                  </span>
                  {includePending ? "Includes work awaiting review." : "Graded work only."}
                </p>
              </div>
              {!rows.length && (
                <p className="text-sm text-muted-foreground">
                  Only procedural slips were recorded. Turn on “Show procedural slips” to view them.
                </p>
              )}
              <ol className="space-y-2">
                {rows.map((row, i) => (
                  <TagCard
                    key={JSON.stringify([uid, query, current?.refresh, row.tag])}
                    query={query ?? ""}
                    row={row}
                    rank={i + 1}
                    denominator={denominator}
                  />
                ))}
              </ol>
            </section>
            <aside className="min-w-0 space-y-6">
              <GroupCard
                title="By AP unit"
                rows={data.byUnit}
                empty="No assignments tagged with an AP unit yet."
              />
              <GroupCard
                title="By assignment"
                rows={data.byAssignment}
                empty="No assignments yet."
              />
              {courseId === ALL && data.byClass.length > 1 && (
                <GroupCard title="By class" rows={data.byClass} empty="" />
              )}
              <CardDescription className="px-1 text-xs">
                Misconceptions come from automatic grading: known wrong answers on multiple-choice
                and numeric questions, and the AI grader on written answers. Check a few before
                reteaching.
              </CardDescription>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
