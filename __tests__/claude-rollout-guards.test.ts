// Review fixes for the Claude rollout: the public wording mirror always follows AI_PROVIDER, and the
// plan creates the Anthropic secret before the first functions deploy of the code that declares it.
import { readFileSync } from "fs";
import { join } from "path";
import { activeProviderInfo } from "../src/lib/ai/provider-info";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { publicAiProvider } = require("../src/lib/ai/provider-env.cjs") as {
  publicAiProvider: (env: Record<string, string | undefined>) => "claude" | "gemini";
};

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("NEXT_PUBLIC_AI_PROVIDER is derived from AI_PROVIDER", () => {
  it("is gemini when AI_PROVIDER is unset, empty, gemini or anything but claude", () => {
    expect(publicAiProvider({})).toBe("gemini");
    expect(publicAiProvider({ AI_PROVIDER: "" })).toBe("gemini");
    expect(publicAiProvider({ AI_PROVIDER: "gemini" })).toBe("gemini");
    expect(publicAiProvider({ AI_PROVIDER: "Claude" })).toBe("gemini");
  });

  it("is claude when AI_PROVIDER is claude, so the wording flips with the transport", () => {
    expect(publicAiProvider({ AI_PROVIDER: "claude" })).toBe("claude");
  });

  it("accepts a hand-set mirror only when it agrees", () => {
    expect(publicAiProvider({ AI_PROVIDER: "claude", NEXT_PUBLIC_AI_PROVIDER: "claude" })).toBe(
      "claude",
    );
    expect(publicAiProvider({ NEXT_PUBLIC_AI_PROVIDER: "gemini" })).toBe("gemini");
    expect(publicAiProvider({ AI_PROVIDER: "claude", NEXT_PUBLIC_AI_PROVIDER: "" })).toBe("claude");
  });

  it("fails the build when the mirror disagrees in either direction", () => {
    // Claude transport with Google wording on the privacy page and consent disclosure.
    expect(() =>
      publicAiProvider({ AI_PROVIDER: "claude", NEXT_PUBLIC_AI_PROVIDER: "gemini" }),
    ).toThrow(/disagrees with AI_PROVIDER/);
    // Rolled back to Gemini with the mirror left on: the site would name Anthropic.
    expect(() => publicAiProvider({ NEXT_PUBLIC_AI_PROVIDER: "claude" })).toThrow(
      /disagrees with AI_PROVIDER/,
    );
  });

  it("next.config.mjs bakes the derived value into the bundle", () => {
    const config = read("next.config.mjs");
    expect(config).toMatch(/import providerEnv from "\.\/src\/lib\/ai\/provider-env\.cjs";/);
    expect(config).toMatch(
      /env:\s*\{\s*NEXT_PUBLIC_AI_PROVIDER:\s*providerEnv\.publicAiProvider\(process\.env\)\s*\}/,
    );
  });

  it("the derived value drives the wording the same way activeProviderInfo reads it", () => {
    const saved = process.env.NEXT_PUBLIC_AI_PROVIDER;
    try {
      process.env.NEXT_PUBLIC_AI_PROVIDER = publicAiProvider({ AI_PROVIDER: "claude" });
      expect(activeProviderInfo().company).toBe("Anthropic");
      process.env.NEXT_PUBLIC_AI_PROVIDER = publicAiProvider({});
      expect(activeProviderInfo().company).toBe("Google");
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_AI_PROVIDER;
      else process.env.NEXT_PUBLIC_AI_PROVIDER = saved;
    }
  });
});

describe("rollout order in docs/claude-migration-plan.md", () => {
  const plan = read("docs/claude-migration-plan.md");
  const rollout = plan.slice(plan.indexOf("## Rollout"), plan.indexOf("## Not in this change"));
  const steps = rollout.split(/\n(?=\d+\. )/).filter((s) => /^\d+\. /.test(s));

  it("creates the ANTHROPIC_API_KEY Firebase secret in a step before any deploy", () => {
    const secretStep = steps.findIndex((s) => /functions:secrets:set ANTHROPIC_API_KEY/.test(s));
    const firstDeploy = steps.findIndex(
      (s) => /\bdeploy\b/i.test(s) && !/functions:secrets:set/.test(s),
    );
    expect(secretStep).toBeGreaterThanOrEqual(0);
    expect(firstDeploy).toBeGreaterThan(secretStep);
  });

  it("the grading triggers still declare the secret the plan tells operators to create", () => {
    const grading = read("functions/src/grading.ts");
    expect(grading).toMatch(/defineSecret\("ANTHROPIC_API_KEY"\)/);
  });

  it("flips and rolls back the switch in both Vercel and functions, and never hand-sets the mirror", () => {
    const flip = steps.find((s) => /AI_PROVIDER=claude/.test(s)) ?? "";
    expect(flip).toMatch(/Vercel/);
    expect(flip).toMatch(/functions\/\.env\.scorpio-srs/);
    expect(rollout).toMatch(/Do not set `NEXT_PUBLIC_AI_PROVIDER`/);
    expect(steps.find((s) => /Roll back/.test(s))).toMatch(/both/);
  });

  it(".env.example documents AI_PROVIDER and warns not to set the public mirror", () => {
    const example = read(".env.example");
    expect(example).toMatch(/AI_PROVIDER=/);
    expect(example).toMatch(/Do NOT set NEXT_PUBLIC_AI_PROVIDER/);
  });
});
