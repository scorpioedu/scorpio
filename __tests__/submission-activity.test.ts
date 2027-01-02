import { DAY, submissionActivity } from "../src/lib/submission-activity";

it("aligns the calendar to UTC Mondays across the year boundary", () => {
  const end = Date.parse("2027-01-01T23:30Z");
  const { start, counts } = submissionActivity([], end);
  expect(new Date(start).toISOString()).toBe("2026-08-31T00:00:00.000Z");
  expect(counts).toHaveLength(126);
});

it("counts only dated non-drafts within the displayed period", () => {
  const now = Date.parse("2027-01-01T23:30Z");
  const { start } = submissionActivity([], now);
  const { counts } = submissionActivity(
    [
      { submittedAt: start - 1 },
      { submittedAt: start },
      { submittedAt: start + DAY },
      { submittedAt: now, status: "draft" },
      { submittedAt: now + 1 },
      {},
      { submittedAt: { seconds: now / 1000 } },
      { submittedAt: "2027-01-01T02:00Z" },
    ],
    now,
  );
  expect(counts.slice(0, 2)).toEqual([1, 1]);
  expect(counts[123]).toBe(2);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(4);
});
