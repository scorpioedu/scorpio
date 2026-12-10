// Pure decision logic for the assignment countdown (H-002). Kept free of React so it can be unit tested.

export const GRACE_PERIOD_SECONDS = 300;

export type TimerExpiryAction = "none" | "start-grace" | "submit";

/**
 * What to do on a countdown tick.
 * - time remaining: nothing
 * - main timer hit zero and the assignment requires uploaded work: start the 5 minute grace period
 * - otherwise (main timer without work upload, or the grace period itself ran out): auto-submit
 */
export function getTimerExpiryAction(
  timeLeft: number | null,
  inGracePeriod: boolean,
  hasGraceOption: boolean,
): TimerExpiryAction {
  if (timeLeft === null || timeLeft > 0) return "none";
  if (inGracePeriod) return "submit";
  return hasGraceOption ? "start-grace" : "submit";
}

/**
 * Where a timed assignment's countdown stands when the page opens again (a reload, or coming back
 * to a saved draft), from when it was started. Past the time limit it is in the grace period when
 * the assignment has one; past that (or with none) the time left is 0, which hands the work in.
 */
export function resumeTimer(
  timeLimitMinutes: number,
  startedAtMs: number,
  nowMs: number,
  hasGraceOption: boolean,
): { timeLeft: number; inGracePeriod: boolean } {
  const elapsed = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const limit = Math.round(timeLimitMinutes * 60);
  if (elapsed < limit) return { timeLeft: limit - elapsed, inGracePeriod: false };
  if (!hasGraceOption) return { timeLeft: 0, inGracePeriod: false };
  return { timeLeft: Math.max(0, limit + GRACE_PERIOD_SECONDS - elapsed), inGracePeriod: true };
}
