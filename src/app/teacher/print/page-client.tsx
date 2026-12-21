"use client";

// A course set (or its whole unit) as a paper worksheet. The page is the sheet: the strip of options
// on top is left off the paper, and the browser's own print dialog makes the PDF. The problems and
// their answers come from the same request the Courses preview uses (teachers only).
import { RouteLoading } from "@/components/route-loading";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  curriculumSet,
  curriculumUnits,
  getCurriculum,
  type CurriculumSet,
} from "@/data/curricula";
import {
  loadClassAssignments,
  loadPublishedSets,
  type PublishedSetInfo,
} from "@/lib/curriculum-client";
import { isOnPaper, normalisePlan } from "@/lib/curriculum-plan";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { apiError, undoToast } from "@/lib/undo-toast";
import { toast } from "@/lib/toast";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { loadSetPool, type PoolQuestion } from "@/lib/set-pool";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/auth-context";
import {
  FONT_FAMILY,
  FONT_SIZE,
  PAGE_MARGIN,
  itemsFromPool,
  loadFormat,
  loadSavedEdits,
  loadSubtitle,
  restoreEdit,
  saveEdit,
  saveFormat,
  saveSubtitle,
  type Format,
  type SetEdit,
} from "./format";
import { AnswerKey, Sheet } from "./sheet";

type Pool = PoolQuestion[] | "failed";

// The paper is white with dark ink whatever the app's theme: the theme's colours are set again here,
// so graphs and the editing fields are drawn for paper. Graphs lose their card (no border or fill).
// html/body clip instead of hiding overflow, or the options bar could not stay on top.
const paperCss = (margin: string) => `
html, body { overflow-x: clip !important; }
.worksheet {
  color-scheme: light;
  --background: #fff; --foreground: #111; --card: #fff; --card-foreground: #111;
  --popover: #fff; --popover-foreground: #111; --muted: #f5f5f5; --muted-foreground: #525252;
  --accent: #f0f0f0; --accent-foreground: #111; --border: #d4d4d4; --input: #c4c4c4;
  --ring: #737373; --primary: #333; --primary-foreground: #fff;
  color: #111;
}
.worksheet figure {
  border: 0; box-shadow: none; background: transparent; animation: none; margin: 0.5rem 0;
  break-inside: avoid;
}
.worksheet figure > div { justify-content: flex-start; padding: 0; }
@page { margin: ${margin}; }
@media print {
  html, body { background: #fff !important; overflow: visible !important; height: auto !important; }
  .page-enter { animation: none !important; filter: none !important; transform: none !important; }
}
`;

function Option({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <span className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <label htmlFor={id} className="cursor-pointer text-sm">
        {children}
      </label>
    </span>
  );
}

