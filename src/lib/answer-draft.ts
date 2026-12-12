// A copy of a student's unsent answers kept in the browser, so a closed tab, a crash or a lost
// connection never loses what was typed. The server draft is synced from it every so often; this
// copy is written on every change.

export type Answers = Record<string, string>;

export interface LocalDraft {
  answers: Answers;
  /** When the copy was written (ms since epoch). */
  savedAt: number;
}

export function localDraftKey(assignmentId: string, uid: string): string {
  return `assignment_draft_${assignmentId}_${uid}`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Blocked storage (some private modes) just means no local copy.
  }
}

export function readLocalDraft(key: string): LocalDraft | null {
  try {
    const raw = storage()?.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { answers, savedAt } = parsed as Record<string, unknown>;
    if (!answers || typeof answers !== "object" || typeof savedAt !== "number") return null;
    const clean: Answers = {};
    for (const [id, value] of Object.entries(answers as Record<string, unknown>)) {
      if (typeof value === "string") clean[id] = value;
    }
    return { answers: clean, savedAt };
  } catch {
    return null;
  }
}

export function writeLocalDraft(key: string, answers: Answers, now = Date.now()): void {
  try {
    storage()?.setItem(key, JSON.stringify({ answers, savedAt: now } satisfies LocalDraft));
  } catch {
    // Full or blocked storage: the server draft still syncs.
  }
}

export function clearLocalDraft(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    // Nothing to do.
  }
}

/** Same answers, ignoring blank ones and key order. */
export function sameAnswers(a: Answers, b: Answers): boolean {
  const filled = (x: Answers) =>
    Object.entries(x)
      .filter(([, v]) => v !== "")
      .sort(([k1], [k2]) => (k1 < k2 ? -1 : k1 > k2 ? 1 : 0));
  return JSON.stringify(filled(a)) === JSON.stringify(filled(b));
}

/**
 * The answers to open with: the local copy when it is newer than the server draft (or there is
 * no server draft) and says something different, otherwise the server's. `serverSavedAt` is null
 * when the server has no draft, or one without a time.
 */
export function pickStartingAnswers(
  server: Answers,
  serverSavedAt: number | null,
  local: LocalDraft | null,
): { answers: Answers; fromLocal: boolean } {
  if (!local || sameAnswers(local.answers, server)) return { answers: server, fromLocal: false };
  if (serverSavedAt !== null && serverSavedAt >= local.savedAt) {
    return { answers: server, fromLocal: false };
  }
  return { answers: local.answers, fromLocal: true };
}

/** A Firestore Timestamp, Date, ISO string or number as ms, or null. */
export function toMillis(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === "object" && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}
