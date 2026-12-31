import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { activeProviderInfo } from "../src/lib/ai/provider-info";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { publicAiProvider } = require("../src/lib/ai/provider-env.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { prepareFirebaseAi } = require("../tools/prepare-firebase-ai.cjs");
const read = (name: string) => readFileSync(join(__dirname, "..", name), "utf8");
const production = {
  VERCEL_ENV: "production",
  AI_PROVIDER: "claude",
  ANTHROPIC_API_KEY: "test-only",
};

describe("Anthropic release checks", () => {
  test("only the public name is returned and the build checks configuration", () => {
    expect(publicAiProvider(production)).toBe("claude");
    expect(publicAiProvider({})).toBe("claude");
    expect(activeProviderInfo().company).toBe("Anthropic");
    expect(read("next.config.mjs")).toContain("providerEnv.publicAiProvider(process.env)");
  });

  test.each([
    { AI_PROVIDER: undefined },
    { AI_PROVIDER: "" },
    { AI_PROVIDER: "gemini" },
    { AI_PROVIDER: "Claude" },
    { NEXT_PUBLIC_AI_PROVIDER: "gemini" },
    { AI_MODEL: "other" },
    { ANTHROPIC_API_KEY: " " },
  ])("blocks an invalid production deployment %j", (change) => {
    const check = () => publicAiProvider({ ...production, ...change });
    expect(check).toThrow();
    expect(check).not.toThrow(/test-only/);
  });

  test("Firebase predeploy prepares a clean project without copying any secret", () => {
    expect(JSON.parse(read("firebase.json")).functions[0].predeploy[0]).toBe(
      "node tools/prepare-firebase-ai.cjs",
    );
    const dir = mkdtempSync(join(tmpdir(), "scorpio-provider-"));
    try {
      const file = join(dir, ".env.demo-scorpio");
      prepareFirebaseAi(dir, "demo-scorpio");
      expect(readFileSync(file, "utf8")).toBe("AI_PROVIDER=claude\n");
      prepareFirebaseAi(dir, "demo-scorpio");
      for (const value of [
        "AI_PROVIDER=gemini",
        "OTHER=value",
        "AI_PROVIDER=claude\nAI_MODEL=other",
        "ANTHROPIC_API_KEY=private",
      ]) {
        writeFileSync(file, value);
        expect(() => prepareFirebaseAi(dir, "demo-scorpio")).toThrow();
        expect(readFileSync(file, "utf8")).toBe(value);
      }
      writeFileSync(file, "AI_PROVIDER=claude\n");
      writeFileSync(join(dir, ".env"), "AI_PROVIDER=gemini");
      expect(() => prepareFirebaseAi(dir, "demo-scorpio")).toThrow();
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  test("both grading triggers bind the Anthropic secret and neither runtime includes a Google model client", () => {
    const fn = read("functions/src/grading.ts");
    expect(fn).toContain('defineSecret("ANTHROPIC_API_KEY")');
    expect(fn.match(/secrets: \[anthropicApiKey\]/g)).toHaveLength(2);
    expect(read("functions/package.json")).not.toContain("@google/genai");
    for (const source of [
      fn,
      read("src/lib/ai/config.ts"),
      read("src/lib/firebase.ts"),
      read("tools/grading-eval/run-eval.ts"),
    ]) {
      expect(source).not.toMatch(
        /firebase\/ai|@google\/genai|generativelanguage\.googleapis|GEMINI_API_KEY|GoogleGenAI/,
      );
    }
  });
});
