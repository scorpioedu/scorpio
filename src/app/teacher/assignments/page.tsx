"use client";

// Every assignment the teacher owns. Rename, change a due date, share or archive right on the row;
// select several to move their due dates together. Open one for its results, problems and settings.
import { HalftoneIllustration } from "@/components/halftone-illustration";
import { RouteLoading } from "@/components/route-loading";
import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { doc, updateDoc } from "firebase/firestore";
import { Globe, Lock, RotateCcw, Search, ShieldAlert, ShieldCheck } from "lucide-react";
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
import { addDays, dueState } from "@/lib/teacher-edit";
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

export default function AssignmentsPage() {
  return (
    <Suspense fallback={<RouteLoading layout="table" label="Loading assignments…" heading />}>
      <AssignmentsPageInner />
    </Suspense>
  );
}

function AssignmentsPageInner() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { classes, archivedClasses, classId } = useSelectedClass({ allowAll: true });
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
    () => new Map([...(classes ?? []), ...(archivedClasses ?? [])].map((c) => [c.id, c.name])),
    [classes, archivedClasses],
  );

  const visible = useMemo(() => {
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
    return list.sort((a, b) => {
      if (sort === "dueDateAsc") return time(a.dueDate, Infinity) - time(b.dueDate, Infinity);
      if (sort === "dueDateDesc") return time(b.dueDate, -Infinity) - time(a.dueDate, -Infinity);
      if (sort === "titleAsc") return a.title.localeCompare(b.title, undefined, { numeric: true });
      return b.title.localeCompare(a.title, undefined, { numeric: true });
    });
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

  return (
    <div className="space-y-6">
      <TeacherPageHeader
        title="Assignments"
        description="Rename, re-date, share or archive right here. Open one to see results or edit its problems."
      >
        <ClassPicker allowAll />
        <Button asChild>
          <Link href="/teacher/create">
            <ClickIcon icon={AnimatedCirclePlus} /> Create assignment
          </Link>
        </Button>
      </TeacherPageHeader>

      <Card className="min-w-0 gap-0 py-0">
        <CardHeader className="flex flex-wrap items-end justify-between gap-3 px-4 py-4 sm:px-5">
          <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-3">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="assignment-search"
                className="block text-xs font-medium text-muted-foreground"
              >
                Search
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="assignment-search"
                  type="search"
                  placeholder="Filter by title…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-8 text-sm"
                />
              </div>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="assignment-status"
                className="block text-xs font-medium text-muted-foreground"
              >
                Show
              </label>
              <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
                <SelectTrigger id="assignment-status" className="w-full cursor-pointer">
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
            </div>
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="assignment-sort"
                className="block text-xs font-medium text-muted-foreground"
              >
                Sort by
              </label>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger id="assignment-sort" className="w-full cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dueDateAsc">Due date (soonest)</SelectItem>
                  <SelectItem value="dueDateDesc">Due date (latest)</SelectItem>
                  <SelectItem value="titleAsc">Title (A–Z)</SelectItem>
                  <SelectItem value="titleDesc">Title (Z–A)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {rows && (
            <p className="text-sm text-muted-foreground">
              {visible.length} assignment{visible.length === 1 ? "" : "s"}
            </p>
          )}
        </CardHeader>

        <CardContent className="border-t p-0">
          {!rows && !assignments.failed ? (
            <RouteLoading layout="records" label="Loading assignments…" />
          ) : !rows || visible.length === 0 ? (
            <div role="status" className="px-5 py-10 text-center text-sm text-muted-foreground">
              {rows?.length === 0 && status !== "archived" && (
                <HalftoneIllustration kind="pencil" className="mx-auto mb-3 w-28" />
              )}
              {!rows
                ? "Could not load assignments. Reopen Assignments to try again."
                : status === "archived"
                  ? "Nothing archived. Archived assignments are hidden from students and can be restored."
                  : rows.length === 0
                    ? "No assignments yet. Assign a ready-made unit from Course, or write your own with Create assignment."
                    : "No assignments match. Try another class, search term, or “All but archived”."}
            </div>
          ) : (
            <Table aria-label="Assignments">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 pl-4 sm:pl-5">
                    <Checkbox
                      aria-label="Select all"
                      checked={allChecked || (someChecked ? "indeterminate" : false)}
                      onCheckedChange={(on) =>
                        setSelected(on === true ? new Set(visible.map((r) => r.id)) : new Set())
                      }
                    />
                  </TableHead>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Sharing</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row) => (
                  <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                    <TableCell className="pl-4 sm:pl-5">
                      <Checkbox
                        aria-label={`Select ${row.title}`}
                        checked={selected.has(row.id)}
                        onCheckedChange={(on) => toggle(row.id, on === true)}
                      />
                    </TableCell>
                    <TableCell className="max-w-96 whitespace-normal py-3">
                      <InlineTitle
                        value={row.title}
                        href={assignmentHref(row.id)}
                        label="Rename assignment"
                        className="font-medium"
                        onSave={(title) => rename(row, title)}
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          {row.courseId
                            ? (classNames.get(row.courseId) ?? "Archived class")
                            : "Not in a class"}
                        </span>
                        <span>
                          {row.questions?.length || 0} problems ·{" "}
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
                    <TableCell>
                      <DueDateChip due={row.dueDate} onChange={(d) => changeDue(row, d)} />
                    </TableCell>
                    <TableCell>
                      <Select
                        value={row.visibility}
                        onValueChange={(value: Visibility) => updateVisibility(row, value)}
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={`Sharing for ${row.title}`}
                          className="cursor-pointer text-xs"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="private">
                            <Lock /> Private
                          </SelectItem>
                          <SelectItem value="network">
                            <ShieldCheck /> Network
                          </SelectItem>
                          <SelectItem value="global">
                            <Globe /> Global
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="pr-3">
                      <AssignmentActionsMenu
                        id={row.id}
                        title={row.title}
                        archived={row.archived}
                        onChanged={(archived) => patchRow(row.id, { archived })}
                        onDeleted={() => {
                          invalidateTeacherAssignments(uid);
                          setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
                          setSelected((cur) => {
                            if (!cur.has(row.id)) return cur;
                            const next = new Set(cur);
                            next.delete(row.id);
                            return next;
                          });
                        }}
                      />
                    </TableCell>
                  </TableRow>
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
          className="sticky bottom-20 z-30 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 px-4 py-2.5 text-sm shadow-lg backdrop-blur sm:px-5"
        >
          <span className="font-medium">{selectedRows.length} selected</span>
          <span className="text-muted-foreground">Move due dates</span>
          <Select value={shiftBy} onValueChange={setShiftBy}>
            <SelectTrigger size="sm" aria-label="Move by" className="w-40">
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
