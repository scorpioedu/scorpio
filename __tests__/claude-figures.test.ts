// Average hint tokens are the Claude estimate based on the 8 December 2026 measurements.
import { providerInfo, estimateHintsFor } from "@/lib/ai/provider-info";
import { raiseHintTokens, raiseHintCents, estimateHints } from "../functions/src/budget-policy";

const AT = Date.UTC(2026, 11, 8);

describe("hint mix and cost", () => {
  const saved = process.env.AI_PROVIDER;
  afterEach(() => {
    if (saved === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = saved;
  });

  it.each([undefined, "gemini", "claude"])(
    "uses the Claude mix even with AI_PROVIDER=%p",
    (value) => {
      if (value === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = value;
      expect(raiseHintTokens()).toEqual({ input: 994, output: 234 });
      expect(providerInfo("claude").hintTokens).toEqual(raiseHintTokens());
      expect(raiseHintCents(AT)).toBeCloseTo(0.02164, 5);
      expect(estimateHints(100, AT)).toBe(4600);
      expect(estimateHintsFor(providerInfo("claude"), 100, AT)).toBe(4600);
      expect(providerInfo("claude").hintCostPhrase).toBe("about a fiftieth of a cent");
    },
  );
});

describe("energy and water wording", () => {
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
