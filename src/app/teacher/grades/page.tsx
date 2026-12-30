"use client";

import { TeacherTableLoading } from "@/components/teacher/table-loading";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { cleanupStudentData } from "@/lib/firebase";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { toast } from "@/lib/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowDown, ArrowUp, ArrowUpDown, List, Search, Table2, Trash2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowUpRightIcon as AnimatedArrowUpRight } from "@animateicons/react/lucide/arrow-up-right-icon";
import { ChartColumnIcon as AnimatedChartColumn } from "@animateicons/react/lucide/chart-column-icon";
import { EllipsisIcon as AnimatedEllipsis } from "@animateicons/react/lucide/ellipsis-icon";
import Link from "next/link";
import { GradeExportButton } from "@/components/grade-export-button";
import { GradeDistributionChart } from "@/components/admin/grade-distribution-chart";
import { errorMessage } from "@/lib/error-utils";
import {
  invalidateTeacherResults,
  loadTeacherAssignments,
  teacherAssignmentsKey,
} from "@/lib/teacher-portal-cache";
import { gradebookKey, loadTeacherGradebook, type GradebookStudent } from "@/lib/teacher-gradebook";
import { usePortalResource } from "@/hooks/use-portal-resource";
import { invalidateCache } from "@/lib/portal-cache";
import { useIsMobile } from "@/hooks/use-mobile";
import { gradeColumns, GradebookSheet } from "./gradebook-sheet";
import { SubmissionPanel, type GradingQueue } from "./submission-panel";

export default function TeacherGradesPage() {
  return (
    <Suspense fallback={<TeacherTableLoading gradebook />}>
      <TeacherGrades />
    </Suspense>
  );
}

type SortField = "name" | "gradedCount" | "averageScore" | "pending";
type Sort = { field: SortField; ascending: boolean };

