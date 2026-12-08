// "Track tab switching": what counts as a student leaving an assignment.

/** Shorter absences are a notification, a prompt or a slip of the finger, not leaving. */
export const MIN_LEAVE_MS = 3000;

/** Whether an absence of `awayMs` counts as leaving the assignment. */
export function isCountedLeave(awayMs: number): boolean {
  return Number.isFinite(awayMs) && awayMs >= MIN_LEAVE_MS;
}
