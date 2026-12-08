// Figures that change with the AI provider: the average hint's tokens and cost, and the energy and
// water wording. Gemini values are today's; Claude values come from the 8 Dec 2026 measurements.
import { providerInfo, estimateHintsFor } from "@/lib/ai/provider-info";
import { raiseHintTokens, raiseHintCents, estimateHints } from "../functions/src/budget-policy";

const AT = Date.UTC(2026, 11, 8);

describe("hint mix and cost per provider", () => {
  const saved = process.env.AI_PROVIDER;
  afterEach(() => {
    if (saved === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = saved;
  });

  it("keeps the Gemini mix and cost unchanged by default", () => {
    delete process.env.AI_PROVIDER;
    expect(raiseHintTokens()).toEqual({ input: 648, output: 183 });
    expect(raiseHintCents(AT)).toBeCloseTo(648 * 0.000075 + 183 * 0.000375, 12);
    expect(estimateHints(100, AT)).toBe(853);
    expect(providerInfo("gemini").hintTokens).toEqual(raiseHintTokens());
  });

  it("uses the measured Claude mix, about a fiftieth of a cent a hint", () => {
    process.env.AI_PROVIDER = "claude";
    expect(raiseHintTokens()).toEqual({ input: 994, output: 234 });
    expect(providerInfo("claude").hintTokens).toEqual(raiseHintTokens());
    expect(raiseHintCents(AT)).toBeCloseTo(0.02164, 5);
    expect(estimateHints(100, AT)).toBe(4600);
    expect(estimateHintsFor(providerInfo("claude"), 100, AT)).toBe(4600);
    expect(providerInfo("claude").hintCostPhrase).toBe("about a fiftieth of a cent");
  });
});

describe("energy and water wording", () => {
  it("is today's wording on Gemini", () => {
    const f = providerInfo("gemini").footprint;
    expect(f.hintWh).toBe(0.2);
    expect(f.submissionWh).toBe(0.4);
    expect(f.meta).toBe("Figures are estimates based on Gemini 3.8 Flash on Google Cloud TPUs");
    expect(f.classCaution).toBe(
      "Each hint uses about 0.2 Wh of electricity and up to 0.5 mL of cooling water.",
    );
    expect(f.hintVsPaper).toContain("about 80 times");
  });

  it("names no Google hardware or Google claims on Claude, and says the figures are assumptions", () => {
    const f = providerInfo("claude").footprint;
    const all = JSON.stringify(f);
    expect(all).not.toMatch(/TPU|Gemini|Google buys|Google matches/);
    expect(f.hintWh).toBe(0.3);
    expect(f.runningModel).toMatch(/has not published/);
    expect(f.runningModel).toContain("0.30 Wh (1,080 joules)");
    // 16 Wh a sheet against 0.30 Wh a hint.
    expect(Math.round(16 / f.hintWh)).toBe(53);
    expect(f.hintVsPaper).toContain("about 50 times");
  });
});
