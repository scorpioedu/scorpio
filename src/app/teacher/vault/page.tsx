"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { Plus } from "lucide-react";
import { db } from "@/lib/firebase";
import { toast } from "@/lib/toast";
import { TOPICS, type Formula, type VaultSettings, vaultFormulas } from "@/lib/formula-vault";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { useUnsavedGuard } from "@/hooks/use-unsaved-guard";
import { FormulaLibrary } from "@/components/vault/formula-library";
import { ClassPicker } from "@/components/teacher/class-picker";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { RouteLoading } from "@/components/route-loading";
import { Latex } from "@/components/latex";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function TeacherVault() {
  const { classes, selected, classesError, refreshClasses } = useSelectedClass();
  if (selected) return <ClassVault key={selected.id} classId={selected.id} />;
  return (
    <div className="space-y-5">
      <TeacherPageHeader title="Formula vault" />
      {classesError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          Couldn’t load your classes.
          <Button
            variant="outline"
            onClick={() =>
              void refreshClasses().catch(() => toast.error("Couldn’t refresh classes."))
            }
          >
            Try again
          </Button>
        </div>
      ) : !classes ? (
        <RouteLoading layout="rows" label="Loading formulas…" />
      ) : (
        <div className="space-y-3 rounded-2xl border bg-card px-4 py-12 text-center">
          <p className="text-sm">Create a class to choose which formulas students can see.</p>
          <Button asChild>
            <Link href="/teacher/students">Go to classes</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

type Settings = Required<VaultSettings>;

function ClassVault({ classId }: { classId: string }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [latestAdded, setLatestAdded] = useState("");
  const { runGuarded, guardDialog } = useUnsavedGuard(
    !!draft,
    "Changes to this class’s formulas haven’t been saved. Discard them and leave?",
  );
  const settings = draft ?? saved;

  // Class changes remount this editor so an old read or unfinished draft cannot
  // replace the new class's settings. Read only the selected course.
  useEffect(() => {
    let active = true;
    getDoc(doc(db, "courses", classId))
      .then((snapshot) => {
        if (!active) return;
        const data = snapshot.data();
        if (!data) {
          setFailed(true);
          return;
        }
        setSaved({
          restrictedFormulaIds: data.restrictedFormulaIds ?? [],
          customFormulas: data.customFormulas ?? [],
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [classId, attempt]);

  function change(next: Settings) {
    if (!saved || saving) return;
    const original = new Set(saved.restrictedFormulaIds);
    const same =
      original.size === next.restrictedFormulaIds.length &&
      next.restrictedFormulaIds.every((id) => original.has(id)) &&
      next.customFormulas.length === saved.customFormulas.length &&
      next.customFormulas.every((item, index) => item === saved.customFormulas[index]);
    setDraft(same ? null : next);
  }

  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, "courses", classId), draft);
      setSaved(draft);
      setDraft(null);
      toast.success("Class formulas saved.");
    } catch {
      toast.error("Couldn’t save formulas. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  }

  const formulas = vaultFormulas(settings ?? {}, "teacher");
  const added = formulas.find((formula) => formula.id === latestAdded);
  const restricted = settings?.restrictedFormulaIds ?? [];
  const visible = formulas.filter((f) => !restricted.includes(f.id)).length;

  return (
    <div className="space-y-5 max-md:[&>header]:border-none max-md:[&>header]:pb-0 max-md:[&>header>div:first-child]:sr-only max-md:[&>header>div:last-child]:w-full">
      <TeacherPageHeader title="Formula vault">
        <ClassPicker
          className="max-md:flex-1 max-md:data-[size=default]:h-11 md:w-40 lg:w-56"
          onBeforeChange={(go) => {
            if (!saving) runGuarded(go);
          }}
        />
        <AddFormula
          disabled={!settings || saving}
          onAdd={(formula) => {
            if (!settings) return;
            change({ ...settings, customFormulas: [formula, ...settings.customFormulas] });
            setLatestAdded(formula.id);
          }}
        />
      </TeacherPageHeader>
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          Couldn’t load formulas for this class.
          <Button
            variant="outline"
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : !settings ? (
        <RouteLoading layout="rows" label="Loading formulas…" />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {visible} of {formulas.length} visible to students
            </span>
            <span className="hidden sm:inline">
              {" "}
              · Choose which formulas to show, then save your changes.
            </span>
          </p>
          <FormulaLibrary
            key={added?.id}
            formulas={formulas}
            editor={{
              restricted,
              saving,
              initialTopic: added?.category,
              toggle: (id) =>
                change({
                  ...settings,
                  restrictedFormulaIds: restricted.includes(id)
                    ? restricted.filter((value) => value !== id)
                    : [...restricted, id],
                }),
              remove: (id) =>
                change({
                  customFormulas: settings.customFormulas.filter((item) => item.id !== id),
                  restrictedFormulaIds: restricted.filter((value) => value !== id),
                }),
            }}
          />
        </>
      )}
      {draft && (
        <div className="sticky bottom-[max(.75rem,env(safe-area-inset-bottom))] z-10 mr-auto flex w-fit max-w-[calc(100%-3.5rem)] flex-wrap items-center justify-center gap-2 rounded-2xl border bg-popover p-2 shadow-lg sm:mx-auto sm:max-w-full sm:pl-5">
          <span className="hidden text-sm text-muted-foreground sm:mr-5 sm:inline">
            Unsaved changes
          </span>
          <Button variant="ghost" disabled={saving} onClick={() => setDraft(null)}>
            Discard
          </Button>
          <StatefulButton state={busyState(saving)} onClick={save}>
            Save changes
          </StatefulButton>
        </div>
      )}
      {guardDialog}
    </div>
  );
}

function AddFormula({ disabled, onAdd }: { disabled: boolean; onAdd: (formula: Formula) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [latex, setLatex] = useState("");
  const [category, setCategory] = useState("custom");
  const [description, setDescription] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} className="max-md:h-11">
          <Plus /> Add formula
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto p-5">
        <DialogHeader className="pr-5 text-left">
          <DialogTitle>Add formula</DialogTitle>
          <DialogDescription>Students will see it once you save your changes.</DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (disabled || !name.trim() || !latex.trim()) return;
            onAdd({
              id: `custom-${Date.now()}`,
              name: name.trim(),
              latex: latex.trim(),
              category,
              description: description.trim(),
              isCustom: true,
            });
            setOpen(false);
            setName("");
            setLatex("");
            setCategory("custom");
            setDescription("");
            toast.success("Formula added. Save changes to share it with the class.");
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="formula-name">Name</Label>
            <Input
              id="formula-name"
              placeholder="Spring force"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="formula-latex">LaTeX expression</Label>
            <Textarea
              id="formula-latex"
              placeholder="F_s = -kx"
              className="font-mono"
              value={latex}
              onChange={(event) => setLatex(event.target.value)}
              required
            />
            <div className="min-w-0 overflow-x-auto rounded-xl border bg-muted/30 p-4 text-center">
              {latex.trim() ? (
                <Latex math={latex} />
              ) : (
                <span className="text-sm text-muted-foreground">Live preview</span>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="formula-category">Topic</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-full" id="formula-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TOPICS.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="formula-description">Note for students (optional)</Label>
            <Textarea
              id="formula-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={disabled || !name.trim() || !latex.trim()}>
              Add to vault
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
