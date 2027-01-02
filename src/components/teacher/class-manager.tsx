"use client";

import { ClassModeChoice } from "@/components/teacher/class-mode-choice";
import { lastClassOnPaper, rememberClassOnPaper } from "@/lib/class-mode";
import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { pressed } from "@/lib/confetti";
import { celebrateFirst } from "@/lib/first-time";
import { Link2, Settings2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { CirclePlusIcon as AnimatedCirclePlus } from "@animateicons/react/lucide/circle-plus-icon";
import { RotateCcwIcon as AnimatedRotateCcw } from "@animateicons/react/lucide/rotate-ccw-icon";
import { toast } from "@/lib/toast";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { classInvitePath } from "@/lib/onboarding-links";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { CopyButton } from "@/components/ui/copy-button";
import { copyText } from "@/hooks/use-copy";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AssignmentDefaultsFields } from "@/components/teacher/assignment-defaults-fields";
import { BASE_ASSIGNMENT_DEFAULTS, type AssignmentDefaults } from "@/lib/assignment-defaults";
import { ClassSettingsDialog } from "@/components/teacher/class-settings-dialog";
import { CourseSelect } from "@/components/teacher/course-select";

export interface TeacherClass {
  id: string;
  name: string;
  code: string;
  teacherId: string;
  period?: string;
  description?: string;
  archivedAt?: string | null;
  /** The one course (roadmap) the class follows, if any. */
  curriculumId?: string | null;
  /** Raw stored class-wide assignment settings; read with parseAssignmentDefaults. */
  assignmentDefaults?: unknown;
  /** Whether students in the class may use Raise. Missing means off. */
  studentAi?: boolean;
  gradeDraftProvider?: string | null;
  /** A paper class: worksheets only. Missing means online. */
  onPaper?: boolean;
}

/** Copies a class's join link or code. The button that asked shows success; a failure toasts. */
export async function copyClassInvite(course: Pick<TeacherClass, "code">, link: boolean) {
  const copied = await copyText(
    link ? new URL(classInvitePath(course.code), window.location.origin).href : course.code,
  );
  if (!copied) {
    toast.error(
      link
        ? "Could not copy the link. You can still share the class code."
        : "Could not copy the class code.",
    );
  }
  return copied;
}

function newClassCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

/**
 * Creating, listing, archiving and editing a teacher's classes. Home and the Classes page both use it,
 * so a class made or changed on one shows the same way on the other.
 *
 * The caller owns the class list (it loads it with its other data) and renders the pieces:
 * `createButton` (the New class button), `rows` (one <li> per class, plus the
 * archived toggle) and `dialogs` (creation and class settings).
 */
