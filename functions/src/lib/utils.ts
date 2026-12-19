/** Pure utility helpers shared across Cloud Functions (no Firebase runtime imports). */

export const DEFAULT_TIME_ZONE = "America/Los_Angeles";

/** Trimmed non-empty string, or null. */
export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** "Dana Rivera" -> "Dana"; empty when there is no usable name. */
export function firstName(name: unknown): string {
  return text(name)?.split(/\s+/)[0] ?? "";
}

/** Firestore Timestamp, Date, or epoch ms -> ms; null when unusable. */
export function millis(value: unknown): number | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

/** Like `millis`, but also accepts ISO date strings (used where legacy docs store strings). */
export function millisOrIso(value: unknown): number | null {
  const direct = millis(value);
  if (direct !== null) return direct;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

/** Runs `task` over `items` with at most `limit` in flight. */
export async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** Calendar date key `YYYY-MM-DD` in `timeZone` (defaults to America/Los_Angeles). */
export function dateKey(date: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): string {
  return date.toLocaleDateString("en-CA", { timeZone });
}
