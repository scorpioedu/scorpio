import { Check } from "lucide-react";
import { freeMonthly, minimumTopUp } from "@/lib/public-pricing";
import { activeProviderInfo, estimateHintsFor, usd } from "@/lib/ai/provider-info";
export { freeMonthly } from "@/lib/public-pricing";

/*
 * Scorpio's pricing, shown on the home page and on /pricing from this one file so the two never
 * disagree: free for every teacher, AI paid from a prepaid balance at the provider's exact cost.
 * Hint counts come from the same estimate the app uses (functions/src/budget-policy.ts).
 * The provider, model and rates come from src/lib/ai/provider-info.ts.
 */

const provider = activeProviderInfo();

/** The active model's text rates, dollars per 1M tokens (Gemini's introductory rate ends 31 Dec 2026). */
export const aiRates = provider.schedule.map((r) => ({
  period: r.period,
  input: usd(r.input),
  output: usd(r.output),
  at: r.sampleAt,
  hintsPerDollar: Math.round(estimateHintsFor(provider, 100, r.sampleAt) / 50) * 50,
}));

/** Model name for the rates table caption. */
export const aiModelName = provider.model;

/** Company that charges Scorpio for AI, for pricing copy. */
export const aiCompany = provider.company;

/** What an average Raise hint costs, in words. */
export const aiHintCost = provider.hintCostPhrase;

const cards = [
  {
    name: "Teaching tools",
    price: "$0",
    detail: "No card or per-student fees",
    includes: [
      "All four AP Physics courses",
      "Problem sets and automatic grading",
      "Class misconception reports",
    ],
  },
  {
    name: "Optional AI",
    price: freeMonthly,
    detail: "in monthly credit per network",
    includes: [
      "AI hints and drafting tools",
      `Top up from ${minimumTopUp} at provider cost`,
      "Paid credit never expires",
    ],
  },
];

export function PlanCards() {
  return (
    <ul role="list" className="grid list-none gap-3.5 md:grid-cols-2">
      {cards.map((p) => (
        <li
          key={p.name}
          className="flex flex-col rounded-[21px] border bg-card px-5 py-6 lg:px-8 lg:py-8"
        >
          <h2 className="text-xl font-medium tracking-tight">{p.name}</h2>
          <p className="mt-3.5 flex flex-1 items-baseline gap-3 pb-5 lg:mt-4 lg:pb-6">
            <span className="text-4xl font-medium tracking-[-0.05em] lg:text-[42px]">
              {p.price}
            </span>
            <span className="text-[15px] leading-snug text-muted-foreground lg:text-base">
              {p.detail}
            </span>
          </p>
          <ul
            role="list"
            className="grid list-none gap-3 border-t border-border pt-5 text-[15px] lg:text-base"
          >
            {p.includes.map((f) => (
              <li key={f} className="flex items-start gap-3">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-accent-foreground" />
                {f}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
