import { MIN_LEAVE_MS, isCountedLeave } from "./leave-detection";

describe("isCountedLeave", () => {
  it("ignores a moment away, such as a notification or a prompt", () => {
    expect(isCountedLeave(0)).toBe(false);
    expect(isCountedLeave(400)).toBe(false);
    expect(isCountedLeave(MIN_LEAVE_MS - 1)).toBe(false);
  });

  it("counts a real absence", () => {
    expect(isCountedLeave(MIN_LEAVE_MS)).toBe(true);
    expect(isCountedLeave(60_000)).toBe(true);
  });

  it("never counts a broken clock reading", () => {
    expect(isCountedLeave(Number.NaN)).toBe(false);
    expect(isCountedLeave(-5)).toBe(false);
  });
});
