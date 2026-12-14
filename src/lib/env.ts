/**
 * Lazy, group-based validation of server-side environment variables (RT-22 / L-005).
 *
 * Nothing runs at import time, so `next build` (which only has dummy NEXT_PUBLIC_FIREBASE_* values)
 * is unaffected. Call `requireEnvGroup("gemini")` (etc.) at the point a feature first needs its
 * configuration. Error messages name the missing variables and never include their values.
 */
import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

/** Variables a feature needs in order to work at all. Optional tuning variables are not listed. */
const GROUPS = {
  gemini: ["GEMINI_API_KEY"],
  polar: ["POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET"],
  polarCheckout: ["POLAR_ACCESS_TOKEN", "POLAR_MONTHLY_ID", "POLAR_YEARLY_ID", "POLAR_PRODUCT_ID"],
  landingChat: ["GEMINI_API_KEY", "LANDING_ORG_ID", "LANDING_VISITOR_COOKIE_SECRET"],
  email: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"],
  claude: ["ANTHROPIC_API_KEY"],
  /** The active AI provider's key: GEMINI_API_KEY by default, the Claude key when AI_PROVIDER=claude. */
  ai: ["GEMINI_API_KEY"],
} as const;

export type EnvGroupName = keyof typeof GROUPS;
type EnvSource = Record<string, string | undefined>;

type ProviderKeyName = "GEMINI_API_KEY" | "ANTHROPIC_API_KEY" | "CLAUDE_API_KEY";
/** Groups whose provider key depends on AI_PROVIDER or accepts the CLAUDE_API_KEY alias. */
type ProviderAwareGroup = "landingChat" | "claude" | "ai";
type GroupNames<G extends EnvGroupName> = (typeof GROUPS)[G][number];
export type EnvGroupValues<G extends EnvGroupName> = G extends ProviderAwareGroup
  ? Record<Exclude<GroupNames<G>, ProviderKeyName>, string> &
      Partial<Record<ProviderKeyName, string>>
  : Record<GroupNames<G>, string>;

/** The Claude key variable to require: ANTHROPIC_API_KEY, or CLAUDE_API_KEY when only that one is set. */
function claudeKeyName(env: EnvSource): "ANTHROPIC_API_KEY" | "CLAUDE_API_KEY" {
  if (nonEmpty.safeParse(env.ANTHROPIC_API_KEY).success) return "ANTHROPIC_API_KEY";
  if (nonEmpty.safeParse(env.CLAUDE_API_KEY).success) return "CLAUDE_API_KEY";
  return "ANTHROPIC_API_KEY";
}

/**
 * Variable names a group needs in this environment. With AI_PROVIDER unset (or anything but
 * "claude") every group is exactly as listed; with AI_PROVIDER=claude the provider key of the
 * landingChat and ai groups is the Claude key, so a Claude-only deployment is not misreported.
 */
function groupNames(group: EnvGroupName, env: EnvSource): string[] {
  const names: string[] = [...GROUPS[group]];
  const claudeOn = env.AI_PROVIDER === "claude";
  if (group === "claude" || (claudeOn && (group === "landingChat" || group === "ai"))) {
    const key = claudeKeyName(env);
    return names.map((n) => (n === "GEMINI_API_KEY" || n === "ANTHROPIC_API_KEY" ? key : n));
  }
  return names;
}

export class EnvValidationError extends Error {
  readonly missing: string[];
  constructor(group: string, missing: string[]) {
    super(
      `Missing or empty environment variable(s) for "${group}": ${missing.join(", ")}. ` +
        "See .env.example for the full list of names.",
    );
    this.name = "EnvValidationError";
    this.missing = missing;
  }
}

/** Returns the validated values for the group, or throws EnvValidationError naming what is missing. */
export function requireEnvGroup<G extends EnvGroupName>(
  group: G,
  env: EnvSource = process.env,
): EnvGroupValues<G> {
  const names: readonly string[] = groupNames(group, env);
  const shape: Record<string, typeof nonEmpty> = {};
  for (const n of names) shape[n] = nonEmpty;
  const result = z.object(shape).safeParse(env);
  if (!result.success) {
    const missing = [...new Set(result.error.issues.map((i) => String(i.path[0])))];
    throw new EnvValidationError(group, missing);
  }
  return result.data as EnvGroupValues<G>;
}

/** Non-throwing variant for diagnostics: names of missing variables, [] when the group is complete. */
export function missingEnv(group: EnvGroupName, env: EnvSource = process.env): string[] {
  try {
    requireEnvGroup(group, env);
    return [];
  } catch (e) {
    if (e instanceof EnvValidationError) return e.missing;
    throw e;
  }
}
