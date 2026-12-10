import { GRACE_PERIOD_SECONDS, resumeTimer } from "@/lib/assignment-timer";

const MIN = 60_000;
describe("resumeTimer", () => {
  it("carries on with the time left", () => {
    expect(resumeTimer(10, 0, 4 * MIN, false)).toEqual({ timeLeft: 360, inGracePeriod: false });
  });
  it("hands in when the time ran out while away", () => {
    expect(resumeTimer(10, 0, 11 * MIN, false)).toEqual({ timeLeft: 0, inGracePeriod: false });
  });
  it("is in the grace period just after the limit when work upload is required", () => {
    expect(resumeTimer(10, 0, 11 * MIN, true)).toEqual({
      timeLeft: GRACE_PERIOD_SECONDS - 60,
      inGracePeriod: true,
    });
  });
  it("hands in once the grace period is over too", () => {
    expect(resumeTimer(10, 0, 30 * MIN, true)).toEqual({ timeLeft: 0, inGracePeriod: true });
  });
});
