"use client";
import { gradeReleased } from "@/components/student/grade-state";

import { HalftoneIllustration } from "@/components/halftone-illustration";
import { RouteLoading } from "@/components/route-loading";
import { useEffect, Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRefreshStudentPortalOnOpen, useStudentPortal } from "@/contexts/student-portal-context";
import { parseDueDate } from "@/lib/due-date";
import { JoinClassPrompt } from "@/components/student/join-class-form";
import { WorkspaceHeader } from "@/components/ui/workspace";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { ClickIcon } from "@/components/ui/click-icon";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { groupByUnit, sortByDueThenCourse } from "@/lib/student-grouping";
import { buildStudentRoadmap } from "@/lib/student-roadmap";
import { useAuth } from "@/contexts/auth-context";
import {
  localDraftKey,
  readLocalDraft,
  pickStartingAnswers,
  toMillis,
  type Answers,
} from "@/lib/answer-draft";
import { CircleCheck, ArrowRight } from "lucide-react";
import { FigureImage, problemFigure } from "@/components/student/problem-figure";
import { normalisePlan } from "@/lib/curriculum-plan";
import { getCurriculum } from "@/data/curricula";
import { apCourseName, isApCourseId, type ApCourseId } from "@/data/ap";

/** A stored due date (Timestamp, ISO string or epoch ms) as a Date, or null when there is none. */
function toDueDate(v: unknown): Date | null {
  return parseDueDate(v as Parameters<typeof parseDueDate>[0]);
}

/** Sort key that puts assignments with no due date last in either direction. */
const dueTime = (d: Date | null, dir: 1 | -1) => (d ? d.getTime() : dir * Number.MAX_SAFE_INTEGER);

interface Assignment {
  id: string;
  title: string;
  description: string;
  /** null when the teacher set no due date (shown as "No due date", never past due). */
  dueDate: Date | null;
  questions?: { id: string; text?: string }[];
  courseId: string;
  teacherId: string;
  curriculumId?: string;
  apCourse?: ApCourseId;
  curriculumSetKey?: string;
  curriculumSequence?: number;
}

interface SubmissionSummary {
  graded: boolean;
  score: number | null;
  time: number | null;
}

const VALID_FILTERS = new Set(["all", "pending", "submitted", "pastDue"]);
const VALID_SORTS = new Set(["dueDateAsc", "dueDateDesc", "titleAsc", "titleDesc"]);

export default function StudentAssignmentsPage() {
  const uid = useAuth().user?.uid;
  return (
    <Suspense fallback={<RouteLoading layout="list" label="Loading assignments…" heading />}>
      <StudentAssignmentsInner key={uid} uid={uid} />
    </Suspense>
  );
}

