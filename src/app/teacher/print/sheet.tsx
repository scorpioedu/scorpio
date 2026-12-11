"use client";

// The paper itself: one set's page, its problems (each can be changed, moved or taken off) and the
// answer key. Everything a teacher clicks here is left off the print.
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Maths } from "../courses/maths";
import { WORK_SPACE, type Format, type Item } from "./format";

const letter = (i: number) => String.fromCharCode(65 + i);

/** Text a teacher can type over, in place. Plain text only; Enter finishes. */
function EditableLine({
  value,
  onChange,
  label,
  className,
  as: Tag = "p",
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  className?: string;
  as?: "p" | "h2";
}) {
  return (
    <Tag
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      spellCheck={false}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? "").trim();
        // Emptied: put the words back. Untouched: nothing to save.
        if (!next) e.currentTarget.textContent = value;
        else if (next !== value) onChange(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "-mx-1 rounded px-1 outline-none hover:bg-neutral-100 focus:bg-neutral-100 print:hover:bg-transparent",
        className,
      )}
    >
      {value}
    </Tag>
  );
}

function ProblemEditor({
  item,
  onDone,
  onCancel,
}: {
  item: Item;
  onDone: (next: Item) => void;
  onCancel: () => void;
}) {
  const group = useId();
  const [text, setText] = useState(item.text);
  const [options, setOptions] = useState(item.options);
  const [correctAt, setCorrectAt] = useState(Math.max(0, item.options.indexOf(item.correct)));
  const [answer, setAnswer] = useState(item.options.length ? "" : item.correct);
  const choice = options.length > 0;

  function done() {
    const kept = options.map((o) => o.trim());
    onDone({
      ...item,
      text: text.trim(),
      options: kept,
      correct: choice ? (kept[correctAt] ?? "") : answer.trim(),
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-neutral-300 bg-neutral-50 p-3 text-[14px] print:hidden">
      <div className="space-y-1">
        <label htmlFor={`${group}-text`} className="text-xs font-medium text-neutral-600">
          Problem
        </label>
        <Textarea
          id={`${group}-text`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          autoFocus
          className="bg-white"
        />
        <p className="text-xs text-neutral-600">
          Put maths between dollar signs: $v = 9.8\,\text{"{m/s}"}$
        </p>
      </div>
      {choice ? (
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-neutral-600">
            Choices (mark the correct one)
          </legend>
          {options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name={group}
                checked={correctAt === i}
                onChange={() => setCorrectAt(i)}
                aria-label={`Choice ${letter(i)} is correct`}
                className="size-4 shrink-0 accent-neutral-800"
              />
              <span className="w-4 shrink-0 text-neutral-600">{letter(i)}.</span>
              <Input
                value={option}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                aria-label={`Choice ${letter(i)}`}
                className="h-8 bg-white"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove choice ${letter(i)}`}
                onClick={() => {
                  setOptions(options.filter((_, j) => j !== i));
                  setCorrectAt(correctAt > i ? correctAt - 1 : correctAt === i ? 0 : correctAt);
                }}
              >
                <X />
              </Button>
            </div>
          ))}
        </fieldset>
      ) : (
        <div className="space-y-1">
          <label htmlFor={`${group}-answer`} className="text-xs font-medium text-neutral-600">
            Answer (for the key)
          </label>
          <Input
            id={`${group}-answer`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className="h-8 bg-white"
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={done} disabled={!text.trim()}>
          Done
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        {options.length < 6 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => setOptions([...options, ""])}
          >
            <Plus aria-hidden /> Add a choice
          </Button>
        )}
      </div>
    </div>
  );
}

/** One set's page: who and when on top, then its problems with room to work. */
export function Sheet({
  title,
  subtitle,
  items,
  format,
  first,
  onTitle,
  onSubtitle,
  onItems,
}: {
  title: string;
  subtitle: string;
  items: Item[];
  format: Format;
  /** Later sets of a unit each start a new page. */
  first: boolean;
  onTitle: (next: string) => void;
  onSubtitle: (next: string) => void;
  onItems: (next: Item[]) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  /** A problem just added and not yet written: cancelling takes it away again. */
  const [fresh, setFresh] = useState<string | null>(null);
  const shown = items.filter((it) => it.on);
  const aside = items.filter((it) => !it.on);
  const space = WORK_SPACE[format.space];

  const patch = (id: string, next: Partial<Item>) =>
    onItems(items.map((it) => (it.id === id ? { ...it, ...next } : it)));
  /** Swap a problem with the one printed before or after it. */
  function move(id: string, by: -1 | 1) {
    const at = shown.findIndex((it) => it.id === id);
    const other = shown[at + by];
    if (!other) return;
    const a = items.findIndex((it) => it.id === id);
    const b = items.findIndex((it) => it.id === other.id);
    const next = [...items];
    [next[a], next[b]] = [next[b], next[a]];
    onItems(next);
  }
  /** A problem put (back) on the paper goes last. */
  const putOn = (id: string) => {
    const it = items.find((x) => x.id === id);
    if (it) onItems([...items.filter((x) => x.id !== id), { ...it, on: true }]);
  };
  function addOwn() {
    const id = `own-${Date.now()}`;
    onItems([...items, { id, text: "", options: [], correct: "", on: true, edited: true }]);
    setEditing(id);
    setFresh(id);
  }
  function stopEditing(id: string, keep: boolean) {
    if (!keep && fresh === id) onItems(items.filter((it) => it.id !== id));
    setEditing(null);
    setFresh(null);
  }

  return (
    <section className={cn(!first && "mt-12 break-before-page print:mt-0")}>
      {format.nameLine && (
        <div className="mb-5 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[0.93em]">
          <span>Name ______________________________</span>
          <span>Date ______________ Period ______</span>
        </div>
      )}
      {format.subline && (
        <EditableLine
          value={subtitle}
          onChange={onSubtitle}
          label="Line above the title"
          className="text-[0.86em] text-neutral-600"
        />
      )}
      <EditableLine
        as="h2"
        value={title}
        onChange={onTitle}
        label="Worksheet title"
        className="text-[1.3em] font-semibold leading-snug"
      />
      <ol className="mt-4">
        {shown.map((it, i) => (
          <li
            key={it.id}
            className="group/problem relative break-inside-avoid pb-5 pl-8 leading-relaxed"
          >
            <span className="absolute left-0 top-0 font-semibold">{i + 1}.</span>
            {editing === it.id && (
              <ProblemEditor
                item={it}
                onCancel={() => stopEditing(it.id, false)}
                onDone={(next) => {
                  // An empty problem is not a problem; an unchanged one stays the course's own.
                  if (!next.text) return stopEditing(it.id, false);
                  const same =
                    next.text === it.text &&
                    next.correct === it.correct &&
                    next.options.join("\u0000") === it.options.join("\u0000");
                  if (!same || fresh === it.id) patch(it.id, { ...next, edited: true });
                  setEditing(null);
                  setFresh(null);
                }}
              />
            )}
            {/* While a problem is being edited, the paper still prints it as it was. */}
            {(editing !== it.id || it.text) && (
              <div className={cn(editing === it.id && "hidden print:block")}>
                <div className="absolute -right-10 top-0 z-[1] flex flex-col rounded-full border border-neutral-300 bg-white opacity-0 shadow-sm transition-opacity focus-within:opacity-100 group-hover/problem:opacity-100 print:hidden [@media(hover:none)]:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move problem ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(it.id, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move problem ${i + 1} down`}
                    disabled={i === shown.length - 1}
                    onClick={() => move(it.id, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit problem ${i + 1}`}
                    onClick={() => setEditing(it.id)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Take problem ${i + 1} off the worksheet`}
                    onClick={() => patch(it.id, { on: false })}
                  >
                    <X />
                  </Button>
                </div>
                <Maths>{it.text}</Maths>
                {it.options.length > 0 ? (
                  <>
                    <ol className="mt-2 space-y-1">
                      {it.options.map((option, j) => (
                        <li key={j} className="flex items-baseline gap-2">
                          <span className="shrink-0">{letter(j)}.</span>
                          <Maths inline>{option}</Maths>
                        </li>
                      ))}
                    </ol>
                    <div style={{ height: space.choice }} aria-hidden />
                  </>
                ) : (
                  <>
                    <div style={{ height: space.written }} aria-hidden />
                    {format.answerLine && (
                      <p className="text-right">Answer: ______________________</p>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      <div className="space-y-2 rounded-lg border border-dashed border-neutral-300 p-3 text-[13px] print:hidden">
        {shown.length === 0 && <p className="text-neutral-600">No problems on this worksheet.</p>}
        {aside.length > 0 && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-neutral-700">Not on this worksheet</p>
              {aside.length > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7"
                  onClick={() => onItems([...shown, ...aside.map((it) => ({ ...it, on: true }))])}
                >
                  <Plus aria-hidden /> Add all {aside.length}
                </Button>
              )}
            </div>
            <ul className="space-y-1">
              {aside.map((it) => (
                <li key={it.id} className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0"
                    onClick={() => putOn(it.id)}
                  >
                    <Plus aria-hidden /> Add
                  </Button>
                  <span className="min-w-0 flex-1 truncate text-neutral-700">
                    {it.options.length > 0 ? "Multiple choice · " : ""}
                    {it.text.replace(/```[\s\S]*?```/g, "[diagram]").replace(/\s+/g, " ")}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <Button variant="ghost" size="sm" className="h-7" onClick={addOwn}>
          <Plus aria-hidden /> Write your own problem
        </Button>
      </div>
    </section>
  );
}

export function AnswerKey({
  sets,
  alone,
  className,
}: {
  sets: { key: string; title: string; items: Item[] }[];
  /** Printed by itself: it starts the paper, with no page break before it. */
  alone?: boolean;
  className?: string;
}) {
  return (
    <section className={cn(!alone && "mt-12 break-before-page print:mt-0", className)}>
      <h2 className="text-[1.3em] font-semibold">Answer key</h2>
      <p className="text-[0.86em] text-neutral-600">For the teacher. Not for handing out.</p>
      {sets.map((s) => (
        <div key={s.key} className="mt-5 break-inside-avoid">
          <h3 className="font-semibold">{s.title}</h3>
          <ol className="mt-2 space-y-1">
            {s.items
              .filter((it) => it.on)
              .map((it, i) => {
                const at = it.options.indexOf(it.correct);
                return (
                  <li key={it.id} className="relative pl-8">
                    <span className="absolute left-0 top-0 font-semibold">{i + 1}.</span>
                    <span className="flex items-baseline gap-2">
                      {at >= 0 && <span className="shrink-0 font-semibold">{letter(at)}.</span>}
                      {it.correct ? <Maths inline>{it.correct}</Maths> : "not set"}
                    </span>
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </section>
  );
}