function TeacherGrades() {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const pendingOnly = searchParams.get("pending") === "1";
  const openAllClasses = useRef(pendingOnly && searchParams.get("class") === "all");
  // The class is shared with the other teacher pages (remembered, and in the URL as ?class=).
  const {
    classes,
    classesError,
    refreshClasses,
    archivedClasses,
    classId: selectedCourseId,
    setClassId: setSelectedCourseId,
  } = useSelectedClass({ allowAll: true });
  const mobile = useIsMobile();
  const layout = searchParams.get("layout");
  const sheet =
    layout === "sheet" ||
    (layout !== "summary" && !mobile && !pendingOnly && selectedCourseId !== "all");
  const courses = classes ?? [];
  const uid = user?.uid;
  const [queue, setQueue] = useState<GradingQueue | null>(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("all");
  const [showDistribution, setShowDistribution] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<string | null>(null);
  const [removal, setRemoval] = useState<{ from: GradebookStudent[]; ids: string[] }>();
  const loadAssignments = useCallback(
    async () => (uid ? loadTeacherAssignments(uid) : undefined),
    [uid],
  );
  const assignmentData = usePortalResource(
    uid ? teacherAssignmentsKey(uid) : null,
    loadAssignments,
  );
  const assignments = assignmentData.data ?? [];

  const key =
    uid && selectedCourseId ? gradebookKey(uid, selectedCourseId, selectedAssignmentId) : null;
  const loadGrades = useCallback(
    async () =>
      uid && selectedCourseId
        ? loadTeacherGradebook(uid, selectedCourseId, selectedAssignmentId)
        : undefined,
    [uid, selectedCourseId, selectedAssignmentId],
  );
  const grades = usePortalResource(key, loadGrades);
  const archivedClassIds = new Set(archivedClasses.map((course) => course.id));
  const students = (grades.data ?? [])
    .filter((student) => sheet || student.submissionCount > 0)
    .filter((student) => removal?.from !== grades.data || !removal?.ids.includes(student.id))
    .map((student) => ({
      ...student,
      pendingSubmissions: (student.pendingSubmissions ?? []).filter(
        (submission) => !submission.courseId || !archivedClassIds.has(submission.courseId),
      ),
    }));
  const pendingCount = students.reduce(
    (count, student) => count + student.pendingSubmissions.length,
    0,
  );
  const term = search.trim().toLowerCase();
  const order = sort ?? (pendingOnly ? undefined : { field: "name" as const, ascending: true });
  const visibleStudents = students
    .filter((student) => !pendingOnly || student.pendingSubmissions.length > 0)
    .filter(({ name, email }) => !term || `${name} ${email}`.toLowerCase().includes(term))
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name);
      if (!order) {
        // Keep the oldest submissions first until the teacher picks a column.
        return (
          (a.pendingSubmissions[0].submittedAt || Infinity) -
            (b.pendingSubmissions[0].submittedAt || Infinity) || byName
        );
      }
      const direction = order.ascending ? 1 : -1;
      switch (order.field) {
        case "name":
          return direction * byName;
        case "pending":
          return direction * (a.pendingSubmissions.length - b.pendingSubmissions.length) || byName;
        case "gradedCount":
          return (
            direction * (a.gradedCount - b.gradedCount || a.submissionCount - b.submissionCount) ||
            byName
          );
        case "averageScore":
          // Ungraded work stays below actual scores in either direction.
          return (
            Number(!a.gradedCount) - Number(!b.gradedCount) ||
            direction * (a.averageScore - b.averageScore) ||
            byName
          );
      }
    });

  function heading(field: SortField, label: string, className: string) {
    const active = order?.field === field;
    const Icon = !active ? ArrowUpDown : order.ascending ? ArrowUp : ArrowDown;
    return (
      <TableHead
        className={className}
        scope="col"
        aria-sort={active ? (order.ascending ? "ascending" : "descending") : undefined}
      >
        <button
          type="button"
          className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() =>
            setSort({ field, ascending: active ? !order.ascending : field === "name" })
          }
        >
          {field === "averageScore" ? (
            <>
              <span className="max-sm:sr-only">{label}</span>
              <span aria-hidden className="sm:hidden">
                Avg
              </span>
            </>
          ) : (
            label
          )}
          <Icon className="size-3.5 text-muted-foreground" aria-hidden />
        </button>
      </TableHead>
    );
  }
  const classFailed = classes === null && classesError;
  const loading = grades.data === undefined && !grades.failed && !classFailed;

  useEffect(() => {
    if (openAllClasses.current && classes !== null) {
      openAllClasses.current = false;
      setSelectedCourseId("all");
    }
  }, [classes, setSelectedCourseId]);

  function setPendingView(next: boolean) {
    if (next !== pendingOnly) setSort(undefined);
    const url = new URL(window.location.href);
    // Filtering the current sheet must not also change its layout.
    if (sheet) url.searchParams.set("layout", "sheet");
    if (next) url.searchParams.set("pending", "1");
    else url.searchParams.delete("pending");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  function setLayout(next: "sheet" | "summary") {
    const url = new URL(window.location.href);
    url.searchParams.set("layout", next);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  const deleteStudent = async (studentId: string) => {
    try {
      // 1. Cleanup Storage and Submissions
      await cleanupStudentData(
        studentId,
        selectedCourseId === "all" ? undefined : selectedCourseId,
      );

      if (grades.data) {
        const from = grades.data;
        setRemoval((previous) => ({
          from,
          ids: previous?.from === from ? [...previous.ids, studentId] : [studentId],
        }));
      }
      if (uid) invalidateTeacherResults(uid);
      toast.success("Student records removed.");
    } catch (error: unknown) {
      console.error("Error deleting student:", error);
      toast.error(`Failed to delete student: ${errorMessage(error)}`);
    }
  };

  const changeClass = (value: string) => {
    setSelectedCourseId(value);
    setSelectedAssignmentId("all");
  };
  const selectedAssignmentTitle = assignments.find(
    (assignment) => assignment.id === selectedAssignmentId,
  )?.title;
  const gradedStudents = visibleStudents.filter((student) => student.gradedCount > 0);
  const classNames = new Map(
    courses.map((course) => [course.id, [course.name, course.period].filter(Boolean).join(" · ")]),
  );
  const columns = sheet
    ? gradeColumns(
        assignments,
        students,
        selectedCourseId,
        selectedAssignmentId,
        pendingOnly,
        classNames,
      )
    : [];
  const displaySheet = columns.length > 0;

  return (
    <div className="space-y-6 max-md:space-y-4 max-md:[&>header]:border-none max-md:[&>header]:pb-0 max-md:[&>header>div:first-child]:sr-only max-md:[&>header>div:last-child]:w-full max-md:[&>header>div:last-child]:justify-between">
      <TeacherPageHeader title="Gradebook">
        <div
          role="group"
          aria-label="Gradebook layout"
          className="flex rounded-full border bg-muted/40 p-0.5"
        >
          {(
            [
              ["sheet", "Sheet", Table2],
              ["summary", "Summary", List],
            ] as const
          ).map(([value, label, Icon]) => {
            const active = sheet === (value === "sheet");
            return (
              <Button
                key={value}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={active}
                aria-label={label}
                title={label}
                className={cn(
                  "h-7 text-muted-foreground max-md:h-9 max-[380px]:has-[>svg]:px-1.5",
                  active && "bg-background text-foreground shadow-xs",
                )}
                onClick={() => setLayout(value)}
              >
                <Icon aria-hidden />
                <span className="md:max-lg:sr-only">{label}</span>
              </Button>
            );
          })}
        </div>
        <GradeExportButton
          compactOnMobile
          data={
            loading
              ? []
              : displaySheet
                ? { columns, students: visibleStudents }
                : visibleStudents.map((student) => ({
                    studentName: student.name,
                    studentEmail: student.email,
                    assignmentTitle: selectedAssignmentTitle || "All Assignments Summary",
                    score: student.gradedCount ? student.averageScore : null,
                    totalPoints: 100,
                    submittedAt: student.submittedAt
                      ? new Date(student.submittedAt).toLocaleDateString()
                      : "",
                  }))
          }
          filename={`grades-${selectedCourseId}-${new Date().toISOString().split("T")[0]}.csv`}
        />
      </TeacherPageHeader>

      <Card className="min-w-0 gap-0 py-0">
        <CardHeader className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
          <div
            role="group"
            aria-label="Gradebook view"
            className="inline-flex shrink-0 items-center rounded-full border border-border bg-muted/40 p-1"
          >
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={!pendingOnly}
              onClick={() => setPendingView(false)}
              className={cn(
                "h-8 gap-2 px-3.5 max-[380px]:gap-1 max-[380px]:px-2 text-muted-foreground",
                !pendingOnly && "bg-background text-foreground shadow-xs",
              )}
            >
              All students
              {!loading && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {students.length}
                </span>
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={pendingOnly}
              onClick={() => setPendingView(true)}
              className={cn(
                "h-8 gap-2 px-3.5 max-[380px]:gap-1 max-[380px]:px-2 text-muted-foreground",
                pendingOnly && "bg-background text-foreground shadow-xs",
              )}
            >
              To grade
              {!loading && (
                <span className="text-xs font-semibold tabular-nums text-primary">
                  {pendingCount}
                </span>
              )}
            </Button>
          </div>
          <label className="relative order-last min-w-0 flex-1 basis-full @min-[24rem]/card-header:order-none @min-[24rem]/card-header:basis-32 @min-[60rem]/card-header:max-w-46">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder="Find a student"
              aria-label="Find a student"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-10 rounded-full bg-muted pl-10 sm:h-9"
            />
          </label>
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @min-[60rem]/card-header:ml-auto @min-[60rem]/card-header:w-auto @min-[60rem]/card-header:grid-cols-[10rem_12rem_auto]">
            <div className="min-w-0 max-[380px]:col-span-full">
              <label htmlFor="gradebook-class" className="sr-only">
                Class
              </label>
              <Select value={selectedCourseId} onValueChange={changeClass} disabled={!classes}>
                <SelectTrigger
                  id="gradebook-class"
                  className="w-full min-w-0 cursor-pointer max-sm:h-10 max-sm:px-2"
                >
                  <SelectValue
                    placeholder={classFailed ? "Classes unavailable" : "Loading classes…"}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {classNames.get(course.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 flex-1 sm:flex-none">
              <label htmlFor="gradebook-assignment" className="sr-only">
                Assignment
              </label>
              <Select
                value={selectedAssignmentId}
                onValueChange={setSelectedAssignmentId}
                disabled={!classes}
              >
                <SelectTrigger
                  id="gradebook-assignment"
                  className="w-full min-w-0 cursor-pointer max-sm:h-10 max-sm:px-2"
                >
                  <SelectValue placeholder="All Assignments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    <span className="sm:hidden">All work</span>
                    <span className="hidden sm:inline">All assignments</span>
                  </SelectItem>
                  {assignments
                    .filter(
                      (assignment) =>
                        selectedCourseId === "all" || assignment.courseId === selectedCourseId,
                    )
                    .map((assignment) => (
                      <SelectItem key={assignment.id} value={assignment.id}>
                        {assignment.title || "Untitled"}
                        {selectedCourseId === "all" &&
                        assignment.courseId &&
                        classNames.has(assignment.courseId)
                          ? ` · ${classNames.get(assignment.courseId)}`
                          : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9 max-sm:size-10 max-sm:px-0"
              aria-label={showDistribution ? "Hide distribution" : "Grade distribution"}
              aria-expanded={showDistribution}
              aria-controls="grade-distribution"
              onClick={() => setShowDistribution((open) => !open)}
            >
              <ClickIcon icon={AnimatedChartColumn} />
              <span className="hidden sm:inline">
                {showDistribution ? "Hide distribution" : "Distribution"}
              </span>
            </Button>
          </div>
        </CardHeader>
        <div className="border-t" id="grade-distribution" hidden={!showDistribution}>
          {showDistribution && (
            <GradeDistributionChart
              submissions={
                loading ? [] : gradedStudents.map((student) => ({ score: student.averageScore }))
              }
              title={selectedAssignmentTitle || "Grade distribution"}
              description="Students grouped by their average score"
            />
          )}
        </div>
        <CardContent
          className={cn(
            "border-t p-0",
            !displaySheet && "[&_[data-slot=table-container]]:max-h-[72dvh]",
          )}
        >
          {loading ? (
            <TeacherTableLoading gradebook rowsOnly />
          ) : classFailed || (grades.failed && grades.data === undefined) ? (
            <div
              role="alert"
              className="space-y-3 px-5 py-10 text-center text-sm text-muted-foreground"
            >
              <p>{classFailed ? "Could not load classes." : "Could not load grades."}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (classFailed) void refreshClasses().catch(() => {});
                  else if (key) invalidateCache(key);
                }}
              >
                Retry
              </Button>
            </div>
          ) : visibleStudents.length === 0 ? (
            <p role="status" className="px-5 py-10 text-center text-sm text-muted-foreground">
              {term ? (
                "No matching students. Try a different name or email."
              ) : pendingOnly ? (
                "No submissions waiting for a grade in this view."
              ) : selectedCourseId === "all" && selectedAssignmentId === "all" ? (
                // Nothing filtered and still nothing: say what fills this page, not "match these filters".
                <>
                  No grades yet. Scores appear here as students turn in work; assign a unit from{" "}
                  <Link href="/teacher/courses" className="text-primary hover:underline">
                    Courses
                  </Link>{" "}
                  to get started.
                </>
              ) : (
                "No submissions match these filters."
              )}
            </p>
          ) : displaySheet ? (
            <GradebookSheet
              key={key}
              students={visibleStudents}
              columns={columns}
              heading={heading}
              openId={queue?.entries[queue.index]?.id}
              onOpen={(column, id) => {
                if (!uid) return;
                // Freeze the visible order. A save can re-sort grades or remove a pending row.
                const entries = visibleStudents.flatMap((student) => {
                  const cell = student.cells.get(column.id);
                  if (!cell || (cell.graded && pendingOnly && cell.id !== id)) return [];
                  return [{ id: cell.id, name: student.name }];
                });
                const index = entries.findIndex((entry) => entry.id === id);
                if (index >= 0) setQueue({ uid, title: column.title, entries, index });
              }}
            />
          ) : (
            <Table aria-label="Student grades" className="table-fixed lg:min-w-[42rem]">
              <TableHeader className="sticky top-0 z-10 bg-card [&_th]:bg-muted/40">
                <TableRow>
                  {heading("name", "Student", "pl-3 sm:pl-5 lg:w-[36%]")}
                  {heading("gradedCount", "Graded / submitted", "hidden w-[24%] lg:table-cell")}
                  {heading("averageScore", "Average", "hidden w-[16%] lg:table-cell")}
                  {heading("pending", "To grade", "w-24 sm:w-30 lg:w-auto")}
                  <TableHead className="w-10 lg:w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleStudents.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="min-w-0 whitespace-normal py-3 pl-3 sm:pl-5">
                      <Link
                        href={`/teacher/grades/student?studentId=${student.id}`}
                        className="group flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-ring lg:gap-3"
                        title={student.email || student.name}
                      >
                        <UserAvatar
                          name={student.name}
                          email={student.email}
                          className="max-[380px]:hidden size-8 shrink-0 bg-muted text-muted-foreground ring-1 ring-border/70 lg:size-9"
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium group-hover:text-primary">
                            <span className="break-words min-[380px]:truncate">{student.name}</span>
                            <ClickIcon
                              icon={AnimatedArrowUpRight}
                              aria-hidden="true"
                              className="hidden size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 lg:block"
                            />
                          </span>
                          {student.email && (
                            <span
                              className="hidden truncate text-xs text-muted-foreground lg:block"
                              title={student.email}
                            >
                              {student.email}
                            </span>
                          )}
                          <span className="block text-xs tabular-nums text-muted-foreground lg:hidden">
                            {student.gradedCount}/{student.submissionCount} graded
                            {student.gradedCount > 0 && ` · ${student.averageScore}% avg`}
                          </span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex items-center gap-3">
                        <span className="min-w-12 shrink-0 font-medium tabular-nums">
                          {student.gradedCount}
                          <span className="text-muted-foreground">
                            {" "}
                            / {student.submissionCount}
                          </span>
                        </span>
                        <Progress
                          value={
                            student.submissionCount
                              ? (student.gradedCount / student.submissionCount) * 100
                              : 0
                          }
                          aria-label={`${student.gradedCount} of ${student.submissionCount} submissions graded`}
                          className="hidden h-1.5 w-20 shrink-0 bg-muted [&_[data-slot=progress-indicator]]:bg-muted-foreground/60 md:block"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-medium tabular-nums lg:table-cell">
                      {student.gradedCount ? (
                        `${student.averageScore}%`
                      ) : (
                        <span aria-label="Awaiting a grade">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <PendingGrades student={student} classNames={classNames} />
                    </TableCell>
                    <TableCell className="p-1 text-right lg:pr-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={`Actions for ${student.name}`}
                          >
                            <ClickIcon icon={AnimatedEllipsis} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setStudentToDelete(student.id)}
                          >
                            <Trash2 /> Remove records
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {queue && queue.uid === uid && (
        <SubmissionPanel
          queue={queue}
          onMove={(index) => setQueue({ ...queue, index })}
          onClose={() => setQueue(null)}
        />
      )}

      <ConfirmDialog
        open={!!studentToDelete}
        onOpenChange={(open) => !open && setStudentToDelete(null)}
        title="Remove Student Records"
        description="Are you sure you want to remove this student from the gradebook? This will delete all their submissions and uploaded storage files to save space."
        onConfirm={() => studentToDelete && deleteStudent(studentToDelete)}
        confirmText="Remove"
        variant="destructive"
      />
    </div>
  );
}

function PendingGrades({
  student,
  classNames,
}: {
  student: GradebookStudent;
  classNames: Map<string, string>;
}) {
  const pending = student.pendingSubmissions;
  const gradeHref = (id: string) => `/teacher/submission/grade?id=${encodeURIComponent(id)}`;
  if (pending.length === 0) return <span className="text-muted-foreground">—</span>;
  if (pending.length === 1) {
    const submission = pending[0];
    return (
      <Button asChild size="sm" className="min-w-18 tabular-nums">
        <Link
          href={gradeHref(submission.id)}
          aria-label={`Grade ${submission.assignmentTitle} from ${student.name}`}
        >
          Grade 1
        </Link>
      </Button>
    );
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          className="min-w-18 tabular-nums"
          aria-label={`${pending.length} submissions to grade for ${student.name}`}
        >
          Grade {pending.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <p className="border-b px-3 py-2 text-sm font-medium">{student.name}</p>
        <ul className="max-h-72 divide-y divide-border overflow-y-auto">
          {pending.map((submission) => (
            <li key={submission.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{submission.assignmentTitle}</p>
                <p className="text-xs text-muted-foreground">
                  {submission.courseId && classNames.get(submission.courseId)}
                  {submission.submittedAt > 0 &&
                    ` · ${new Date(submission.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
                </p>
              </div>
              <Button asChild size="sm" className="h-7 shrink-0 text-xs">
                <Link
                  href={gradeHref(submission.id)}
                  aria-label={`Grade ${submission.assignmentTitle} from ${student.name}`}
                >
                  Grade
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
