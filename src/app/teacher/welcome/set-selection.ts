import type { AssignableSet } from "@/lib/assign-sets";
import { warmUpIntent } from "@/lib/warm-up-intent";

export interface UnitSet extends AssignableSet {
  apUnit: number;
}

/** Only suggest a currently published set in the chosen course. Teacher choices take priority. */
export function welcomeSetSelection(
  sets: UnitSet[],
  curriculumId: string,
  warmUpSlug: unknown,
  chosenUnit: string,
  chosenSet: string,
) {
  const intent = warmUpIntent(warmUpSlug);
  const suggested =
    intent?.curriculumId === curriculumId ? sets.find((s) => s.key === intent.setKey) : undefined;
  const unit = chosenUnit || (suggested ? String(suggested.apUnit) : "");
  const wholeUnit = sets.filter((s) => String(s.apUnit) === unit);
  const key =
    chosenSet || (String(suggested?.apUnit) === unit ? suggested?.key : wholeUnit[0]?.key) || "";
  const selected = key === "unit" ? wholeUnit : wholeUnit.filter((s) => s.key === key);
  return {
    unit,
    key,
    wholeUnit,
    selected,
    suggested,
    unavailable: intent?.curriculumId === curriculumId && !suggested,
  };
}
