/**
 * Shared provider disclosures for the web app and automatic grade drafts. Both use Claude only.
 * __tests__/provider-info.test.ts checks these rates against functions/src/budget-policy.ts.
 */
export type AiProviderId = "claude";

export interface RateRow {
  /** Label for a rates table. */
  period: string;
  /** Dollars per 1M tokens. */
  input: number;
  output: number;
  /** A date inside this period, for estimates that depend on the rate. */
  sampleAt: number;
}

export interface ProviderInfo {
  id: AiProviderId;
  /** Company that processes AI text and charges Scorpio for it. */
  company: string;
  /** Who the usage bill comes from, in pass-through billing copy. */
  billedBy: string;
  /** The provider's API as named in billing copy. */
  apiName: string;
  /** Model name as shown to people. */
  model: string;
  /** Rate periods in date order; a single row means no dated step. */
  schedule: RateRow[];
  /** What an average Raise hint costs, in words (the hint mix below at the current rate). */
  hintCostPhrase: string;
  /** Tokens in an average Raise hint; must agree with raiseHintTokens in budget-policy.ts. */
  hintTokens: { input: number; output: number };
  /** Energy and water wording for the sustainability page and the class Raise caution. */
  footprint: Footprint;
}

/**
 * Energy and water estimates for Claude (sources in docs/claude-migration-plan.md).
 */
export interface Footprint {
  /** Calculator constants, in watt-hours. */
  hintWh: number;
  submissionWh: number;
  /** Line under the page title. */
  meta: string;
  runningModel: string;
  cooling: string;
  powering: string;
  scope2: string;
  todayInUse: string;
  providerGoal: { term: string; description: string };
  /** "One Scorpio hint" in the paper comparison. */
  hintVsPaper: string;
  useLess: { term: string; description: string };
  faqWater: string;
  faqCleanEnergy: string;
  /** First paragraph of the district disclosure text. */
  disclosure: string;
  /** The environmental line teachers see before turning Raise on. */
  classCaution: string;
  /** Opening line of the Raise impact notice. */
  impactNotice: string;
}

const INFO: ProviderInfo = {
  id: "claude",
  company: "Anthropic",
  billedBy: "Anthropic",
  apiName: "Claude API",
  model: "Claude Haiku 5.5",
  hintCostPhrase: "about a fiftieth of a cent",
  hintTokens: { input: 994, output: 234 },
  footprint: {
    hintWh: 0.3,
    submissionWh: 0.6,
    meta: "Figures are estimates. Anthropic has not published energy or water figures per request for Claude Haiku 5.5",
    runningModel:
      "Scorpio keeps hints short. Anthropic has not published how much energy a Claude request uses, and independent estimates for its small models range from about 0.02 Wh to about 1 Wh. The calculator uses 0.30 Wh (1,080 joules) per hint as a cautious assumption. Shorter replies give the model fewer tokens to generate.",
    cooling:
      "Anthropic does not publish water use per request. At the on-site rate one independent study uses for Amazon data centers (0.18 L per kWh), a hint would use about 0.05 mL, so we estimate under 0.1 mL of cooling water per hint. Actual use varies by data center and cooling system.",
    powering:
      "Claude runs mainly in Amazon and Google data centers. Anthropic has also announced Microsoft capacity and data centers of its own. It has not published a renewable energy figure for them. Data centers draw from their local grids throughout the day, and some of that electricity can come from fossil fuels.",
    scope2:
      "Anthropic has not published a renewable energy figure. The local grid mix changes by hour.",
    todayInUse:
      "Shorter hints. We limit how much text each hint generates and use Claude Haiku 5.5, Anthropic's small, fast model.",
    providerGoal: {
      term: "Anthropic's commitment (2026)",
      description:
        "New power: Anthropic says it will work to bring new power generation online to match its data centers' electricity needs. It also says much of that new power is natural gas.",
    },
    hintVsPaper:
      "About 0.30 Wh and under 0.1 mL of water. Making one sheet takes about 50 times the energy of generating one hint.",
    useLess: {
      term: "A small model",
      description:
        "Hints run on Claude Haiku 5.5, Anthropic's small, fast model, with extended thinking turned off.",
    },
    faqWater:
      "Anthropic does not publish water use per request. We use under 0.1 mL of cooling water per hint as an estimate, from 0.30 Wh per hint and an independent study's on-site rate for Amazon data centers. Generating the electricity uses more water elsewhere. The amount varies with the data center, its cooling system, and the work each request takes.",
    faqCleanEnergy:
      "Anthropic has not said. It has not published a renewable energy figure for the data centers that run Claude. At any given hour, a data center draws power from its local grid, which can include natural gas or coal.",
    disclosure:
      "Scorpio runs its hints on Anthropic's Claude Haiku 5.5 and keeps hints short to limit the amount of text the model generates. Anthropic has not published energy or water figures per request, so Scorpio's figures are estimates. The local grid mix varies by hour, and manufacturing the hardware produces emissions.",
    classCaution:
      "Each hint uses an estimated 0.3 Wh of electricity and a little cooling water. Anthropic has not published its own figures.",
    impactNotice:
      "Every hint Raise writes runs on a data center: an estimated 0.3 Wh of electricity and a little cooling water.",
  },
  schedule: [{ period: "Current rate", input: 0.1, output: 0.5, sampleAt: Date.UTC(2026, 10, 1) }],
};

/** The optional argument keeps older callers compatible. It never selects another provider. */
export const providerInfo: (provider?: string | null) => ProviderInfo = () => INFO;

export function activeProviderInfo(): ProviderInfo {
  return INFO;
}

export function ratesPhrase(info: ProviderInfo): string {
  const { input, output } = ratesAt(info);
  return `${usd(input)} per 1M input tokens and ${usd(output)} per 1M output tokens`;
}

/** Current prices in dollars per million tokens, with no scheduled change. */
export const ratesAt: (info: ProviderInfo, now?: number) => { input: number; output: number } = (
  info,
) => ({ input: info.schedule[0].input, output: info.schedule[0].output });

export function usd(dollars: number): string {
  return `$${dollars.toFixed(2)}`;
}

/** The same average hint as raiseHintCents in budget-policy.ts. */
function hintCents(info: ProviderInfo, now: number): number {
  const r = ratesAt(info, now);
  // Cents per token, computed per rate so the arithmetic matches budget-policy.ts exactly.
  const t = info.hintTokens;
  return t.input * ((r.input * 100) / 1_000_000) + t.output * ((r.output * 100) / 1_000_000);
}

/** Rough number of Raise hints a balance buys; same rounding as estimateHints in budget-policy.ts. */
export function estimateHintsFor(
  info: ProviderInfo,
  cents: number,
  now: number = Date.now(),
): number {
  if (!(cents > 0)) return 0;
  const n = cents / hintCents(info, now);
  return n >= 1000 ? Math.round(n / 100) * 100 : Math.floor(n);
}
