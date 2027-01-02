"use client";

// Everything about one class in one place, one section per kind of setting: details, course, Raise
// for students, the settings new assignments start with, the join code, and archive or delete.
// Name, period, description, and the assignment settings save together (Save, in the footer);
// everything else saves at once.
import { useState, type ReactNode } from "react";
import { ArchiveRestore, Loader2, Lock } from "lucide-react";
import { ClassModeChoice } from "@/components/teacher/class-mode-choice";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArchiveIcon as AnimatedArchive } from "@animateicons/react/lucide/archive-icon";
import { RotateCcwIcon as AnimatedRotateCcw } from "@animateicons/react/lucide/rotate-ccw-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { toast } from "@/lib/toast";
import { activeProviderInfo } from "@/lib/ai/provider-info";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { apiError, undoToast } from "@/lib/undo-toast";
import { getCurriculum } from "@/data/curricula";
import { AssignmentDefaultsFields } from "@/components/teacher/assignment-defaults-fields";
import { resolveAssignmentDefaults, type AssignmentDefaults } from "@/lib/assignment-defaults";
import { CourseSelect } from "@/components/teacher/course-select";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ClassSettingsValue {
  id: string;
  name: string;
  period?: string;
  description?: string;
  code: string;
  archived?: boolean;
  /** The one course the class follows, or null. */
  curriculumId?: string | null;
  /** Raw stored class-wide assignment settings. */
  assignmentDefaults?: unknown;
  /** Whether students in the class may use Raise. Missing means off. */
  studentAi?: boolean;
  gradeDraftProvider?: string | null;
  /** A paper class: worksheets only. Missing means online. */
  onPaper?: boolean;
}

async function call(path: string, method: string, body?: unknown) {
  const res = await authenticatedFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(await apiError(res, "Could not save the change"));
  return res.json();
}

