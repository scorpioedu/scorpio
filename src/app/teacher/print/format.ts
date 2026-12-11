// How a worksheet looks on paper, and the problems on it. The look is remembered on this device;
// so are a teacher's changes to a worksheet, but never the course's own answers: an untouched problem
// is saved as its place in the set only.
import { DEFAULT_SET_SIZE } from "@/data/curricula";
import type { PoolQuestion } from "@/lib/set-pool";

export interface Format {
  font: "sans" | "serif" | "easy";
  size: "small" | "medium" | "large";
  space: "none" | "small" | "medium" | "large";
  margin: "narrow" | "normal" | "wide";
  nameLine: boolean;
  /** The small line above the title (the course's name unless changed). */
  subline: boolean;
  answerLine: boolean;
}

export const DEFAULT_FORMAT: Format = {
  font: "sans",
  size: "medium",
  space: "medium",
  margin: "normal",
  nameLine: true,
  subline: true,
  answerLine: true,
};

export const FONT_FAMILY: Record<Format["font"], string> = {
  sans: "var(--font-figtree), system-ui, sans-serif",
  serif: 'var(--font-pt-serif), Georgia, "Times New Roman", serif',
  easy: "var(--font-atkinson), Verdana, sans-serif",
};

export const FONT_SIZE: Record<Format["size"], string> = {
  small: "12px",
  medium: "14px",
  large: "16px",
};

/** White space around the page, on paper and on screen. */
export const PAGE_MARGIN: Record<Format["margin"], string> = {
  narrow: "12mm",
  normal: "19mm",
  wide: "25mm",
};

/** Room under a written-answer problem, and under a multiple-choice one (which needs less). */
export const WORK_SPACE: Record<Format["space"], { written: string; choice: string }> = {
  none: { written: "0.75rem", choice: "0" },
  small: { written: "4.5rem", choice: "0" },
  medium: { written: "10rem", choice: "3.5rem" },
  large: { written: "16rem", choice: "7rem" },
};

const FORMAT_KEY = "scorpio.print.format";

export function loadFormat(): Format {
  try {
    const saved = JSON.parse(window.localStorage.getItem(FORMAT_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return DEFAULT_FORMAT;
    const pick = <K extends keyof Format>(key: K, allowed: readonly Format[K][]): Format[K] =>
      allowed.includes(saved[key]) ? saved[key] : DEFAULT_FORMAT[key];
    return {
      font: pick("font", ["sans", "serif", "easy"]),
      size: pick("size", ["small", "medium", "large"]),
      space: pick("space", ["none", "small", "medium", "large"]),
      margin: pick("margin", ["narrow", "normal", "wide"]),
      nameLine: pick("nameLine", [true, false]),
      subline: pick("subline", [true, false]),
      answerLine: pick("answerLine", [true, false]),
    };
  } catch {
    return DEFAULT_FORMAT;
  }
}

export function saveFormat(format: Format) {
  try {
    window.localStorage.setItem(FORMAT_KEY, JSON.stringify(format));
  } catch {
    // Private windows may refuse: the look then lasts for this visit only.
  }
}

/** One problem of a worksheet: on the paper or set aside. */
export interface Item {
  id: string;
  text: string;
  /** Choices of a multiple-choice problem; none for a written answer. */
  options: string[];
  /** The answer for the key: one of `options`, or the written answer. */
  correct: string;
  on: boolean;
  /** Changed or written by the teacher (so its words are kept, not the set's). */
  edited?: boolean;
}

/** A set as a class gets it by default: its first few problems on, the rest set aside. */
export function itemsFromPool(pool: PoolQuestion[]): Item[] {
  return pool.map((q, i) => ({
    id: `p${i}`,
    text: q.text,
    options: Array.isArray(q.options) ? q.options : [],
    correct: q.correctAnswer,
    on: i < DEFAULT_SET_SIZE,
  }));
}

/** What a teacher changed on one set's page. */
export interface SetEdit {
  title?: string;
  items?: Item[];
}

type SavedItem = Pick<Item, "id" | "on"> & Partial<Pick<Item, "text" | "options" | "correct">>;
interface SavedEdit {
  title?: string;
  items?: SavedItem[];
}

const editKey = (uid: string, curriculumId: string, setKey: string) =>
  `scorpio.print.edit.${uid}.${curriculumId}.${setKey}`;

export function loadSavedEdits(
  uid: string,
  curriculumId: string,
  setKeys: string[],
): Record<string, SavedEdit> {
  const out: Record<string, SavedEdit> = {};
  for (const key of setKeys) {
    try {
      const saved = JSON.parse(
        window.localStorage.getItem(editKey(uid, curriculumId, key)) ?? "null",
      );
      if (saved && typeof saved === "object") out[key] = saved as SavedEdit;
    } catch {
      // Unreadable: the set shows as it is in the course.
    }
  }
  return out;
}

export function saveEdit(uid: string, curriculumId: string, setKey: string, edit: SetEdit | null) {
  try {
    const key = editKey(uid, curriculumId, setKey);
    if (!edit) return window.localStorage.removeItem(key);
    const saved: SavedEdit = {
      title: edit.title,
      items: edit.items?.map((it) =>
        it.edited
          ? { id: it.id, on: it.on, text: it.text, options: it.options, correct: it.correct }
          : { id: it.id, on: it.on },
      ),
    };
    window.localStorage.setItem(key, JSON.stringify(saved));
  } catch {
    // Private windows may refuse: the changes then last for this visit only.
  }
}

/** A saved worksheet put back together with the set's problems as they are now. */
export function restoreEdit(saved: SavedEdit | undefined, pool: PoolQuestion[]): SetEdit {
  if (!saved) return {};
  const title = typeof saved.title === "string" ? saved.title : undefined;
  if (!Array.isArray(saved.items)) return { title };
  const base = new Map(itemsFromPool(pool).map((it) => [it.id, it]));
  const items: Item[] = [];
  for (const s of saved.items) {
    if (!s || typeof s.id !== "string") continue;
    const from = base.get(s.id);
    base.delete(s.id);
    // A problem of the teacher's own that was never written (the page closed mid-edit) is dropped.
    if (typeof s.text === "string" && !s.text.trim() && !from) continue;
    if (typeof s.text === "string") {
      items.push({
        id: s.id,
        on: s.on !== false,
        text: s.text,
        options: Array.isArray(s.options) ? s.options.map(String) : [],
        correct: typeof s.correct === "string" ? s.correct : "",
        edited: true,
      });
    } else if (from) items.push({ ...from, on: s.on !== false });
  }
  // Problems added to the set since: set aside, ready to add.
  for (const rest of base.values()) items.push({ ...rest, on: false });
  return { title, items };
}

const subtitleKey = (uid: string, curriculumId: string) =>
  `scorpio.print.subtitle.${uid}.${curriculumId}`;

export function loadSubtitle(uid: string, curriculumId: string): string | null {
  try {
    return window.localStorage.getItem(subtitleKey(uid, curriculumId));
  } catch {
    return null;
  }
}

export function saveSubtitle(uid: string, curriculumId: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(subtitleKey(uid, curriculumId));
    else window.localStorage.setItem(subtitleKey(uid, curriculumId), value);
  } catch {
    // As above.
  }
}
