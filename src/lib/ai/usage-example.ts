import { FREE_MONTHLY_CENTS } from "../../../functions/src/budget-policy";
import type { RateRow } from "./provider-info";

export const usageProfiles = [
  { label: "Quick questions", input: 400, output: 200 },
  { label: "Guided tutoring", input: 800, output: 400 },
  { label: "Detailed feedback", input: 2000, output: 1000 },
];
export const exampleRequests = 45;

/** Display-only monthly scenario for one network. Round only when showing dollar amounts. */
export function usageExample(
  rate: Pick<RateRow, "input" | "output">,
  students: number,
  requests = exampleRequests,
  profile = usageProfiles[1],
) {
  const perStudent =
    (requests * (profile.input * rate.input + profile.output * rate.output)) / 1_000_000;
  const gross = students * perStudent;
  const credit = Math.min(gross, FREE_MONTHLY_CENTS / 100);
  return { gross, perStudent, credit, prepaid: gross - credit };
}
