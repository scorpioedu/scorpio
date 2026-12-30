"use client";

import Link from "next/link";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { timeOf } from "@/lib/assignment-listing";
import { parseDueDate } from "@/lib/due-date";
import type { GradebookStudent } from "@/lib/teacher-gradebook";
import type { TeacherAssignmentRecord } from "@/lib/teacher-portal-cache";
import { cn } from "@/lib/utils";

export function gradeColumns(
  assignments: TeacherAssignmentRecord[],
  students: GradebookStudent[],
  courseId: string,
  assignmentId: string,
  pendingOnly: boolean,
  classNames: Map<string, string>,
) {
  const submitted = new Set<string>();
  for (const student of students) {
    for (const [id, cell] of student.cells) {
      if (!pendingOnly || !cell.graded) submitted.add(id);
    }
  }
  // A class has a shared roster. Across classes show only work with submissions
  // so library sets, empty drafts and unrelated classes don't fill the sheet.
  const dates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  return assignments
    .filter((item) => courseId === "all" || item.courseId === courseId)
    .filter((item) => assignmentId === "all" || item.id === assignmentId)
    .map((item) => {
      const due = parseDueDate(item.dueDate);
      const course = item.courseId && classNames.get(item.courseId);
      const archived = item.archivedAt != null || (!!item.courseId && !course);
      const detail = [
        courseId === "all" && course,
        archived ? "Archived" : due ? `Due ${dates.format(due)}` : "No due date",
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        id: item.id,
        title: item.title || "Untitled assignment",
        detail,
        course: courseId === "all" && course ? course : "",
        archived,
        submitted: submitted.has(item.id),
        date: due?.getTime() ?? timeOf(item.createdAt),
      };
    })
    .filter((item) =>
      pendingOnly
        ? item.submitted && !item.archived
        : item.submitted || (courseId !== "all" && !item.archived) || item.id === assignmentId,
    )
    .sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        a.course.localeCompare(b.course) ||
        Number(b.submitted) - Number(a.submitted) ||
        (a.submitted ? b.date - a.date : a.date - b.date) ||
        a.title.localeCompare(b.title),
    );
}

type Columns = ReturnType<typeof gradeColumns>;

