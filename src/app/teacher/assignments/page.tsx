"use client";

// Every assignment the teacher owns. Rename, change a due date, share or archive right on the row;
// select several to move their due dates together. Open one for its results, problems and settings.
import { HalftoneIllustration } from "@/components/halftone-illustration";
import { TeacherTableLoading } from "@/components/teacher/table-loading";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Fragment, Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { doc, updateDoc } from "firebase/firestore";
import {
  ChevronRight,
  Plus,
  SlidersHorizontal,
  Globe,
  Lock,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArchiveIcon as AnimatedArchive } from "@animateicons/react/lucide/archive-icon";
import { CirclePlusIcon as AnimatedCirclePlus } from "@animateicons/react/lucide/circle-plus-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { toast } from "@/lib/toast";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/auth-context";
import { ALL_CLASSES, useSelectedClass } from "@/contexts/selected-class-context";
import { getAssignmentPoints } from "@/lib/assignment-points";
import { parseDueDate } from "@/lib/due-date";
import {
  sameDay,
  shortDue,
  addDays,
  compareDueSoonest,
  dueGroup,
  dueState,
} from "@/lib/teacher-edit";
import { assignmentHref, dueParam, updateAssignment } from "@/lib/assignment-actions";
import { undoToast } from "@/lib/undo-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { ClassPicker } from "@/components/teacher/class-picker";
import { InlineTitle } from "@/components/teacher/inline-title";
import { DueDateChip } from "@/components/teacher/due-date-chip";
import { AssignmentActionsMenu } from "@/components/teacher/assignment-actions-menu";
import { isLibrarySet, isPutAway } from "@/lib/assignment-listing";
import {
  invalidateTeacherAssignments,
  loadTeacherAssignments,
  teacherAssignmentsKey,
} from "@/lib/teacher-portal-cache";
import { usePortalResource } from "@/hooks/use-portal-resource";

type Visibility = "private" | "network" | "global";

interface Row {
  id: string;
  title: string;
  dueDate: Date | null;
  questions?: { points?: number }[];
  createdAt: Date | null;
  courseId: string | null;
  visibility: Visibility;
  lockdownMode?: boolean;
  archived: boolean;
  curriculumSetKey?: string;
}

const STATUS = [
  { value: "open", label: "Open (not yet due)" },
  { value: "pastDue", label: "Past due" },
  { value: "noDate", label: "No due date" },
  { value: "all", label: "All but archived" },
  { value: "archived", label: "Archived" },
] as const;
type Status = (typeof STATUS)[number]["value"];

const VALID_STATUS = new Set<string>(STATUS.map((s) => s.value));
const VALID_SORT = new Set(["dueDateAsc", "dueDateDesc", "titleAsc", "titleDesc"]);

const time = (d: Date | null, missing: number) => (d ? d.getTime() : missing);

const DUE_GROUP_LABELS = ["Upcoming", "Past due", "No due date"];

export default function AssignmentsPage() {
  return (
    <Suspense fallback={<TeacherTableLoading />}>
      <AssignmentsPageInner />
    </Suspense>
  );
}