/** One titled block of the dialog; blocks are separated by a rule. */
function Section({
  title,
  description,
  hidden,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Left out altogether (a paper class has no online settings). */
  hidden?: boolean;
  children: ReactNode;
}) {
  if (hidden) return null;
  return (
    <section className="space-y-3 py-5 first:pt-4 last:pb-4">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const aiProvider = activeProviderInfo();

/** What a teacher should weigh before giving a class an AI assistant. Shown once, on turning it on. */
const RAISE_CAUTIONS: { title: string; text: string }[] = [
  {
    title: "It can be wrong.",
    text: "Raise is an AI model, and a hint can be misleading or incorrect.",
  },
  {
    title: "Some students lean on it.",
    text: "A hint can replace the struggle that builds understanding, and some students would rather not use AI at all.",
  },
  {
    title: "It has an environmental cost.",
    text: aiProvider.footprint.classCaution,
  },
  {
    title: "It spends your network's AI credit.",
    text: `A hint costs ${aiProvider.hintCostPhrase}.`,
  },
  {
    title: "Questions leave Scorpio.",
    text: `Raise sends chat and relevant assignment or notebook text to ${aiProvider.company}. Scorpio tries to mask identifying details but can miss them. You can request summaries of recent chats for this class.`,
  },
];

/** What switching a class to paper does, shown before it happens. */
const PAPER_SWITCH_POINTS: { title: string; text: string }[] = [
  {
    title: "Worksheets only.",
    text: "You print each set and mark it done yourself. Assign is replaced by Print everywhere in Course.",
  },
  {
    title: "Nothing new goes online.",
    text: "You cannot assign sets to this class, and its join code and Raise settings are hidden.",
  },
  {
    title: "Nothing is deleted.",
    text: "Assignments the class already has stay open to its students, with their results.",
  },
  {
    title: "You can switch back.",
    text: "Choose On Scorpio here at any time and everything works as before.",
  },
];

export function ClassSettingsDialog({
  value,
  open,
  onOpenChange,
  onChanged,
  onDeleted,
}: {
  value: ClassSettingsValue;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: (patch: Partial<ClassSettingsValue>) => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(value.name);
  const [period, setPeriod] = useState(value.period ?? "");
  const [description, setDescription] = useState(value.description ?? "");
  const [busy, setBusy] = useState<"" | "save" | "code" | "archive" | "course" | "ai" | "mode">("");
  const [confirm, setConfirm] = useState<"" | "code" | "delete" | "ai" | "paper">("");
  const [defaults, setDefaults] = useState<AssignmentDefaults>(() =>
    resolveAssignmentDefaults(value.assignmentDefaults),
  );
  const path = `/api/courses/${encodeURIComponent(value.id)}`;
  const paper = value.onPaper === true;
  // Legacy permission for a different service cannot authorize Claude.
  const draftsEnabled = value.gradeDraftProvider === aiProvider.id;
  const detailsDirty =
    name.trim() !== value.name ||
    period.trim() !== (value.period ?? "") ||
    description.trim() !== (value.description ?? "");
  const savedDefaults = resolveAssignmentDefaults(value.assignmentDefaults);
  const effectiveSavedDefaults: AssignmentDefaults =
    value.studentAi === true ? savedDefaults : { ...savedDefaults, allowAIHelp: false };
  const defaultsDirty = (Object.keys(effectiveSavedDefaults) as (keyof AssignmentDefaults)[]).some(
    (k) => defaults[k] !== effectiveSavedDefaults[k],
  );
  const dirty = detailsDirty || defaultsDirty;

  const reset = (next: boolean) => {
    if (next) {
      setName(value.name);
      setPeriod(value.period ?? "");
      setDescription(value.description ?? "");
      setDefaults(resolveAssignmentDefaults(value.assignmentDefaults));
    }
    onOpenChange(next);
  };

  const save = async () => {
    if (!name.trim()) return toast.error("A class needs a name.");
    setBusy("save");
    try {
      if (detailsDirty) {
        const patch = {
          name: name.trim(),
          period: period.trim() || null,
          description: description.trim() || null,
        };
        await call(path, "PATCH", patch);
        onChanged({
          name: patch.name,
          period: patch.period ?? "",
          description: patch.description ?? "",
        });
      }
      if (defaultsDirty) {
        const result = await call(`${path}/assignment-defaults`, "PATCH", {
          assignmentDefaults: {
            ...defaults,
            allowAIHelp: defaults.allowAIHelp && value.studentAi === true,
          },
        });
        onChanged({ assignmentDefaults: result.assignmentDefaults });
      }
      toast.success("Class saved");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setBusy("");
    }
  };

  /** The course saves at once (like the join code), with Undo. */
  const setCourse = async (curriculumId: string | null) => {
    const before = value.curriculumId ?? null;
    if (curriculumId === before) return;
    const change = async (next: string | null) => {
      await call(`${path}/curriculum`, "PATCH", { curriculumId: next });
      onChanged({ curriculumId: next });
    };
    const label = (id: string | null) => getCurriculum(id)?.name ?? "no course";
    setBusy("course");
    try {
      await change(curriculumId);
      undoToast(
        curriculumId
          ? `"${value.name}" now follows ${label(curriculumId)}. Sets already assigned are kept.`
          : `"${value.name}" follows no course now. Its assignments are unchanged.`,
        () => change(before),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the course");
    } finally {
      setBusy("");
    }
  };

  /** Raise for the class's students saves at once, with Undo. */
  const setStudentAi = async (studentAi: boolean) => {
    const change = async (next: boolean) => {
      await call(path, "PATCH", { studentAi: next });
      onChanged({ studentAi: next, ...(!next && { gradeDraftProvider: null }) });
      // Hints cannot stay allowed in a class without Raise; the server clears the stored setting too.
      if (!next) setDefaults((cur) => ({ ...cur, allowAIHelp: false }));
    };
    setBusy("ai");
    try {
      await change(studentAi);
      undoToast(
        studentAi
          ? `Raise is on for students in "${value.name}".`
          : `Raise is off for students in "${value.name}".`,
        () => change(!studentAi),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the setting");
    } finally {
      setBusy("");
    }
  };

  const setGradeDrafts = async (on: boolean) => {
    const gradeDraftProvider = on ? aiProvider.id : null;
    setBusy("ai");
    try {
      await call(path, "PATCH", { gradeDraftProvider });
      onChanged({ gradeDraftProvider });
      toast.success(on ? "AI grade drafts enabled for this class." : "AI grade drafts turned off.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change grade drafts");
    } finally {
      setBusy("");
    }
  };

  /** Online or on paper saves at once, with Undo. Going to paper asks first: it locks the class. */
  const setOnPaper = async (onPaper: boolean) => {
    const change = async (next: boolean) => {
      await call(path, "PATCH", { onPaper: next });
      onChanged({ onPaper: next, ...(next && { gradeDraftProvider: null }) });
    };
    setBusy("mode");
    try {
      await change(onPaper);
      undoToast(
        onPaper
          ? `"${value.name}" is on paper now: worksheets only.`
          : `"${value.name}" is online now. You can assign sets again.`,
        () => change(!onPaper),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the class");
    } finally {
      setBusy("");
    }
  };

  const regenerate = async () => {
    setBusy("code");
    try {
      const { code } = await call(`${path}/code`, "POST");
      onChanged({ code });
      toast.success(`New join code: ${code}. Students already in the class stay in it.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not make a new code");
    } finally {
      setBusy("");
    }
  };

  const setArchived = async (archived: boolean) => {
    setBusy("archive");
    try {
      await call(path, "PATCH", { archived });
      onChanged({ archived, ...(archived && { gradeDraftProvider: null }) });
      onOpenChange(false);
      undoToast(archived ? `"${value.name}" archived` : `"${value.name}" restored`, async () => {
        await call(path, "PATCH", { archived: !archived });
        onChanged({ archived: !archived });
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the class");
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    try {
      await call(path, "DELETE");
      toast.success(`"${value.name}" deleted`);
      onOpenChange(false);
      onDeleted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the class");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-xl">
          <DialogHeader className="border-b px-5 py-4 pr-12 text-left">
            <DialogTitle>Class settings</DialogTitle>
            <DialogDescription className="line-clamp-2 [overflow-wrap:anywhere]">
              {value.name}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain px-4 sm:px-6">
            <Section title="Details">
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <div className="space-y-1.5">
                  <Label htmlFor="class-name">Name</Label>
                  <Input
                    id="class-name"
                    value={name}
                    maxLength={120}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="class-period">Period</Label>
                  <Input
                    id="class-period"
                    value={period}
                    maxLength={40}
                    placeholder="e.g. 5"
                    onChange={(e) => setPeriod(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="class-description">
                  Description <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="class-description"
                  rows={2}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </Section>

            <Section
              title="Course"
              description="A class follows one course, or none. Changing it saves at once and keeps every assignment; sets from the old course show under Other assignments."
            >
              <CourseSelect
                id="class-course"
                value={value.curriculumId ?? null}
                onChange={(id) => void setCourse(id)}
                disabled={busy !== ""}
              />
            </Section>

            <Section
              title="How students do the work"
              description={
                paper
                  ? "This class is on paper. It is locked to worksheets until you switch it to On Scorpio."
                  : undefined
              }
            >
              <ClassModeChoice
                id="class-mode"
                onPaper={paper}
                disabled={busy !== ""}
                note={false}
                // Going to paper asks first; coming back is immediate.
                onChange={(next) => (next ? setConfirm("paper") : void setOnPaper(false))}
              />
              {paper && !value.curriculumId && (
                <p role="alert" className="text-xs text-destructive">
                  Pick a course below: a paper class prints its worksheets from one.
                </p>
              )}
            </Section>

            {/* Everything below this point is about students working online. */}
            <Section title="Raise for students" hidden={paper}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="class-student-ai">Let students in this class use Raise</Label>
                  <p id="class-student-ai-help" className="text-xs text-muted-foreground">
                    Raise offers hints and explanations. Turning it off also turns off AI grade
                    drafts. Lessons and practice work without AI.
                  </p>
                </div>
                <Switch
                  id="class-student-ai"
                  checked={value.studentAi === true}
                  disabled={busy !== ""}
                  // Turning it on asks first; turning it off is immediate.
                  onCheckedChange={(on) => (on ? setConfirm("ai") : void setStudentAi(false))}
                  aria-describedby="class-student-ai-help"
                  className="mt-0.5"
                />
              </div>
              {value.studentAi && !value.archived && (
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="class-grade-drafts">Allow AI grade drafts</Label>
                    <p id="class-grade-drafts-help" className="text-xs text-muted-foreground">
                      When enabled, automatic grading and regrading can send written answers and
                      hard-to-read numeric responses to {aiProvider.company} for draft feedback.
                      This uses network credit. You review each draft before release.
                    </p>
                  </div>
                  <Switch
                    id="class-grade-drafts"
                    checked={draftsEnabled}
                    disabled={busy !== ""}
                    onCheckedChange={setGradeDrafts}
                    aria-describedby="class-grade-drafts-help"
                    className="mt-0.5"
                  />
                </div>
              )}
            </Section>

            <Section
              hidden={paper}
              title="New assignments start with"
              description="Settings for assignments you make in this class from now on. You can still change one assignment, and existing ones are not touched."
            >
              <AssignmentDefaultsFields
                idPrefix="class-defaults"
                value={defaults}
                onChange={setDefaults}
                raiseOn={value.studentAi === true}
              />
            </Section>

            <Section
              hidden={paper}
              title="Join code"
              description="Students join the class with this code. A new code stops the old one working; students already in the class stay in it."
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-all font-mono text-sm font-semibold tracking-wide">
                  {value.code}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!!busy}
                  onClick={() => setConfirm("code")}
                >
                  {busy === "code" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ClickIcon icon={AnimatedRotateCcw} />
                  )}{" "}
                  New code
                </Button>
              </div>
            </Section>

            <Section
              title={value.archived ? "Restore or delete" : "Archive or delete"}
              description="Archiving hides the class from your lists and keeps everything. Deleting cannot be undone."
            >
              <div className="flex flex-wrap gap-2">
                {value.archived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!!busy}
                    onClick={() => setArchived(false)}
                  >
                    <ArchiveRestore /> Restore class
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!!busy}
                    onClick={() => setArchived(true)}
                  >
                    <ClickIcon icon={AnimatedArchive} /> Archive class
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={!!busy}
                  onClick={() => setConfirm("delete")}
                >
                  <ClickIcon icon={AnimatedTrash2} /> Delete class
                </Button>
              </div>
            </Section>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end border-t px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => reset(false)}>
              Close
            </Button>
            <StatefulButton
              onClick={save}
              disabled={!dirty || !!busy}
              state={busyState(busy === "save")}
            >
              Save
            </StatefulButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirm === "ai"} onOpenChange={(o) => !o && setConfirm("")}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 [overflow-wrap:anywhere]">
            <DialogHeader>
              <DialogTitle className="px-4 leading-snug sm:pl-0">
                Turn on Raise for this class?
              </DialogTitle>
              <DialogDescription>
                Students in &ldquo;{value.name}&rdquo; will be able to ask an AI assistant for hints
                and explanations. Before you turn it on:
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-2.5 text-sm">
              {RAISE_CAUTIONS.map(({ title, text }) => (
                <li key={title} className="flex gap-2.5">
                  <span
                    aria-hidden
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                  />
                  <span>
                    <span className="font-medium text-foreground">{title}</span>{" "}
                    <span className="text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Raise stays optional for students, and you can turn it off here at any time.
            </p>
          </div>
          <DialogFooter className="shrink-0 border-t px-4 py-3">
            <Button variant="outline" onClick={() => setConfirm("")}>
              Keep it off
            </Button>
            <Button
              onClick={() => {
                setConfirm("");
                void setStudentAi(true);
              }}
            >
              Turn on Raise
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirm === "paper"} onOpenChange={(o) => !o && setConfirm("")}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 [overflow-wrap:anywhere]">
            <DialogHeader>
              <DialogTitle className="px-4 leading-snug sm:pl-0">
                Switch this class to paper?
              </DialogTitle>
              <DialogDescription>
                &ldquo;{value.name}&rdquo; will be locked to worksheets until you switch it back.
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-2.5 text-sm">
              {PAPER_SWITCH_POINTS.map(({ title, text }) => (
                <li key={title} className="flex gap-2.5">
                  <span
                    aria-hidden
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                  />
                  <span>
                    <span className="font-medium text-foreground">{title}</span>{" "}
                    <span className="text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter className="shrink-0 border-t px-4 py-3">
            <Button variant="outline" onClick={() => setConfirm("")}>
              Keep it online
            </Button>
            <Button
              onClick={() => {
                setConfirm("");
                void setOnPaper(true);
              }}
            >
              <Lock /> Switch to paper
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm === "code"}
        onOpenChange={(o) => !o && setConfirm("")}
        variant="default"
        title="Make a new join code?"
        description={`The code ${value.code} and its invite link stop working. Students already in the class stay in it.`}
        confirmText="Make a new code"
        onConfirm={regenerate}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm("")}
        title={`Delete "${value.name}"?`}
        description="Students lose the class and its join code stops working. Assignments and student work are kept. This cannot be undone; archiving hides the class instead."
        confirmText="Delete class"
        onConfirm={remove}
      />
    </>
  );
}