// Keep normal links and table semantics. Only the active score is a Tab stop,
// and arrow keys move across blank cells as well as submitted work.
function navigate(event: KeyboardEvent<HTMLTableSectionElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const cell = (event.target as HTMLElement).closest("td");
  const row = cell?.closest("tr");
  if (!cell || !row || !cell.hasAttribute("data-score")) return;
  let i = row.sectionRowIndex;
  let j = cell.cellIndex;
  switch (event.key) {
    case "ArrowUp":
      i--;
      break;
    case "ArrowDown":
      i++;
      break;
    case "ArrowLeft":
      j--;
      break;
    case "ArrowRight":
      j++;
      break;
    case "Home":
      j = 2;
      break;
    case "End":
      j = row.cells.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const target = event.currentTarget.rows[i]?.cells[j]?.querySelector<HTMLElement>("[tabindex]");
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function GradebookSheet({
  students,
  columns,
  heading,
  onOpen,
  openId,
}: {
  students: GradebookStudent[];
  columns: Columns;
  onOpen: (column: Columns[number], submissionId: string) => void;
  openId?: string;
  heading: (field: "name" | "averageScore", label: string, className: string) => ReactNode;
}) {
  const [active, setActive] = useState<{ student: string; column: string }>();
  const selected =
    active &&
    students.some((s) => s.id === active.student) &&
    columns.some((c) => c.id === active.column)
      ? active
      : undefined;
  return (
    <>
      <div
        data-slot="table-container"
        className={cn(
          "overflow-auto scroll-pt-24 scroll-pb-14 [scroll-padding-left:var(--name)]",
          "[--name:6.5rem] min-[380px]:[--name:7.5rem] sm:[--name:11rem] lg:[--name:13rem]",
          "[--average:3.75rem] sm:[--average:6.5rem] [--cell:7rem] min-[380px]:[--cell:9.25rem]",
          // Room for the filters and floating Support button, even with two toolbar rows.
          "[--controls:32rem] sm:[--controls:27rem] md:[--controls:24rem] min-[1340px]:[--controls:20rem]",
          "max-h-[max(14rem,calc(100dvh-var(--controls)))]",
        )}
      >
        <table
          aria-label="Student grades"
          aria-describedby="sheet-navigation"
          style={{
            minWidth: `calc(var(--name) + var(--average) + ${columns.length} * var(--cell))`,
          }}
          className="w-full table-fixed border-separate border-spacing-0 text-sm tabular-nums [&_th]:border-b [&_td]:border-b [&_tr>:not(:last-child)]:border-r"
        >
          <thead className="sticky top-0 z-20 bg-muted text-left">
            <tr>
              {heading("name", "Student", "sticky left-0 z-10 w-(--name) bg-muted pl-3 sm:pl-4")}
              {heading("averageScore", "Average", "w-(--average) bg-muted px-1 [&>button]:mx-auto")}
              {columns.map(({ id, title, detail, course }) => (
                <th key={id} scope="col" className="h-20 bg-muted px-3 py-2 font-medium">
                  <Link
                    href={`/teacher/assignment-view?id=${encodeURIComponent(id)}`}
                    prefetch={false}
                    title={`${title} · ${detail}`}
                    className="block rounded-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="line-clamp-2 h-8 wrap-anywhere leading-4">{title}</span>
                    <span className="mt-1 block truncate text-xs font-normal text-muted-foreground">
                      {course || detail}
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody onKeyDown={navigate}>
            {students.map((student, i) => (
              <tr key={student.id} className="group hover:bg-muted/40 focus-within:bg-muted/40">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-card px-3 text-left font-medium sm:px-4"
                >
                  <Link
                    href={`/teacher/grades/student?studentId=${encodeURIComponent(student.id)}`}
                    prefetch={false}
                    className="block truncate rounded-sm leading-11 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring group-focus-within:text-primary"
                    title={[student.name, student.email].filter(Boolean).join(" · ")}
                  >
                    {student.name}
                  </Link>
                </th>
                <td className="bg-muted/30 text-center font-medium">
                  {student.gradedCount ? (
                    `${student.averageScore}%`
                  ) : (
                    <span aria-label="No grades">—</span>
                  )}
                </td>
                {columns.map(({ id, title, archived, detail }, j) => {
                  const cell = student.cells.get(id);
                  const pending = cell && !cell.graded && !archived;
                  const label = !cell
                    ? "No submission"
                    : cell.score !== null
                      ? `${cell.score}%`
                      : pending
                        ? "Grade"
                        : cell.graded
                          ? "No score"
                          : "Ungraded";
                  const description = `${student.name} · ${title} · ${detail} · ${label}`;
                  const props = {
                    tabIndex: (
                      selected
                        ? selected.student === student.id && selected.column === id
                        : !i && !j
                    )
                      ? 0
                      : -1,
                    onFocus: () => setActive({ student: student.id, column: id }),
                    title: description,
                    "aria-label": description,
                    className: cn(
                      "flex h-11 items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                      cell ? "hover:bg-primary/10 hover:text-primary" : "text-muted-foreground/70",
                      pending && "bg-primary/5 font-medium text-primary",
                    ),
                  };
                  return (
                    <td key={id} data-score className="p-0">
                      {cell ? (
                        <Link
                          {...props}
                          aria-haspopup="dialog"
                          data-submission-id={cell.id}
                          aria-expanded={cell.id === openId}
                          className={cn(
                            props.className,
                            cell.id === openId &&
                              "bg-primary/10 text-primary outline-2 -outline-offset-2 outline-primary",
                          )}
                          onNavigate={(event) => {
                            event.preventDefault();
                            onOpen(columns[j], cell.id);
                          }}
                          href={`/teacher/submission/grade?id=${encodeURIComponent(cell.id)}`}
                          prefetch={false}
                        >
                          {label}
                        </Link>
                      ) : (
                        <span {...props}>—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        id="sheet-navigation"
        className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t py-3 pr-16 pl-4 text-xs text-muted-foreground sm:pr-28"
      >
        <span>— No submission</span>
        <span className="hidden md:inline">
          Move with arrow keys. Press Enter to open a submission.
        </span>
        <span className="md:hidden">Swipe to see more assignments.</span>
      </div>
    </>
  );
}