function StudentAssignmentsInner({ uid }: { uid?: string }) {
  const router = useRouter();
  const [receipt] = useState(() => {
    try {
      return uid ? sessionStorage.getItem("scorpio:receipt:" + uid) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (uid && receipt)
      try {
        sessionStorage.removeItem("scorpio:receipt:" + uid);
      } catch {
        /* Optional storage. */
      }
  }, [uid, receipt]);
  const searchParams = useSearchParams();
  const {
    notInClass,
    courseData,
    assignments: rawAssignments,
    submissions: rawSubmissions,
    dataReady,
    enrollmentError,
    dataError,
    refresh,
  } = useStudentPortal();
  useRefreshStudentPortalOnOpen();
  const loading = !dataReady;
  const loadError = enrollmentError || dataError;
  // "todo" (the default): what is still to hand in, by due date then course order, with handed-in
  // work behind a button. "all": every assignment with the status filter and, for a class on a
  // course roadmap, grouped by unit.
  const paramView = searchParams?.get("view");
  const paramFilter = searchParams?.get("filter");
  const paramSort = searchParams?.get("sort");
  const [view, setViewState] = useState<"todo" | "all">(paramView === "all" ? "all" : "todo");
  const [showSubmitted, setShowSubmittedState] = useState(searchParams?.get("submitted") === "1");
  const [filter, setFilterState] = useState<string>(
    paramFilter && VALID_FILTERS.has(paramFilter) ? paramFilter : "all",
  );
  const [sort, setSortState] = useState<string>(
    paramSort && VALID_SORTS.has(paramSort) ? paramSort : "dueDateAsc",
  );

  const syncUrl = useCallback(
    (next: { view: "todo" | "all"; filter: string; sort: string; submitted: boolean }) => {
      const params = new URLSearchParams();
      if (next.view !== "todo") params.set("view", next.view);
      if (next.filter !== "all") params.set("filter", next.filter);
      if (next.sort !== "dueDateAsc") params.set("sort", next.sort);
      if (next.submitted) params.set("submitted", "1");
      const qs = params.toString();
      router.replace(qs ? `/student/assignments?${qs}` : "/student/assignments", { scroll: false });
    },
    [router],
  );

  const setView = (next: "todo" | "all") => {
    setViewState(next);
    syncUrl({ view: next, filter, sort, submitted: showSubmitted });
  };
  const setFilter = (next: string) => {
    setFilterState(next);
    syncUrl({ view, filter: next, sort, submitted: showSubmitted });
  };
  const setSort = (next: string) => {
    setSortState(next);
    syncUrl({ view, filter, sort: next, submitted: showSubmitted });
  };
  const toggleSubmitted = () => {
    const next = !showSubmitted;
    setShowSubmittedState(next);
    syncUrl({ view, filter, sort, submitted: next });
  };

  // Set when the student's class follows a course roadmap; then assignments are grouped by unit.
  // The class's own order of sets, when its teacher changed it.
  // classCurriculum: the course the class follows now; sets from a course it followed before are not on its roadmap.
  const { followsCourse, apCourse, classCurriculum, setOrder } = useMemo<{
    followsCourse: boolean;
    apCourse: ApCourseId | undefined;
    classCurriculum: string | undefined;
    setOrder: string[] | undefined;
  }>(() => {
    const curriculumId = courseData?.curriculumId;
    const curriculum = curriculumId ? getCurriculum(curriculumId) : undefined;
    return {
      followsCourse: typeof curriculumId === "string",
      apCourse: curriculum?.apCourse,
      classCurriculum: curriculum?.id,
      setOrder:
        typeof curriculumId === "string" && curriculum
          ? normalisePlan(curriculumId, courseData?.curriculumPlan).order
          : undefined,
    };
  }, [courseData]);

  const assignments = useMemo<Assignment[]>(
    () =>
      rawAssignments.map((a) => ({
        ...(a as unknown as Assignment),
        id: a.id,
        title: a.title ?? "",
        description: typeof a.description === "string" ? a.description : "",
        dueDate: toDueDate(a.dueDate),
        courseId: a.courseId ?? "",
        teacherId: a.teacherId ?? "",
      })),
    [rawAssignments],
  );

  const { submissions, drafts } = useMemo(() => {
    const submittedMap = new Map<string, SubmissionSummary>();
    const drafts = new Map<string, Answers>();
    for (const s of rawSubmissions) {
      if (typeof s.assignmentId !== "string" || !s.assignmentId) continue;
      if (s.status === "draft") {
        const answers: Answers = {};
        for (const item of s.answers ?? []) {
          const a = item as { questionId?: string; answer?: string };
          if (a?.questionId && typeof a.answer === "string") answers[a.questionId] = a.answer;
        }
        drafts.set(
          s.assignmentId,
          pickStartingAnswers(
            answers,
            toMillis(s.updatedAt),
            uid ? readLocalDraft(localDraftKey(s.assignmentId, uid)) : null,
          ).answers,
        );
      } else {
        const existing = submittedMap.get(s.assignmentId);
        const graded = gradeReleased(s);
        const score = typeof s.score === "number" ? s.score : null;
        if (!existing || (!existing.graded && graded)) {
          submittedMap.set(s.assignmentId, { graded, score, time: toMillis(s.submittedAt) });
        }
      }
    }
    if (uid)
      for (const a of assignments) {
        if (submittedMap.has(a.id) || drafts.has(a.id)) continue;
        const local = readLocalDraft(localDraftKey(a.id, uid));
        if (local && Object.values(local.answers).some((value) => value.trim()))
          drafts.set(a.id, local.answers);
      }
    return { submissions: submittedMap, drafts };
  }, [rawSubmissions, assignments, uid]);
  const isPastDue = (date: Date | null) => !!date && date < new Date();
  function deadline(date: Date | null) {
    if (!date) return "No due date";
    return (
      (isPastDue(date) ? "Overdue · " : "Due ") +
      date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    );
  }
  // Filtering
  let filteredAssignments = assignments.filter((assignment) => {
    const isSubmitted = submissions.has(assignment.id);
    const pastDue = isPastDue(assignment.dueDate);
    if (filter === "submitted") return isSubmitted;
    if (filter === "pending") return !isSubmitted && !pastDue;
    if (filter === "pastDue") return !isSubmitted && pastDue;
    return true;
  });

  const counts = {
    all: assignments.length,
    pending: assignments.filter((a) => !submissions.has(a.id) && !isPastDue(a.dueDate)).length,
    submitted: assignments.filter((a) => submissions.has(a.id)).length,
    pastDue: assignments.filter((a) => !submissions.has(a.id) && isPastDue(a.dueDate)).length,
  };

  const toDo = sortByDueThenCourse(
    assignments.filter((a) => !submissions.has(a.id)),
    setOrder,
  );
  const handedIn = assignments
    .filter((a) => submissions.has(a.id))
    .sort((a, b) => (submissions.get(b.id)?.time ?? 0) - (submissions.get(a.id)?.time ?? 0));
  const received = receipt ? handedIn.find((a) => a.id === receipt) : undefined;
  const receivedTime = received && submissions.get(received.id)?.time;
  const roadmap = buildStudentRoadmap(
    classCurriculum,
    courseData?.curriculumPlan,
    assignments,
    rawSubmissions.flatMap((s) => (s.assignmentId ? [{ ...s, assignmentId: s.assignmentId }] : [])),
  );
  // Keep imminent deadlines first. Otherwise surface the earliest unfinished draft.
  const [openedAt] = useState(() => Date.now());
  const lead =
    toDo[0]?.dueDate && toDo[0].dueDate.getTime() <= openedAt + 86400000
      ? toDo[0]
      : (toDo.find((a) => drafts.has(a.id)) ?? toDo[0]);
  const draft = lead && drafts.get(lead.id);
  const problems = lead?.questions ?? [];
  const firstBlank = problems.findIndex((q) => !draft?.[q.id]?.trim());
  const count = problems.filter((q) => draft?.[q.id]?.trim()).length;
  const image = problemFigure(problems[Math.max(0, firstBlank)]?.text ?? "");
  const remaining = toDo.filter((a) => a !== lead);
  // Sorting
  filteredAssignments = filteredAssignments.sort((a, b) => {
    if (sort === "dueDateAsc") {
      return dueTime(a.dueDate, 1) - dueTime(b.dueDate, 1);
    } else if (sort === "dueDateDesc") {
      return dueTime(b.dueDate, -1) - dueTime(a.dueDate, -1);
    } else if (sort === "titleAsc") {
      return a.title.localeCompare(b.title);
    } else if (sort === "titleDesc") {
      return b.title.localeCompare(a.title);
    }
    return 0;
  });

  const renderItem = (assignment: Assignment) => {
    const submission = submissions.get(assignment.id);
    const isSubmitted = !!submission;
    const hasDraft = !isSubmitted && drafts.has(assignment.id);
    const ctaLabel = submission?.graded
      ? "Review"
      : isSubmitted
        ? "View"
        : hasDraft
          ? "Resume"
          : "Start";
    const sourceCourse = getCurriculum(assignment.curriculumId)?.apCourse ?? assignment.apCourse;
    const otherCourseName =
      apCourse && isApCourseId(sourceCourse) && apCourse !== sourceCourse
        ? apCourseName(sourceCourse)
        : undefined;

    return (
      <li
        key={assignment.id}
        className="flex items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-muted/20 sm:px-6"
      >
        <div className="min-w-0 space-y-1">
          <h2 className="break-words text-base font-medium">{assignment.title}</h2>
          {otherCourseName && (
            <p className="text-xs text-muted-foreground">From {otherCourseName}</p>
          )}
          {view === "all" && assignment.description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{assignment.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {assignment.questions?.length ?? 0}{" "}
            {assignment.questions?.length === 1 ? "question" : "questions"} ·{" "}
            <span
              className={!submission && isPastDue(assignment.dueDate) ? "text-destructive" : ""}
            >
              {submission?.time
                ? "Submitted " + new Date(submission.time).toLocaleDateString()
                : deadline(assignment.dueDate)}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            {submission?.graded
              ? "Graded"
              : submission
                ? "Submitted"
                : hasDraft
                  ? "In progress"
                  : "Not started"}
            {submission?.graded && submission.score !== null ? ` · ${submission.score}%` : ""}
          </p>
        </div>
        <Button
          asChild
          variant={isSubmitted ? "ghost" : "outline"}
          className="shrink-0 rounded-full"
        >
          <Link
            href={`/student/assignment-view?id=${encodeURIComponent(assignment.id)}`}
            aria-label={`${ctaLabel} ${assignment.title}`}
          >
            {ctaLabel}
            <ArrowRight />
          </Link>
        </Button>
      </li>
    );
  };

  const groups = followsCourse
    ? groupByUnit(filteredAssignments, setOrder, apCourse, classCurriculum)
    : null;

  return (
    <div className="space-y-6">
      <WorkspaceHeader title="Assignments" />
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
        >
          <span>Couldn&apos;t load your assignments right now.</span>
          <Button variant="outline" size="sm" onClick={() => void refresh({ force: true })}>
            Try again
          </Button>
        </div>
      )}
      {received && (
        <div
          role="status"
          className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-2xl border bg-card p-5 sm:flex"
        >
          <CircleCheck className="size-6 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">Assignment submitted</h2>
            <p className="text-sm text-muted-foreground">
              {received.title}
              {receivedTime
                ? " · " +
                  new Date(receivedTime).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : ""}
            </p>
          </div>
          <Button asChild variant="outline" className="col-start-2 w-fit">
            <Link href={`/student/assignment-view?id=${encodeURIComponent(received.id)}`}>
              View submission <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Assignments view"
          className="inline-flex rounded-lg border border-border bg-muted/40 p-1"
        >
          {(
            [
              ["todo", `To do${loading ? "" : ` (${toDo.length})`}`],
              ["all", "All coursework"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                view === id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {roadmap && roadmap.planned > 0 && (
          <span className="text-xs text-muted-foreground sm:text-sm">
            {roadmap.done} of {roadmap.planned} course sets submitted
          </span>
        )}
      </div>
      {view === "todo" ? (
        <div className="space-y-4">
          {!loading && !notInClass && lead && (
            <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-4 rounded-2xl border bg-card p-5 sm:gap-x-8 sm:px-7 sm:py-6">
              <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1">
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-primary">
                    {draft ? "In progress" : "Not started"}
                  </span>{" "}
                  ·{" "}
                  <span className={isPastDue(lead.dueDate) ? "text-destructive" : ""}>
                    {deadline(lead.dueDate)}
                  </span>
                </p>
                <h2 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">
                  {lead.title}
                </h2>
                {lead.description && (
                  <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">
                    {lead.description}
                  </p>
                )}
              </div>
              <div className="col-start-1 row-start-2 flex flex-wrap items-center gap-4">
                {!!problems.length && (
                  <div className="order-last flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <div className="hidden w-20 gap-1 sm:flex" aria-hidden>
                      {problems.length <= 15 ? (
                        problems.map((q) => (
                          <span
                            key={q.id}
                            className={`h-1.5 flex-1 rounded-full ${draft?.[q.id]?.trim() ? "bg-primary" : "bg-muted"}`}
                          />
                        ))
                      ) : (
                        <span className="h-1.5 w-full rounded-full bg-muted">
                          <span
                            style={{ width: (count / problems.length) * 100 + "%" }}
                            className="block h-full rounded-full bg-primary"
                          />
                        </span>
                      )}
                    </div>
                    {count} of {problems.length} answered
                  </div>
                )}
                <Button asChild className="rounded-full">
                  <Link
                    href={`/student/assignment-view?id=${encodeURIComponent(lead.id)}`}
                    aria-label={`${draft ? "Resume" : "Start"} ${lead.title}`}
                  >
                    {draft
                      ? firstBlank >= 0
                        ? `Resume question ${firstBlank + 1}`
                        : "Resume"
                      : "Start"}
                    <ArrowRight />
                  </Link>
                </Button>
              </div>
              {image && (
                <FigureImage
                  kind={image}
                  className="pointer-events-none col-start-2 row-start-2 h-16 w-24 select-none max-[375px]:hidden sm:row-span-2 sm:row-start-1 sm:h-32 sm:w-[clamp(10rem,24vw,18rem)]"
                />
              )}
            </section>
          )}
          {!!remaining.length && <h2 className="pt-3 text-lg font-semibold">Up next</h2>}
          {(!lead || loading || notInClass || !!remaining.length) && (
            <div className="overflow-hidden rounded-2xl border bg-card">
              {loading ? (
                <RouteLoading layout="rows" label="Loading assignments…" />
              ) : notInClass ? (
                <JoinClassPrompt what="your assignments" />
              ) : toDo.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  {handedIn.length > 0 ? (
                    <HalftoneIllustration kind="laurel" className="mx-auto mb-3 w-20" />
                  ) : (
                    <HalftoneIllustration kind="pencil" className="mx-auto mb-3 w-28" />
                  )}
                  {assignments.length === 0
                    ? "No coursework assigned yet."
                    : "You’re all caught up. Nothing is left to hand in."}
                </p>
              ) : (
                <ul className="divide-y divide-border">{remaining.map(renderItem)}</ul>
              )}
            </div>
          )}
          {!loading && handedIn.length > 0 && (
            <>
              <div className="flex items-center justify-between gap-2 pt-4">
                <h2 className="text-lg font-semibold">Recent submissions</h2>
                {handedIn.length > 2 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-expanded={showSubmitted}
                    aria-controls="past-submissions"
                    onClick={toggleSubmitted}
                  >
                    {showSubmitted ? "Show fewer" : `All (${handedIn.length})`}
                    <ClickIcon icon={AnimatedChevronDown} />
                  </Button>
                )}
              </div>
              <ul className="divide-y rounded-2xl border bg-card" id="past-submissions">
                {(showSubmitted ? handedIn : handedIn.slice(0, 2)).map(renderItem)}
              </ul>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-9">
                  Status:{" "}
                  {(() => {
                    if (filter === "all") return `All (${counts.all})`;
                    if (filter === "submitted") return `Submitted (${counts.submitted})`;
                    if (filter === "pending") return `Pending (${counts.pending})`;
                    if (filter === "pastDue") return `Past Due (${counts.pastDue})`;
                    return "All";
                  })()}{" "}
                  <ClickIcon icon={AnimatedChevronDown} className="w-3.5 h-3.5 ml-1.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onSelect={() => setFilter("all")}>
                  All ({counts.all})
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFilter("pending")}>
                  Pending ({counts.pending})
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFilter("submitted")}>
                  Submitted ({counts.submitted})
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFilter("pastDue")}>
                  Past Due ({counts.pastDue})
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {!followsCourse && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9">
                    Sort by:{" "}
                    {(() => {
                      if (sort === "dueDateAsc") return "Due Date (Earliest)";
                      if (sort === "dueDateDesc") return "Due Date (Latest)";
                      if (sort === "titleAsc") return "Title (A–Z)";
                      if (sort === "titleDesc") return "Title (Z–A)";
                      return "Due Date (Earliest)";
                    })()}{" "}
                    <ClickIcon
                      icon={AnimatedChevronDown}
                      className="w-3.5 h-3.5 ml-1.5 opacity-60"
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => setSort("dueDateAsc")}>
                    Due Date (Earliest)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSort("dueDateDesc")}>
                    Due Date (Latest)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSort("titleAsc")}>
                    Title (A–Z)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSort("titleDesc")}>
                    Title (Z–A)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-5 py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Coursework ({filteredAssignments.length})
              </span>
              <span className="text-xs text-muted-foreground">
                {followsCourse
                  ? "By unit, in course order"
                  : sort === "dueDateAsc"
                    ? "Earliest due first"
                    : sort === "dueDateDesc"
                      ? "Latest due first"
                      : sort === "titleAsc"
                        ? "Alphabetical (A–Z)"
                        : "Alphabetical (Z–A)"}
              </span>
            </div>

            {loading ? (
              <RouteLoading layout="rows" label="Loading assignments…" />
            ) : notInClass ? (
              <JoinClassPrompt what="your assignments" />
            ) : filteredAssignments.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No assignments match this view.</p>
            ) : groups ? (
              <div>
                {groups.map((group) => (
                  <section key={group.id} aria-labelledby={`group-${group.id}`}>
                    <h2
                      id={`group-${group.id}`}
                      className="border-b border-border/80 bg-muted/20 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      {group.label}
                    </h2>
                    <ul className="divide-y divide-border border-b border-border last:border-b-0">
                      {group.items.map(renderItem)}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-border">{filteredAssignments.map(renderItem)}</ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
