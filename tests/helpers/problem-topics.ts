import type { CurriculumSet } from "../../src/data/curricula";
import positions from "../fixtures/set-topic-positions.json";

export function problemTopics(courseId: string, set: CurriculumSet): string[] {
  const key = courseId + "/" + set.key;
  const indexes = (positions as Record<string, number[]>)[key];
  if (!Array.isArray(indexes) || indexes.length !== set.draftIds.length)
    throw new Error("Missing or stale topic positions for " + key);
  return indexes.map((index) => {
    if (!Number.isInteger(index) || index < 0 || index >= set.topics.length)
      throw new Error("Invalid topic position for " + key);
    return set.topics[index];
  });
}
