import { timeOf } from "./assignment-listing";

export const DAY = 86_400_000;
export const WEEKS = 18;
export interface SubmissionActivity {
  start: number;
  end: number;
  counts: number[];
}

// UTC midnights keep the API, calendar and sample workspace aligned across DST.
export function submissionActivity(
  rows: Iterable<{ submittedAt?: unknown; status?: unknown }>,
  now: number,
): SubmissionActivity {
  const end = Math.floor(now / DAY) * DAY;
  const start = end - (((new Date(end).getUTCDay() + 6) % 7) + (WEEKS - 1) * 7) * DAY;
  const counts = Array<number>(WEEKS * 7).fill(0);
  for (const row of rows) {
    const value = timeOf(row.submittedAt);
    if (row.status === "draft" || !value || value < start || value > now) continue;
    counts[Math.floor((value - start) / DAY)]++;
  }
  return { start, end, counts };
}
