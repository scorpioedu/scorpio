import fs from "node:fs";
import path from "node:path";
import { CURRICULA, displayTitle, getCurriculum } from "../../src/data/curricula";
import { courseContent } from "../helpers/course-content";
import positions from "../fixtures/set-topic-positions.json";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const tool = require("../../tools/curriculum-profile.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { topicPositions } = require("../../tools/set-topic-positions.cjs");

const ap = getCurriculum("ap-physics-1")!;
const units46 = courseContent("content/ap-physics-1/units-4-6.json");

test("the full course: 32 sets, 4 per unit, 1A-8D; 4A-6D round-trip to the Units 4-6 titles", () => {
  const keys = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((u) => ["A", "B", "C", "D"].map((l) => `${u}${l}`));
  expect(ap.sets.map((s) => s.key)).toEqual(keys);
  expect(ap.sets.every((s) => s.draftIds.length >= 5 && s.draftIds.length <= 10)).toBe(true);
  const mid = ap.sets.filter((s) => s.unit >= 4 && s.unit <= 6);
  expect(mid.map((s) => displayTitle(s))).toEqual(units46.sets.map((s) => s.title));
  mid.forEach((s, i) => {
    expect(s.draftIds).toEqual(units46.sets[i].draftIds);
    expect(s.topics).toEqual(units46.sets[i].topics);
  });
});

test("the committed profiles and topic positions match the content files, for every course", () => {
  for (const { id } of CURRICULA) {
    const fresh = tool.buildProfile(getCurriculum(id), tool.loadDrafts(id));
    const committed = JSON.parse(
      fs.readFileSync(path.join(__dirname, `../../src/data/curricula/profiles/${id}.json`), "utf8"),
    );
    expect([id, committed]).toEqual([id, fresh]);
  }
  expect(topicPositions()).toEqual(positions);
});