/** A few choices side by side, one of them on. */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex rounded-full bg-muted p-0.5">
        {options.map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            onClick={() => onChange(key)}
            className={cn(
              "flex-1 cursor-pointer rounded-full px-2 py-1 text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              value === key
                ? "bg-background font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function PrintClient() {
  const params = useSearchParams();
  const curriculum = getCurriculum(params.get("course"));
  const set = curriculum ? curriculumSet(curriculum.id, params.get("set") ?? "") : undefined;
  const curriculumId = curriculum?.id;

  const [scope, setScope] = useState<"set" | "unit">("set");
  const [format, setFormatState] = useState<Format>(loadFormat);
  const [answerKey, setAnswerKey] = useState(false);
  // The key printed by itself (one copy for the teacher, while the worksheet goes out in thirty).
  const [keyOnly, setKeyOnly] = useState(false);
  // The teacher's own changes, kept on this device under their account. `saved` is what was there
  // when the page opened; `edits` is what they have changed since (it wins).
  const uid = useAuth().user?.uid ?? "";
  const [subtitle, setSubtitleState] = useState<string | null>(() =>
    curriculumId ? loadSubtitle(uid, curriculumId) : null,
  );
  const [saved, setSaved] = useState(() =>
    curriculum
      ? loadSavedEdits(
          uid,
          curriculum.id,
          curriculum.sets.map((s) => s.key),
        )
      : {},
  );
  const [edits, setEdits] = useState<Record<string, SetEdit>>({});
  const [published, setPublished] = useState<PublishedSetInfo[] | "failed" | null>(null);
  const [pools, setPools] = useState<Record<string, Pool>>({});

  // Printing does not finish a set by itself (a print can be cancelled, or made ahead of time), so
  // after the print dialog closes the teacher is asked once whether the class did it on paper.
  const { selected, patchClass } = useSelectedClass({ mirror: false });
  const classHere =
    selected && curriculumId && selected.curriculumId === curriculumId ? selected : null;
  const classIdHere = classHere?.id;
  const [assigned, setAssigned] = useState<{ classId: string; keys: Set<string> } | null>(null);
  // What was on the paper when the print dialog closed (its set keys, joined; null: nothing to ask).
  const [offer, setOffer] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  useEffect(() => {
    if (!uid || !classIdHere) return;
    let active = true;
    loadClassAssignments(uid, classIdHere)
      .then((list) => {
        if (!active) return;
        // Set keys repeat between courses: only copies of this course's sets count.
        const keys = list.flatMap((a) =>
          !a.archived &&
          typeof a.curriculumSetKey === "string" &&
          (a.curriculumId === undefined || a.curriculumId === curriculumId)
            ? [a.curriculumSetKey]
            : [],
        );
        setAssigned({ classId: classIdHere, keys: new Set(keys) });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [uid, classIdHere, curriculumId]);

  function setFormat(next: Partial<Format>) {
    const merged = { ...format, ...next };
    setFormatState(merged);
    saveFormat(merged);
  }

  useEffect(() => {
    if (!curriculumId) return;
    let active = true;
    loadPublishedSets(curriculumId)
      .then((p) => active && setPublished(p))
      .catch(() => active && setPublished("failed"));
    return () => {
      active = false;
    };
  }, [curriculumId]);

  const publishedId = (key: string) =>
    Array.isArray(published)
      ? (published.find((p) => p.curriculumSetKey === key)?.id ?? null)
      : null;

  // The sets on paper: this one, or every written set of its unit, in course order.
  const wanted: CurriculumSet[] = !set
    ? []
    : scope === "set"
      ? [set]
      : (curriculumUnits(curriculum!.id)
          .find((u) => u.unit === set.unit)
          ?.sets.filter((s) => publishedId(s.key)) ?? [set]);
  // The question is about what was printed: it is asked with the sets on screen at that moment, and
  // stands only while those are still the sets on screen.
  const shownKeys = wanted.map((s) => s.key).join();
  useEffect(() => {
    // Printing only the key hands nothing to students, so there is nothing to count as done.
    const ask = () => {
      if (keyOnly) setKeyOnly(false);
      else setOffer(shownKeys);
    };
    window.addEventListener("afterprint", ask);
    return () => window.removeEventListener("afterprint", ask);
  }, [shownKeys, keyOnly]);
  useEffect(() => {
    if (keyOnly) window.print();
  }, [keyOnly]);
  const wantedIds = wanted.map((s) => publishedId(s.key)).filter((id): id is string => !!id);
  const missing = wantedIds.filter((id) => !(id in pools)).join(",");

  useEffect(() => {
    if (!missing) return;
    let active = true;
    for (const id of missing.split(",")) {
      loadSetPool(id)
        .then((questions): Pool => questions)
        .catch((): Pool => "failed")
        .then((pool) => active && setPools((prev) => ({ ...prev, [id]: pool })));
    }
    return () => {
      active = false;
    };
  }, [missing]);

  // The PDF is saved under the tab's title, so name it after what is on the paper.
  const fileName = set
    ? scope === "unit"
      ? `${curriculum!.name} Unit ${set.unit} worksheets`
      : `${curriculum!.name} ${set.key} ${set.title}`
    : null;
  useEffect(() => {
    if (!fileName) return;
    const before = document.title;
    document.title = fileName;
    return () => {
      document.title = before;
    };
  }, [fileName]);

  const coursesHref = curriculum
    ? `/teacher/courses?course=${encodeURIComponent(curriculum.id)}`
    : "/teacher/courses";

  if (!curriculum || !set) {
    return (
      <main className="mx-auto max-w-xl space-y-3 p-8 text-sm">
        <p>This worksheet could not be found.</p>
        <Button variant="outline" size="sm" asChild>
          <Link href={coursesHref}>
            <ArrowLeft aria-hidden /> Back to Courses
          </Link>
        </Button>
      </main>
    );
  }

  /** A set's page as the teacher left it: this visit's changes, else the saved ones. */
  const editOf = (key: string): SetEdit => {
    if (edits[key]) return edits[key];
    const id = publishedId(key);
    const pool = id ? pools[id] : undefined;
    return Array.isArray(pool) ? restoreEdit(saved[key], pool) : {};
  };
  function edit(key: string, next: SetEdit) {
    const merged = { ...editOf(key), ...next };
    setEdits((prev) => ({ ...prev, [key]: merged }));
    saveEdit(uid, curriculum!.id, key, merged);
  }
  function setSubtitle(next: string | null) {
    setSubtitleState(next);
    saveSubtitle(uid, curriculum!.id, next);
  }
  function undoAll() {
    for (const key of new Set([...Object.keys(saved), ...Object.keys(edits)]))
      saveEdit(uid, curriculum!.id, key, null);
    setSaved({});
    setEdits({});
    setSubtitle(null);
  }

  // Sets on the paper that the class has neither been assigned nor already done on paper.
  const classPlan = classHere ? normalisePlan(curriculum.id, classHere.curriculumPlan) : null;
  // A set the class skips is left alone: printing a whole unit does not bring it back.
  const open =
    classPlan && assigned && assigned.classId === classHere?.id
      ? wanted
          .map((s) => s.key)
          .filter(
            (k) =>
              !!publishedId(k) &&
              !assigned.keys.has(k) &&
              !isOnPaper(classPlan, k) &&
              !classPlan.skipped.includes(k),
          )
      : [];
  const toMark = offer !== null && offer === shownKeys ? open : [];
  /** Count sets as done on paper, or stop. The server merges it into the class's plan as stored. */
  async function mark(classId: string, keys: string[], on: boolean) {
    const res = await authenticatedFetch(`/api/courses/${encodeURIComponent(classId)}/plan`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markPaper: { keys, on } }),
    });
    if (!res.ok) throw new Error(await apiError(res, "Could not save the change."));
    patchClass(classId, { curriculumPlan: (await res.json()).plan ?? null });
  }
  async function markOnPaper() {
    if (!classHere || toMark.length === 0) return;
    const keys = toMark;
    const classId = classHere.id;
    setMarking(true);
    try {
      await mark(classId, keys, true);
      setOffer(null);
      undoToast(
        `${keys.join(", ")} ${keys.length === 1 ? "counts" : "count"} as done on paper for ${classHere.name}`,
        () => mark(classId, keys, false),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the change.");
    } finally {
      setMarking(false);
    }
  }

  const loaded = wanted.map((s) => {
    const id = publishedId(s.key);
    return { set: s, pool: id ? pools[id] : undefined };
  });
  const failed = published === "failed" || loaded.some((l) => l.pool === "failed");
  const ready = Array.isArray(published) && loaded.every((l) => Array.isArray(l.pool));
  const notWritten = Array.isArray(published) && !publishedId(set.key);
  const sheets = ready
    ? loaded.map((l) => {
        const mine = editOf(l.set.key);
        return {
          key: l.set.key,
          title: mine.title || `Unit ${l.set.key} · ${l.set.title}`,
          items: mine.items ?? itemsFromPool(l.pool as PoolQuestion[]),
        };
      })
    : [];
  const unitSets = curriculumUnits(curriculum.id).find((u) => u.unit === set.unit)?.sets ?? [];
  const unitHasMore = unitSets.filter((s) => publishedId(s.key)).length > 1;
  const changed =
    subtitle !== null || Object.keys(edits).length > 0 || Object.keys(saved).length > 0;

  return (
    <div className="min-h-dvh bg-muted/40 print:min-h-0 print:bg-white">
      <style>{paperCss(PAGE_MARGIN[format.margin])}</style>
      <header className="sticky top-0 z-20 border-b border-border bg-background print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Button variant="ghost" size="sm" asChild>
            <Link href={coursesHref}>
              <ArrowLeft aria-hidden /> Courses
            </Link>
          </Button>
          {unitHasMore && (
            <Select value={scope} onValueChange={(v) => setScope(v === "unit" ? "unit" : "set")}>
              <SelectTrigger size="sm" aria-label="What to print" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="set">Set {set.key}</SelectItem>
                <SelectItem value="unit">Whole unit {set.unit}</SelectItem>
              </SelectContent>
            </Select>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm">
                  <SlidersHorizontal aria-hidden /> Options
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-4 print:hidden">
                <Option checked={answerKey} onChange={setAnswerKey}>
                  Print the answer key (own page)
                </Option>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={!ready}
                  onClick={() => setKeyOnly(true)}
                >
                  <Printer aria-hidden /> Print only the answer key
                </Button>
                <p className="text-xs text-muted-foreground">
                  One key for you, without printing it with every copy.
                </p>
                <hr className="border-border" />
                <Choices
                  label="Font"
                  value={format.font}
                  onChange={(font) => setFormat({ font })}
                  options={[
                    ["sans", "Sans"],
                    ["serif", "Serif"],
                    ["easy", "Easy read"],
                  ]}
                />
                <Choices
                  label="Text size"
                  value={format.size}
                  onChange={(size) => setFormat({ size })}
                  options={[
                    ["small", "Small"],
                    ["medium", "Medium"],
                    ["large", "Large"],
                  ]}
                />
                <Choices
                  label="Work space"
                  value={format.space}
                  onChange={(space) => setFormat({ space })}
                  options={[
                    ["none", "None"],
                    ["small", "Small"],
                    ["medium", "Medium"],
                    ["large", "Large"],
                  ]}
                />
                <Choices
                  label="Page margins"
                  value={format.margin}
                  onChange={(margin) => setFormat({ margin })}
                  options={[
                    ["narrow", "Narrow"],
                    ["normal", "Normal"],
                    ["wide", "Wide"],
                  ]}
                />
                <Option checked={format.nameLine} onChange={(nameLine) => setFormat({ nameLine })}>
                  Name, date and period line
                </Option>
                <Option checked={format.subline} onChange={(subline) => setFormat({ subline })}>
                  Course line above the title
                </Option>
                <Option
                  checked={format.answerLine}
                  onChange={(answerLine) => setFormat({ answerLine })}
                >
                  Answer blanks
                </Option>
                {changed && (
                  <>
                    <hr className="border-border" />
                    <Button variant="ghost" size="sm" className="w-full" onClick={undoAll}>
                      <RotateCcw aria-hidden /> Undo my changes
                    </Button>
                  </>
                )}
              </PopoverContent>
            </Popover>
            <Button size="sm" disabled={!ready} onClick={() => window.print()}>
              <Printer aria-hidden /> Print
            </Button>
          </div>
        </div>
      </header>

      {ready && (
        <p className="mx-auto mt-4 max-w-[210mm] px-1 text-xs text-muted-foreground print:hidden">
          Click the title to change it. Point at a problem to edit it, move it or take it off. Your
          changes are saved on this device.
        </p>
      )}
      <main
        className="worksheet mx-auto mb-10 mt-3 w-full max-w-[210mm] bg-white shadow-sm ring-1 ring-black/10 print:m-0 print:max-w-none print:!p-0 print:shadow-none print:ring-0"
        style={{
          fontFamily: FONT_FAMILY[format.font],
          fontSize: FONT_SIZE[format.size],
          padding: PAGE_MARGIN[format.margin],
        }}
      >
        {failed ? (
          <p role="alert">Could not load the problems. Reload the page to try again.</p>
        ) : notWritten ? (
          <p>The problems of set {set.key} are not written yet.</p>
        ) : !ready ? (
          <RouteLoading layout="reader" label="Loading problems…" />
        ) : (
          <>
            <div className={cn(keyOnly && "print:hidden")}>
              {sheets.map((s, i) => (
                <Sheet
                  key={s.key}
                  first={i === 0}
                  title={s.title}
                  subtitle={subtitle || curriculum.name}
                  items={s.items}
                  format={format}
                  onTitle={(title) => edit(s.key, { title })}
                  onSubtitle={setSubtitle}
                  onItems={(items) => edit(s.key, { items })}
                />
              ))}
            </div>
            {keyOnly ? (
              <AnswerKey sets={sheets} alone className={cn(!answerKey && "hidden print:block")} />
            ) : (
              answerKey && <AnswerKey sets={sheets} />
            )}
          </>
        )}
      </main>

      {classHere && toMark.length > 0 && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-background px-4 py-2.5 text-sm shadow-lg print:hidden"
        >
          <span>
            {toMark.length === 1
              ? `Count ${toMark[0]} as done on paper for ${classHere.name}?`
              : `Count these ${toMark.length} sets as done on paper for ${classHere.name}?`}
          </span>
          <span className="flex items-center gap-1.5">
            <Button size="sm" onClick={markOnPaper} disabled={marking}>
              Mark done
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOffer(null)}>
              Not now
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}
