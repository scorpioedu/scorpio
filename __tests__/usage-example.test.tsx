import { renderToStaticMarkup } from "react-dom/server";
import { usageExample } from "@/lib/ai/usage-example";
import { activeProviderInfo, usd } from "@/lib/ai/provider-info";
import { FREE_MONTHLY_CENTS } from "../functions/src/budget-policy";
import CostComparisonChart from "@/components/admin/cost-comparison-chart";
import { AICostCalculator } from "@/components/admin/ai-cost-calculator";

test("monthly examples apply one network credit and no license fee", () => {
  const rate = { input: 1, output: 3 };
  expect(usageExample(rate, 100, 0)).toEqual({ gross: 0, credit: 0, prepaid: 0, perStudent: 0 });
  expect(usageExample(rate, 1, 1).prepaid).toBe(0);
  const cost = usageExample(rate, 100, 50);
  expect(cost.gross).toBeCloseTo(10);
  expect(cost.credit).toBe(FREE_MONTHLY_CENTS / 100);
  expect(cost.prepaid).toBeCloseTo(10 - cost.credit);
});
test("the comparison and calculator show the same scheduled rates and assumptions", () => {
  const comparison = renderToStaticMarkup(<CostComparisonChart />);
  const calculator = renderToStaticMarkup(<AICostCalculator />);
  for (const markup of [comparison, calculator]) {
    expect(markup).toContain("Claude Haiku 5.5");
    expect(markup).not.toMatch(/Gemini|31 Dec 2026|1 Jan 2027/);
  }
  expect(calculator).toContain(
    "$0.10 per million input tokens and $0.50 per million output tokens",
  );
  for (const rate of activeProviderInfo().schedule) {
    expect(comparison).toContain(rate.period);
    expect(calculator).toContain(rate.period);
    expect(comparison).toContain(usd(usageExample(rate, 100).gross));
    expect(calculator).toContain(usd(usageExample(rate, 150).prepaid));
  }
  expect(calculator).not.toMatch(/Platform License|2 Mo Free/);
  expect(comparison).not.toContain("Investor");
});
