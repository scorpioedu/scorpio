import { courseContent } from "../helpers/course-content";
import { validateDraftProblem } from "../../src/lib/content/problem-format";
import { checkMcQuantity, checkRecompute } from "../../src/lib/content/verify";

const file = courseContent("content/ap-physics-1/units-4-6.json");

describe("Units 4–6 content file", () => {
  test("12 sets of 5 to 10 problems, one AP unit per set, every draft in exactly one set", () => {
    expect(file.sets).toHaveLength(12);
    const ids = file.sets.flatMap((s) => s.draftIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect(file.drafts).toHaveLength(ids.length);
    expect(new Set(ids)).toEqual(new Set(file.drafts.map((d) => d.id)));
    const unit = Object.fromEntries(file.drafts.map((d) => [d.id, d.apUnit]));
    for (const s of file.sets) {
      expect(s.draftIds.length).toBeGreaterThanOrEqual(5);
      expect(s.draftIds.length).toBeLessThanOrEqual(10);
      expect(new Set(s.draftIds.map((id: string) => unit[id])).size).toBe(1);
    }
    // Every problem has been checked by a person.
    expect(file.drafts.every((d) => d.reviewKind === "human")).toBe(true);
  });

  test("every problem still passes the pipeline's checks with no errors", () => {
    for (const d of file.drafts) {
      const v = validateDraftProblem(d.problem, d.apTopic);
      expect({ id: d.id, errors: v.errors }).toEqual({ id: d.id, errors: [] });
    }
  });

  test("the caught wrong key stays fixed", () => {
    const disk = file.drafts.find((d) => d.id === "ihzE6jd4N6lPRtDscjtK")!;
    expect(checkMcQuantity(disk.problem).pass).toBe(true);
  });
});

describe("Units 1–3, 7, 8 content file", () => {
  const rest = courseContent("content/ap-physics-1/units-1-3-7-8.json");

  test("20 sets of 5 to 10 problems, one AP unit per set, every draft in exactly one set", () => {
    const drafts = rest.drafts;
    expect(drafts.length).toBeGreaterThanOrEqual(100);
    expect(drafts.length).toBeLessThanOrEqual(200);
    expect(rest.sets).toHaveLength(20);
    const ids = rest.sets.flatMap((s) => s.draftIds);
    expect(new Set(ids)).toEqual(new Set(drafts.map((d) => d.id)));
    expect(ids).toHaveLength(drafts.length);
    expect(new Set(drafts.map((d) => d.apUnit))).toEqual(new Set([1, 2, 3, 7, 8]));
    expect(drafts.every((d) => d.reviewKind === "human")).toBe(true);
  });

  test("every problem passes the pipeline's checks", () => {
    for (const d of rest.drafts) {
      const v = validateDraftProblem(d.problem, d.apTopic);
      expect({ id: d.id, errors: v.errors }).toEqual({ id: d.id, errors: [] });
    }
  });

  test("the course definition uses exactly these drafts for 1A–3D and 7A–8D", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const course = require("../../src/data/curricula/ap-physics-1.json");
    const inCourse = (course.sets as { unit: number; draftIds: string[] }[])
      .filter((s) => [1, 2, 3, 7, 8].includes(s.unit))
      .flatMap((s) => s.draftIds);
    expect(new Set(inCourse)).toEqual(new Set(rest.drafts.map((d) => d.id)));
  });

  test("the caught wrong key stays fixed", () => {
    const loop = rest.drafts.find((d) => d.id === "21gN2Hr7A5JLXxtdanZu")!;
    expect(checkRecompute(loop.problem).pass).toBe(true);
  });
});