function AssignmentsPageInner() {
  const mobile = useIsMobile();
  const [selectMode, setSelectMode] = useState(false);
  const selecting = !mobile || selectMode;
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { classes, classesError, refreshClasses, archivedClasses, classId } = useSelectedClass({
    allowAll: true,
  });
  const classFailed = !classes && classesError;
  // Archiving a class puts its assignments away too: they leave "All but archived" and show under
  // "Archived", marked "Class archived".
  const archivedClassIds = useMemo(
    () => new Set((archivedClasses ?? []).map((c) => c.id)),
    [archivedClasses],
  );
  const paramStatus = searchParams?.get("status");
  const paramSort = searchParams?.get("sort");
  const [status, setStatusState] = useState<Status>(
    paramStatus && VALID_STATUS.has(paramStatus) ? (paramStatus as Status) : "all",
  );
  const [sort, setSortState] = useState(
    paramSort && VALID_SORT.has(paramSort) ? paramSort : "dueDateAsc",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const selectionScope = `${classId}:${status}`;
  const [selectionState, setSelectionState] = useState<{ scope: string; ids: Set<string> }>({
    scope: selectionScope,
    ids: new Set(),
  });
  const selected = useMemo(
    () => (selectionState.scope === selectionScope ? selectionState.ids : new Set<string>()),
    [selectionState, selectionScope],
  );
  const setSelected = useCallback(
    (next: Set<string> | ((cur: Set<string>) => Set<string>)) => {
      setSelectionState((prev) => {
        const cur = prev.scope === selectionScope ? prev.ids : new Set<string>();
        const ids = typeof next === "function" ? next(cur) : next;
        return { scope: selectionScope, ids };
      });
    },
    [selectionScope],
  );
  const [shiftBy, setShiftBy] = useState("1");

  const updateUrl = useCallback(
    (nextStatus: Status, nextSort: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (nextStatus === "all") params.delete("status");
      else params.set("status", nextStatus);
      if (nextSort === "dueDateAsc") params.delete("sort");
      else params.set("sort", nextSort);
      const qs = params.toString();
      router.replace(qs ? `/teacher/assignments?${qs}` : "/teacher/assignments", { scroll: false });
    },
    [router, searchParams],
  );

  const setStatus = (next: Status) => {
    setStatusState(next);
    updateUrl(next, sort);
  };

  const setSort = (next: string) => {
    setSortState(next);
    updateUrl(status, next);
  };

  const uid = user?.uid;
  const load = useCallback(async () => (uid ? loadTeacherAssignments(uid) : undefined), [uid]);
  const assignments = usePortalResource(uid ? teacherAssignmentsKey(uid) : null, load);
  const baseRows = useMemo<Row[] | null>(
    () =>
      assignments.data
        ?.filter((assignment) => !isLibrarySet(assignment))
        .map((assignment) => ({
          id: assignment.id,
          title: String(assignment.title || "Untitled assignment"),
          dueDate: parseDueDate(assignment.dueDate),
          questions: assignment.questions,
          createdAt: parseDueDate(assignment.createdAt),
          courseId: typeof assignment.courseId === "string" ? assignment.courseId : null,
          visibility: (assignment.visibility as Visibility) || "private",
          lockdownMode: assignment.lockdownMode,
          archived: assignment.archivedAt != null,
          curriculumSetKey: assignment.curriculumSetKey,
        })) ?? null,
    [assignments.data],
  );

  const [edited, setEdited] = useState<{ base: Row[]; rows: Row[] }>();
  const rows = edited?.base === baseRows ? edited.rows : baseRows;
  const setRows = (update: (rows: Row[]) => Row[]) => {
    if (!baseRows) return;
    setEdited((previous) => ({
      base: baseRows,
      rows: update(previous?.base === baseRows ? previous.rows : baseRows),
    }));
  };

  const patchRow = (id: string, patch: Partial<Row>) =>
    setRows((cur) => (cur ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)));

  // Archived classes keep their names here, so their assignments still say which class they were in.
  const classNames = useMemo(
    () =>
      new Map(
        [...(classes ?? []), ...(archivedClasses ?? [])].map((c) => [
          c.id,
          [c.name, c.period].filter(Boolean).join(" · "),
        ]),
      ),
    [classes, archivedClasses],
  );

  const { visible, now } = useMemo(() => {
    const now = new Date();
    const needle = searchQuery.trim().toLowerCase();
    const list = (rows ?? []).filter((r) => {
      if (classId !== ALL_CLASSES && r.courseId !== classId) return false;
      if (needle && !r.title.toLowerCase().includes(needle)) return false;
      const putAway = isPutAway(
        r.archived ? { archivedAt: true } : { courseId: r.courseId },
        archivedClassIds,
      );
      if (status === "archived") return putAway;
      if (putAway) return false;
      const state = dueState(r.dueDate, now);
      if (status === "open") return state === "soon" || state === "later";
      if (status === "pastDue") return state === "past";
      if (status === "noDate") return state === "none";
      return true;
    });
    list.sort((a, b) => {
      if (sort === "dueDateAsc") {
        return (
          compareDueSoonest(a.dueDate, b.dueDate, now) ||
          a.title.localeCompare(b.title, undefined, { numeric: true })
        );
      }
      if (sort === "dueDateDesc") return time(b.dueDate, -Infinity) - time(a.dueDate, -Infinity);
      if (sort === "titleAsc") return a.title.localeCompare(b.title, undefined, { numeric: true });
      return b.title.localeCompare(a.title, undefined, { numeric: true });
    });
    return { visible: list, now };
  }, [rows, classId, status, sort, archivedClassIds, searchQuery]);

  const selectedRows = visible.filter((r) => selected.has(r.id));
  const toggle = (id: string, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  async function rename(row: Row, title: string) {
    try {
      await updateAssignment(row.id, { title });
      patchRow(row.id, { title });
      undoToast("Renamed", async () => {
        await updateAssignment(row.id, { title: row.title });
        patchRow(row.id, { title: row.title });
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not rename");
      throw error;
    }
  }

  async function changeDue(row: Row, dueDate: Date | null) {
    try {
      await updateAssignment(row.id, { dueDate: dueParam(dueDate) });
      patchRow(row.id, { dueDate });
      undoToast(dueDate ? "Due date changed" : "Due date removed", async () => {
        await updateAssignment(row.id, { dueDate: dueParam(row.dueDate) });
        patchRow(row.id, { dueDate: row.dueDate });
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the due date");
      throw error;
    }
  }

  async function updateVisibility(row: Row, visibility: Visibility) {
    try {
      await updateDoc(doc(db, "assignments", row.id), { visibility });
      invalidateTeacherAssignments(uid);
      patchRow(row.id, { visibility });
      undoToast(`Sharing set to ${visibility}`, async () => {
        await updateDoc(doc(db, "assignments", row.id), { visibility: row.visibility });
        invalidateTeacherAssignments(uid);
        patchRow(row.id, { visibility: row.visibility });
      });
    } catch {
      toast.error("Could not change sharing. Please try again.");
    }
  }

  /** Move every selected due date by the same number of days (rows without a date are skipped). */
  async function shiftSelected() {
    const days = Number(shiftBy);
    const targets = selectedRows.filter((r) => r.dueDate);
    if (!targets.length) return toast.error("None of the selected assignments has a due date.");
    const moves = targets.map((r) => ({ row: r, next: addDays(r.dueDate!, days) }));
    const apply = async (list: { id: string; date: Date | null }[]) => {
      const results = await Promise.allSettled(
        list.map((m) => updateAssignment(m.id, { dueDate: dueParam(m.date) })),
      );
      list.forEach(
        (m, i) => results[i].status === "fulfilled" && patchRow(m.id, { dueDate: m.date }),
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed)
        throw new Error(`${failed} due date${failed === 1 ? "" : "s"} could not be changed`);
    };
    try {
      await apply(moves.map((m) => ({ id: m.row.id, date: m.next })));
      undoToast(
        `Moved ${moves.length} due date${moves.length === 1 ? "" : "s"} ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ${days > 0 ? "later" : "earlier"}`,
        () => apply(moves.map((m) => ({ id: m.row.id, date: m.row.dueDate }))),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not move the due dates");
    }
  }

  async function setSelectedArchived(archived: boolean) {
    const targets = selectedRows;
    const apply = async (list: Row[], nextArchived: boolean) => {
      const results = await Promise.allSettled(
        list.map((r) => updateAssignment(r.id, { archived: nextArchived })),
      );
      const succeeded: Row[] = [];
      list.forEach((r, i) => {
        if (results[i].status === "fulfilled") {
          patchRow(r.id, { archived: nextArchived });
          succeeded.push(r);
        }
      });
      return { succeeded, failed: list.length - succeeded.length };
    };
    const { succeeded, failed } = await apply(targets, archived);
    if (succeeded.length > 0) {
      setSelected((cur) => {
        const next = new Set(cur);
        succeeded.forEach((r) => next.delete(r.id));
        return next;
      });
    }
    if (failed > 0) {
      toast.error(
        `Could not ${archived ? "archive" : "restore"} ${failed} assignment${failed === 1 ? "" : "s"}. Please try again.`,
      );
    } else if (succeeded.length > 0) {
      undoToast(
        `${archived ? "Archived" : "Restored"} ${succeeded.length} assignment${succeeded.length === 1 ? "" : "s"}`,
        async () => {
          await apply(succeeded, !archived);
        },
      );
    }
  }

  const allChecked = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const someChecked = visible.some((r) => selected.has(r.id));
  const showDueGroups = sort === "dueDateAsc" && (status === "all" || status === "archived");

  const filters = (
    <>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium md:sr-only">Show</span>
        <Select value={status} onValueChange={(value) => setStatus(value as Status)}>
          <SelectTrigger
            aria-label="Show assignments"
            className="w-full cursor-pointer rounded-full px-4 data-[size=default]:h-11 md:w-fit md:data-[size=default]:h-10"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium md:sr-only">Sort by</span>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger
            aria-label="Sort by"
            className="w-full cursor-pointer rounded-full px-4 data-[size=default]:h-11 md:w-fit md:data-[size=default]:h-10"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="dueDateAsc">Due date (soonest)</SelectItem>
            <SelectItem value="dueDateDesc">Due date (latest)</SelectItem>
            <SelectItem value="titleAsc">Title (A–Z)</SelectItem>
            <SelectItem value="titleDesc">Title (Z–A)</SelectItem>
          </SelectContent>
        </Select>
      </label>
    </>
  );

  const rowControls = (row: Row) => {
    const date = row.dueDate;
    const day = !date
      ? "No due date"
      : sameDay(date, now)
        ? "Today"
        : sameDay(date, addDays(now, 1))
          ? "Tomorrow"
          : shortDue(date, now);
    const clock = date?.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const state = dueState(date, now);
    const due = (
      <DueDateChip
        due={date}
        onChange={(d) => changeDue(row, d)}
        className={
          mobile
            ? "min-h-[52px] w-full gap-3 rounded-lg border-0 px-0 text-base font-normal text-foreground [&_svg]:size-5 [&_svg]:text-muted-foreground"
            : "min-h-9 flex-wrap text-sm font-normal"
        }
        triggerLabel={
          mobile ? (
            <>
              Due{" "}
              <span className="ml-auto text-right text-sm text-muted-foreground">
                {day}
                {clock && ", " + clock}
              </span>
              <ChevronRight />
            </>
          ) : (
            <>
              {day} <span className="text-[13px]">{clock}</span>
              {state === "past" && <span className="text-xs">· past due</span>}
            </>
          )
        }
      />
    );
    const SharingIcon =
      row.visibility === "global" ? Globe : row.visibility === "network" ? ShieldCheck : Lock;
    const share = (
      <Select
        value={row.visibility}
        onValueChange={(value: Visibility) => updateVisibility(row, value)}
      >
        <SelectTrigger
          size="sm"
          aria-label={`Sharing for ${row.title}`}
          className={cn(
            "cursor-pointer rounded-full",
            mobile &&
              "w-full rounded-lg border-0 px-0 text-base shadow-none data-[size=sm]:h-[52px] dark:bg-transparent",
          )}
        >
          {mobile ? (
            <>
              <span className="flex items-center gap-3">
                <SharingIcon className="size-5" /> Sharing
              </span>
              <span className="ml-auto text-sm text-muted-foreground capitalize">
                {row.visibility}
              </span>
            </>
          ) : (
            <SelectValue />
          )}
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="private">
            <Lock />
            Private
          </SelectItem>
          <SelectItem value="network">
            <ShieldCheck />
            Network
          </SelectItem>
          <SelectItem value="global">
            <Globe />
            Global
          </SelectItem>
        </SelectContent>
      </Select>
    );
    const className = row.courseId
      ? (classNames.get(row.courseId) ?? "Archived class")
      : "Not in a class";
    const count = row.questions?.length ?? 0;
    const problems = count + (count === 1 ? " problem" : " problems");
    return (
      <>
        <TableCell className={cn("whitespace-normal", mobile && "px-0 text-right")}>
          {mobile ? (
            <div
              className={cn(
                "text-sm tabular-nums",
                state === "soon" && "text-primary dark:text-accent-foreground",
                state === "past" && "text-muted-foreground",
              )}
            >
              {day}
              {clock && (
                <span
                  className={cn("mt-1 block text-xs", state !== "soon" && "text-muted-foreground")}
                >
                  {clock}
                </span>
              )}
              {state === "past" && <span className="text-xs">Past due</span>}
            </div>
          ) : (
            due
          )}
        </TableCell>
        {!mobile && <TableCell>{share}</TableCell>}
        <TableCell className="p-0 text-right md:pr-3">
          <AssignmentActionsMenu
            id={row.id}
            title={row.title}
            archived={row.archived}
            mobile={
              mobile
                ? {
                    description: className + " · " + problems,
                    controls: (
                      <>
                        {due}
                        {share}
                      </>
                    ),
                    rename: (name) => rename(row, name),
                  }
                : undefined
            }
            onChanged={(archived) => patchRow(row.id, { archived })}
            onDeleted={() => {
              invalidateTeacherAssignments(uid);
              setRows((cur) => cur.filter((r) => r.id !== row.id));
              toggle(row.id, false);
            }}
          />
        </TableCell>
      </>
    );
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {mobile ? (
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="sr-only">Assignments</h1>
          <ClassPicker allowAll className="h-11 flex-1 data-[size=default]:h-11" />
          <Button className="ml-auto h-11 gap-1" asChild>
            <Link href="/teacher/create" aria-label="Create assignment">
              <Plus />
              Create
            </Link>
          </Button>
        </div>
      ) : (
        <TeacherPageHeader title="Assignments">
          <ClassPicker allowAll className="w-40 lg:w-56" />
          <Button asChild>
            <Link href="/teacher/create" aria-label="Create assignment">
              <ClickIcon icon={AnimatedCirclePlus} />
              <span>
                Create<span className="max-lg:hidden"> assignment</span>
              </span>
            </Link>
          </Button>
        </TeacherPageHeader>
      )}
      <Card className="min-w-0 gap-0 py-0 shadow-none max-md:rounded-none max-md:border-0 max-md:bg-transparent">
        <CardHeader className="flex items-center gap-1 px-0 pb-4 md:flex-wrap md:gap-3 md:px-5 md:py-4">
          <label className="relative min-w-0 flex-1 md:min-w-44 md:max-w-64">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Find an assignment"
              placeholder="Find an assignment"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 rounded-full bg-muted/40 pr-1 pl-9 text-base placeholder:text-sm md:h-10"
            />
          </label>
          {mobile ? (
            <>
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="relative size-11"
                    aria-label="Filter and sort assignments"
                  >
                    <SlidersHorizontal />
                    {(status !== "all" || sort !== "dueDateAsc") && (
                      <span className="absolute top-2 right-2 size-1.5 rounded-full bg-primary" />
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="bottom"
                  className="max-h-[90dvh] gap-5 overflow-y-auto rounded-t-3xl px-5 pt-7 pb-[max(1rem,env(safe-area-inset-bottom))]"
                >
                  <SheetTitle className="text-xl">Filter and sort</SheetTitle>
                  <SheetDescription className="sr-only">
                    Filter assignments by status and sort by date or title.
                  </SheetDescription>
                  {filters}
                  <SheetClose asChild>
                    <Button className="h-11">
                      Show {visible.length} assignment{visible.length === 1 ? "" : "s"}
                    </Button>
                  </SheetClose>
                </SheetContent>
              </Sheet>
              <Button
                variant="ghost"
                className="h-11 min-w-11 px-1"
                aria-pressed={selecting}
                onClick={() => {
                  setSelectMode(!selecting);
                  setSelected(new Set());
                }}
              >
                {selecting ? "Done" : "Select"}
              </Button>
            </>
          ) : (
            <>
              {filters}
              {rows && (
                <span className="ml-auto text-sm tabular-nums text-muted-foreground">
                  {visible.length} assignment{visible.length === 1 ? "" : "s"}
                </span>
              )}
            </>
          )}
        </CardHeader>
        <CardContent className="border-t p-0">
          {classFailed || (!rows && assignments.failed) ? (
            <div
              role="alert"
              className="space-y-3 px-5 py-10 text-center text-sm text-muted-foreground"
            >
              <p>{classFailed ? "Could not load classes." : "Could not load assignments."}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (classFailed) void refreshClasses().catch(() => {});
                  else invalidateTeacherAssignments(uid);
                }}
              >
                Retry
              </Button>
            </div>
          ) : !classes || !rows ? (
            <TeacherTableLoading rowsOnly />
          ) : visible.length === 0 ? (
            <div role="status" className="px-5 py-10 text-center text-sm text-muted-foreground">
              {rows?.length === 0 && status !== "archived" && (
                <HalftoneIllustration kind="pencil" className="mx-auto mb-3 w-28" />
              )}
              {status === "archived"
                ? "Nothing archived. Archived assignments are hidden from students and can be restored."
                : rows.length === 0
                  ? "No assignments yet. Assign a ready-made unit from Course, or write your own with Create assignment."
                  : "No assignments match. Try another class, search term, or “All but archived”."}
            </div>
          ) : (
            <Table aria-label="Assignments" className="table-fixed">
              {mobile && (
                <colgroup>
                  {selecting && <col className="w-9" />}
                  <col />
                  <col className="w-20" />
                  <col className="w-11" />
                </colgroup>
              )}
              <TableHeader className={cn("bg-muted/40", mobile && !selecting && "sr-only")}>
                <TableRow>
                  {selecting && (
                    <TableHead className="w-10 pl-2 md:pl-5">
                      <Checkbox
                        aria-label="Select all"
                        className="relative max-md:after:absolute max-md:after:-inset-3"
                        checked={allChecked || (someChecked ? "indeterminate" : false)}
                        onCheckedChange={(on) =>
                          setSelected(on === true ? new Set(visible.map((r) => r.id)) : new Set())
                        }
                      />
                    </TableHead>
                  )}
                  <TableHead>Assignment</TableHead>
                  <TableHead className="w-20 md:w-[26%]">Due</TableHead>
                  {!mobile && <TableHead className="w-[8.5rem] lg:w-[17%]">Sharing</TableHead>}
                  <TableHead className="w-11 md:w-14">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row, index) => (
                  <Fragment key={row.id}>
                    {showDueGroups &&
                      (index === 0 ||
                        dueGroup(row.dueDate, now) !==
                          dueGroup(visible[index - 1].dueDate, now)) && (
                        <TableRow className="bg-muted/60 hover:bg-muted/60">
                          <TableCell
                            colSpan={mobile ? (selecting ? 4 : 3) : 5}
                            className="px-1 py-2.5 text-sm font-semibold text-foreground md:px-5"
                          >
                            {DUE_GROUP_LABELS[dueGroup(row.dueDate, now)]}
                          </TableCell>
                        </TableRow>
                      )}
                    <TableRow
                      key={row.id}
                      data-state={selected.has(row.id) ? "selected" : undefined}
                    >
                      {selecting && (
                        <TableCell className="pl-2 md:pl-5">
                          <Checkbox
                            aria-label={`Select ${row.title}`}
                            className="relative max-md:after:absolute max-md:after:-inset-3"
                            checked={selected.has(row.id)}
                            onCheckedChange={(on) => toggle(row.id, on === true)}
                          />
                        </TableCell>
                      )}
                      <TableCell className="h-[88px] whitespace-normal py-3 pl-0 md:h-20 md:pl-2">
                        {mobile ? (
                          <Link
                            className="block py-1 text-base leading-tight font-medium [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-ring"
                            href={assignmentHref(row.id)}
                          >
                            {row.title}
                          </Link>
                        ) : (
                          <InlineTitle
                            value={row.title}
                            href={assignmentHref(row.id)}
                            label="Rename assignment"
                            className="w-full text-base font-medium [&_button]:opacity-0 hover:[&_button]:opacity-100 [&_button:focus-visible]:opacity-100"
                            onSave={(title) => rename(row, title)}
                          />
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          {classId === ALL_CLASSES && (
                            <span className="[overflow-wrap:anywhere]">
                              {row.courseId
                                ? (classNames.get(row.courseId) ?? "Archived class")
                                : "Not in a class"}
                            </span>
                          )}
                          <span>
                            {row.questions?.length || 0}{" "}
                            {row.questions?.length === 1 ? "problem" : "problems"} ·{" "}
                            {getAssignmentPoints(row.questions)} pts
                          </span>
                          {row.lockdownMode && (
                            <span className="inline-flex items-center gap-1">
                              <ShieldAlert aria-hidden="true" className="size-3" /> Lockdown
                            </span>
                          )}
                          {row.archived ? (
                            <span>Archived</span>
                          ) : row.courseId && archivedClassIds.has(row.courseId) ? (
                            <span>Class archived</span>
                          ) : null}
                        </div>
                      </TableCell>
                      {rowControls(row)}
                    </TableRow>
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Below the table and pinned, so selecting a row never moves the rows. */}
      {selectedRows.length > 0 && (
        <div
          role="region"
          aria-label="Selected assignments"
          className="sticky bottom-20 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/95 px-3 py-2.5 text-sm shadow-lg backdrop-blur sm:px-5 max-md:[&_button]:min-h-11"
        >
          <span className="font-medium">{selectedRows.length} selected</span>
          <span className="text-muted-foreground">Move due dates</span>
          <Select value={shiftBy} onValueChange={setShiftBy}>
            <SelectTrigger size="sm" aria-label="Move by" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[-7, -3, -2, -1, 1, 2, 3, 7].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {Math.abs(n)} day{Math.abs(n) === 1 ? "" : "s"} {n > 0 ? "later" : "earlier"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={shiftSelected}>
            Move
          </Button>
          {status === "archived" ? (
            <Button size="sm" variant="ghost" onClick={() => setSelectedArchived(false)}>
              <RotateCcw className="size-3.5" /> Restore
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setSelectedArchived(true)}>
              <ClickIcon icon={AnimatedArchive} /> Archive
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => setSelected(new Set())}
          >
            <ClickIcon icon={AnimatedX} /> Clear
          </Button>
        </div>
      )}
    </div>
  );
}
