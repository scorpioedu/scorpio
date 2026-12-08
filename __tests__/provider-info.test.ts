import { getActiveTokenRates, estimateHints } from "../functions/src/budget-policy";
import {
  GEMINI_STEP_MS,
  activeProviderInfo,
  estimateHintsFor,
  providerInfo,
  ratesAt,
  ratesPhrase,
  usd,
} from "../src/lib/ai/provider-info";

const ENV_KEYS = ["AI_PROVIDER", "NEXT_PUBLIC_AI_PROVIDER"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** budget-policy rates are cents per token; the copy shows dollars per 1M tokens. */
const dollarsPerMillion = (centsPerToken: number) => (centsPerToken * 1_000_000) / 100;

describe("provider-info", () => {
  it("defaults to Gemini with today's rates and the dated step on 1 Jan 2027", () => {
    const info = activeProviderInfo();
    expect(info.id).toBe("gemini");
    expect(info.company).toBe("Google");
    expect(info.model).toBe("Gemini 3.8 Flash");
    expect(info.schedule.map((r) => [r.period, usd(r.input), usd(r.output)])).toEqual([
      ["Through 31 Dec 2026", "$0.75", "$3.75"],
      ["From 1 Jan 2027", "$1.50", "$7.50"],
    ]);
    expect(GEMINI_STEP_MS).toBe(Date.UTC(2027, 0, 1));
    expect(ratesAt(info, GEMINI_STEP_MS - 1)).toEqual({ input: 0.75, output: 3.75 });
    expect(ratesAt(info, GEMINI_STEP_MS)).toEqual({ input: 1.5, output: 7.5 });
    expect(ratesPhrase(info)).toBe(
      "$0.75 per 1M input tokens and $3.75 per 1M output tokens through 31 Dec 2026, then $1.50 and $7.50 from 1 Jan 2027",
    );
  });

  it("treats gemini and unknown values as Gemini", () => {
    expect(providerInfo("gemini").id).toBe("gemini");
    expect(providerInfo("").id).toBe("gemini");
    expect(providerInfo("Claude").id).toBe("gemini");
    process.env.NEXT_PUBLIC_AI_PROVIDER = "gemini";
    expect(activeProviderInfo().id).toBe("gemini");
  });

  it("is Claude Haiku 5.5 at $0.10 / $0.50 when the public mirror says claude", () => {
    process.env.NEXT_PUBLIC_AI_PROVIDER = "claude";
    const info = activeProviderInfo();
    expect(info.id).toBe("claude");
    expect(info.company).toBe("Anthropic");
    expect(info.model).toBe("Claude Haiku 5.5");
    expect(info.schedule).toHaveLength(1);
    expect(usd(info.schedule[0].input)).toBe("$0.10");
    expect(usd(info.schedule[0].output)).toBe("$0.50");
    expect(ratesAt(info, GEMINI_STEP_MS + 1)).toEqual({ input: 0.1, output: 0.5 });
    expect(ratesPhrase(info)).toBe("$0.10 per 1M input tokens and $0.50 per 1M output tokens");
  });

  it("does not follow the server-only AI_PROVIDER in display code", () => {
    process.env.AI_PROVIDER = "claude";
    expect(activeProviderInfo().id).toBe("gemini");
    expect(providerInfo(process.env.AI_PROVIDER).id).toBe("claude");
  });

  const moments = [
    Date.UTC(2026, 10, 1),
    Date.UTC(2026, 11, 31, 23, 59, 59),
    GEMINI_STEP_MS,
    Date.UTC(2027, 0, 2),
    Date.UTC(2028, 5, 1),
  ];

  it.each(["gemini", "claude"] as const)(
    "rates agree with getActiveTokenRates for %s",
    (provider) => {
      if (provider === "claude") process.env.AI_PROVIDER = "claude";
      const info = providerInfo(provider);
      for (const at of moments) {
        const billed = getActiveTokenRates(at);
        const shown = ratesAt(info, at);
        expect(shown.input).toBeCloseTo(dollarsPerMillion(billed.input), 9);
        expect(shown.output).toBeCloseTo(dollarsPerMillion(billed.output), 9);
      }
      // Every row shown in a rates table is the rate billed at that row's sample date.
      for (const row of info.schedule) {
        const billed = getActiveTokenRates(row.sampleAt);
        expect(row.input).toBeCloseTo(dollarsPerMillion(billed.input), 9);
        expect(row.output).toBeCloseTo(dollarsPerMillion(billed.output), 9);
      }
    },
  );

  it.each(["gemini", "claude"] as const)(
    "hint estimates match estimateHints for %s",
    (provider) => {
      if (provider === "claude") process.env.AI_PROVIDER = "claude";
      const info = providerInfo(provider);
      for (const at of moments) {
        for (const cents of [0, -5, 1, 25, 100, 500, 2500, 50_000]) {
          expect(estimateHintsFor(info, cents, at)).toBe(estimateHints(cents, at));
        }
      }
    },
  );
});