export function useClassManager({
  classes,
  setClasses,
  canCreate,
}: {
  classes: TeacherClass[];
  setClasses: Dispatch<SetStateAction<TeacherClass[]>>;
  canCreate: boolean;
}): { createButton: ReactNode; rows: ReactNode[]; dialogs: ReactNode; openCreate: () => void } {
  const { user } = useAuth();
  const { refreshClasses } = useSelectedClass({ mirror: false });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [curriculum, setCurriculum] = useState<string | null>(null);
  const [onPaper, setOnPaper] = useState(false);
  const [newDefaults, setNewDefaults] = useState<AssignmentDefaults | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  function changeDialog(open: boolean) {
    if (open && !code) setCode(newClassCode());
    // A new class starts the way the teacher's last one did.
    if (open) setOnPaper(lastClassOnPaper());
    if (!open) setError("");
    setDialogOpen(open);
  }

  async function create() {
    if (!user || !name.trim() || (!onPaper && !code.trim())) return;
    if (onPaper && !curriculum) return setError("Pick the course this class prints from.");
    setError("");
    setCreating(true);
    const from = pressed();
    // A paper class never shows its code, so an emptied field gets a fresh one.
    const trimmedCode = code.trim() || newClassCode();
    try {
      const response = await authenticatedFetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code: trimmedCode,
          ...(curriculum ? { curriculumId: curriculum } : {}),
          ...(newDefaults && !onPaper ? { assignmentDefaults: newDefaults } : {}),
          ...(onPaper ? { onPaper: true } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create the class.");

      const created: TeacherClass = {
        id: result.id,
        name: name.trim().slice(0, 120),
        code: trimmedCode,
        teacherId: user.uid,
        curriculumId: curriculum,
        ...(newDefaults && !onPaper ? { assignmentDefaults: newDefaults } : {}),
        ...(onPaper ? { onPaper: true } : {}),
      };
      rememberClassOnPaper(onPaper);
      setClasses((current) => [created, ...current]);
      setName("");
      setCode("");
      setCurriculum(null);
      setNewDefaults(null);
      toast.success("Class created.");
      celebrateFirst("courses", user.uid, `first-class:${user.uid}`, { from });
      refreshClasses().catch(() => undefined);
      setDialogOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the class. Try again.");
    } finally {
      setCreating(false);
    }
  }

  const createButton = (
    <Button
      size="sm"
      className="h-8 text-xs max-md:h-10"
      disabled={!canCreate}
      onClick={() => changeDialog(true)}
      aria-haspopup="dialog"
    >
      <ClickIcon icon={AnimatedCirclePlus} className="size-3.5" />
      New class
    </Button>
  );

  // The setup checklist can open this dialog while the Classes tab is unmounted.
  const createDialog = (
    <Dialog open={dialogOpen} onOpenChange={changeDialog}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 text-left sm:pl-6">
          <DialogTitle>New class</DialogTitle>
          <DialogDescription>
            {onPaper
              ? "A paper class is worksheets only. Students do not join it."
              : "Students join with the class code or the invite link."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
          <div className="space-y-2">
            <Label>How students do the work</Label>
            <ClassModeChoice id="new-class-mode" onPaper={onPaper} onChange={setOnPaper} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-class-name">Class name</Label>
            <Input
              id="new-class-name"
              placeholder="e.g. AP Physics 1 - Period 3"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={onPaper ? "hidden" : "space-y-2"}>
            <Label htmlFor="new-class-code">Class code</Label>
            <Input
              id="new-class-code"
              placeholder="e.g. PHYS101"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError("");
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCode(newClassCode());
                setError("");
              }}
              className="cursor-pointer"
            >
              <ClickIcon icon={AnimatedRotateCcw} className="h-4 w-4" />
              Generate code
            </Button>
            <p className="text-xs text-muted-foreground">
              Use 6–64 letters, numbers, dashes, or underscores.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-class-course">Course</Label>
            <CourseSelect id="new-class-course" value={curriculum} onChange={setCurriculum} />
            <p className="text-xs text-muted-foreground">
              {onPaper
                ? "The course whose sets you print. You can change it later in the class settings."
                : "Optional. A class follows one course; you can change it later in the class settings."}
            </p>
          </div>
          <div className={onPaper ? "hidden" : "space-y-2"}>
            {newDefaults ? (
              <>
                <Label>Assignment settings</Label>
                <AssignmentDefaultsFields
                  idPrefix="new-class"
                  value={newDefaults}
                  onChange={setNewDefaults}
                  // A new class starts with Raise off; hints can be allowed once it is turned on.
                  raiseOn={false}
                />
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  onClick={() => setNewDefaults(null)}
                >
                  Use the usual settings instead
                </button>
              </>
            ) : (
              <button
                type="button"
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => setNewDefaults(BASE_ASSIGNMENT_DEFAULTS)}
              >
                Set assignment settings for this class (optional)
              </button>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="max-h-20 overflow-y-auto px-5 pb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="shrink-0 border-t px-5 py-3 sm:px-6">
          <StatefulButton
            onClick={create}
            disabled={creating || !name.trim() || (!onPaper && !code.trim())}
            className="cursor-pointer"
            state={busyState(creating)}
            loadingText="Creating…"
          >
            Create class
          </StatefulButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const archivedCount = classes.filter((c) => c.archivedAt).length;
  const rows: ReactNode[] = [
    ...classes
      .filter((c) => !!c.archivedAt === showArchived)
      .map((c) => (
        <li
          key={c.id}
          className="flex items-center justify-between gap-2 rounded-xl px-1 py-3 transition-colors hover:bg-muted/30 sm:px-3"
        >
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-foreground">
              {c.name}
              {c.period ? (
                <span className="font-normal text-muted-foreground"> · Period {c.period}</span>
              ) : null}
            </p>
            {c.onPaper && (
              <p className="mt-0.5 text-xs text-muted-foreground">On paper · worksheets only</p>
            )}
            <div
              className={
                c.onPaper
                  ? "hidden"
                  : "mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground"
              }
            >
              <span className="min-w-0 select-all break-all font-mono font-medium text-foreground/80">
                {c.code}
              </span>
              <CopyButton
                onCopy={() => copyClassInvite(c, false)}
                label={`Copy class code for ${c.name}`}
                copiedLabel="Code copied"
                iconOnly
                iconClassName="size-3"
                variant="ghost"
                size="icon-sm"
                className="size-8 max-md:size-10 text-muted-foreground hover:text-foreground"
              />
              <CopyButton
                onCopy={() => copyClassInvite(c, true)}
                label={`Copy student invite link for ${c.name}`}
                copiedLabel="Link copied"
                iconOnly
                icon={<Link2 />}
                iconClassName="size-3"
                variant="ghost"
                size="icon-sm"
                className="size-8 max-md:size-10 text-muted-foreground hover:text-foreground"
              />
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 max-md:size-11 max-md:p-0 text-xs text-muted-foreground hover:text-foreground"
            aria-label={`Settings for ${c.name}`}
            onClick={() => setSettingsFor(c.id)}
          >
            <Settings2 className="size-4" /> <span className="max-md:sr-only">Settings</span>
          </Button>
        </li>
      )),
    ...(archivedCount > 0 || showArchived
      ? [
          <li key="archived-toggle" className="px-5 py-2.5">
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={() => setShowArchived(!showArchived)}
            >
              {showArchived ? "Back to active classes" : `Archived classes (${archivedCount})`}
            </button>
          </li>,
        ]
      : []),
  ];

  const editing = classes.find((c) => c.id === settingsFor);
  const settingsDialog = editing ? (
    <ClassSettingsDialog
      key={editing.id}
      value={{ ...editing, archived: !!editing.archivedAt }}
      open
      onOpenChange={(open) => !open && setSettingsFor(null)}
      onChanged={({ archived, ...patch }) => {
        setClasses((cur) =>
          cur.map((c) =>
            c.id === editing.id
              ? {
                  ...c,
                  ...patch,
                  ...(archived === undefined
                    ? {}
                    : { archivedAt: archived ? new Date().toISOString() : null }),
                }
              : c,
          ),
        );
        refreshClasses().catch(() => undefined);
      }}
      onDeleted={() => {
        setClasses((cur) => cur.filter((c) => c.id !== editing.id));
        refreshClasses().catch(() => undefined);
      }}
    />
  ) : null;

  const dialogs = (
    <>
      {createDialog}
      {settingsDialog}
    </>
  );
  return { createButton, rows, dialogs, openCreate: () => changeDialog(true) };
}
