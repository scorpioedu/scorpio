import { apUnits } from "../../src/data/ap";
import { CURRICULA, getCurriculum } from "../../src/data/curricula";
import { CONTENT_FILES } from "../../src/data/curricula/content-files";
import { validateDraftProblem } from "../../src/lib/content/problem-format";
import { misconceptionTag, misconceptionUnits } from "../../functions/src/misconceptions";
import { courseContent } from "../helpers/course-content";

describe("reviewed content of every course", () => {
  const load = (id: string) =>
    new Map(
      (CONTENT_FILES[id] ?? []).flatMap((file) =>
        courseContent(file).drafts.map((draft) => [draft.id, draft] as const),
      ),
    );

  test("every course lists its content files, and they hold every problem of every set", () => {
    expect(Object.keys(CONTENT_FILES)).toEqual(CURRICULA.map((c) => c.id));
    for (const c of CURRICULA) {
      const drafts = load(c.id);
      const ids = c.sets.flatMap((s) => s.draftIds);
      expect([c.id, ids.filter((id) => !drafts.has(id))]).toEqual([c.id, []]);
      // Nothing in the files that no set uses.
      expect([c.id, drafts.size]).toEqual([c.id, ids.length]);
    }
  });

  test("the newest course has its content: one file with every set's ten problems", () => {
    expect(CONTENT_FILES["ap-physics-c-em"]).toEqual(["content/ap-physics-c-em/units-8-13.json"]);
    expect(load("ap-physics-c-em").size).toBe(240);
  });

  test("each problem belongs to its set's course, unit and topics, passes validation there and has been checked by a person", () => {
    for (const id of ["ap-physics-2", "ap-physics-c-mech"]) {
      const c = getCurriculum(id)!;
      const drafts = load(id);
      for (const set of c.sets)
        for (const draftId of set.draftIds) {
          const d = drafts.get(draftId)!;
          const where = `${id} ${set.key} ${draftId}`;
          expect([where, d.course]).toEqual([where, c.apCourse]);
          expect([where, d.apUnit]).toEqual([where, set.unit]);
          expect([where, set.topics.includes(d.apTopic)]).toEqual([where, true]);
          // Every problem has been checked by a person.
          expect([where, d.reviewKind]).toEqual([where, "human"]);
          expect([
            where,
            /still needs to check|AI review|AI-written/.test(d.reviewNote ?? ""),
          ]).toEqual([where, false]);
          const v = validateDraftProblem(d.problem, d.apTopic, c.apCourse);
          expect([where, v.errors]).toEqual([where, []]);
          // Students see the text as written: no LaTeX commands.
          expect([
            where,
            /\\[a-zA-Z]+/.test([d.problem.text, ...(d.problem.options ?? [])].join(" ")),
          ]).toEqual([where, false]);
          // Every distractor tag is one of the course's tags for this unit (or an any-unit one).
          for (const x of d.problem.distractors) {
            const units = misconceptionUnits(misconceptionTag(x.misconception)!, c.apCourse);
            expect([
              where,
              x.misconception,
              units !== null && (!units.length || units.includes(set.unit)),
            ]).toEqual([where, x.misconception, true]);
          }
        }
    }
  });

  test("every topic of the two courses has at least one problem", () => {
    for (const id of ["ap-physics-2", "ap-physics-c-mech"]) {
      const c = getCurriculum(id)!;
      const drafts = load(id);
      const used = new Set(c.sets.flatMap((s) => s.draftIds.map((d) => drafts.get(d)!.apTopic)));
      const all = apUnits(c.apCourse).flatMap((u) => u.topics.map((t) => t.id));
      expect([id, all.filter((t) => !used.has(t))]).toEqual([id, []]);
    }
  });
});
