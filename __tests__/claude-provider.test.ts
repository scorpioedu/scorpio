/**
 * Pure mapping helpers of the Claude transport (src/lib/ai/provider-claude.ts) and the
 * provider-aware token rates and billing labels. No network.
 */
import {
  buildClaudeBody,
  buildSystem,
  clampMaxTokens,
  claudeModelName,
  classifyClaudeError,
  contentsToMessages,
  JSON_MODE_SUFFIX,
  mapStopReason,
  mapUsage,
  resolveClaudeApiKey,
  responseText,
  stripJsonFence,
} from "../src/lib/ai/provider-claude";
import Anthropic from "@anthropic-ai/sdk";
import {
  activeAiProvider,
  estimateHints,
  getActiveTokenRates,
  raiseHintCents,
} from "../functions/src/budget-policy";
import { estimateMaximumCost } from "../functions/src/metering";
import { missingEnv, requireEnvGroup } from "../src/lib/env";

const saved: Record<string, string | undefined> = {};
const ENV = ["AI_PROVIDER", "AI_MODEL"] as const;
beforeEach(() =>
  ENV.forEach((k) => {
    saved[k] = process.env[k];
    delete process.env[k];
  }),
);
afterEach(() =>
  ENV.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }),
);

describe("contentsToMessages", () => {
  it("maps model to assistant and a missing role to user", () => {
    expect(
      contentsToMessages([
        { parts: [{ text: "q1" }] },
        { role: "model", parts: [{ text: "a1" }] },
        { role: "user", parts: [{ text: "q2" }] },
      ]),
    ).toEqual([
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "q2" },
    ]);
  });

  it("joins the parts of one turn and merges consecutive same-role turns", () => {
    expect(
      contentsToMessages([
        { role: "user", parts: [{ text: "a" }, { text: "b" }] },
        { parts: [{ text: "c" }] },
        { role: "model", parts: [{ text: "x" }] },
        { role: "model", parts: [{ text: "y" }] },
        { role: "user", parts: [{ text: "z" }] },
      ]),
    ).toEqual([
      { role: "user", content: "ab\n\nc" },
      { role: "assistant", content: "x\n\ny" },
      { role: "user", content: "z" },
    ]);
  });

  it("folds leading model turns into the first user turn without losing text", () => {
    const out = contentsToMessages([
      { role: "model", parts: [{ text: "Hi, I am your notebook assistant." }] },
      { role: "model", parts: [{ text: "Ask me anything." }] },
      { role: "user", parts: [{ text: "What is torque?" }] },
      { role: "model", parts: [{ text: "A turning force." }] },
      { role: "user", parts: [{ text: "Units?" }] },
    ]);
    expect(out[0].role).toBe("user");
    expect(out.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    const first = out[0].content as string;
    expect(first).toContain("Hi, I am your notebook assistant.");
    expect(first).toContain("Ask me anything.");
    expect(first).toContain("What is torque?");
    expect(first.indexOf("Ask me anything.")).toBeLessThan(first.indexOf("What is torque?"));
  });

  it("turns a lone model turn into a user turn", () => {
    const out = contentsToMessages([{ role: "model", parts: [{ text: "only" }] }]);
    expect(out).toHaveLength(1);
    expect(out[0].role).toBe("user");
    expect(out[0].content).toContain("only");
  });

  it("drops empty turns and non-text parts", () => {
    expect(
      contentsToMessages([
        { role: "user", parts: [{ text: "" }] },
        {
          role: "user",
          parts: [{ inlineData: { mimeType: "image/png", data: "AA" } }, { text: "q" }],
        },
      ]),
    ).toEqual([{ role: "user", content: "q" }]);
  });
});

describe("JSON mode", () => {
  it("appends the JSON-only line to system, or uses it alone", () => {
    expect(buildSystem("Rules.", true)).toBe(`Rules.\n\n${JSON_MODE_SUFFIX}`);
    expect(buildSystem(undefined, true)).toBe(JSON_MODE_SUFFIX);
    expect(buildSystem("Rules.", false)).toBe("Rules.");
    expect(buildSystem(undefined, false)).toBeUndefined();
    expect(buildSystem("", false)).toBeUndefined();
  });

  it("strips one surrounding code fence", () => {
    expect(stripJsonFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripJsonFence("  ```\n[1,2]\n```  \n")).toBe("[1,2]");
    expect(stripJsonFence('```JSON\n{\n  "a": "x"\n}\n```')).toBe('{\n  "a": "x"\n}');
  });

  it("never alters a reply without a surrounding fence", () => {
    for (const t of [
      '{"a":1}',
      ' {"a":"```"} ',
      "Here:\n```json\n{}\n```",
      "```json\n{}\n``` trailing",
      "",
    ]) {
      expect(stripJsonFence(t)).toBe(t);
    }
  });
});

describe("stop reasons, usage, text and errors", () => {
  it("maps stop_reason to the Gemini finishReason names", () => {
    expect(mapStopReason("max_tokens")).toBe("MAX_TOKENS");
    expect(mapStopReason("refusal")).toBe("SAFETY");
    expect(mapStopReason("end_turn")).toBe("STOP");
    expect(mapStopReason("stop_sequence")).toBe("STOP");
    expect(mapStopReason(null)).toBe("STOP");
  });

  it("counts cached prompt tokens as input", () => {
    expect(
      mapUsage({
        input_tokens: 10,
        output_tokens: 7,
        cache_creation_input_tokens: 3,
        cache_read_input_tokens: 2,
      } as Anthropic.Usage),
    ).toEqual({ input: 15, output: 7 });
    expect(
      mapUsage({
        input_tokens: 4,
        output_tokens: 1,
        cache_creation_input_tokens: null,
        cache_read_input_tokens: null,
      } as unknown as Anthropic.Usage),
    ).toEqual({ input: 4, output: 1 });
    expect(mapUsage(undefined)).toBeNull();
  });

  it("joins only text blocks", () => {
    expect(
      responseText([
        { type: "thinking", thinking: "hidden", signature: "s" },
        { type: "text", text: "a", citations: null },
        { type: "text", text: "b", citations: null },
      ] as unknown as Anthropic.ContentBlock[]),
    ).toBe("ab");
    expect(responseText(undefined)).toBe("");
  });

  it("classifies SDK errors by type", () => {
    expect(
      classifyClaudeError(
        new Anthropic.InternalServerError(500, { secret: "body" }, "boom", new Headers()),
      ),
    ).toEqual({ kind: "status", status: 500 });
    expect(
      classifyClaudeError(new Anthropic.APIConnectionError({ message: "Connection error." })),
    ).toEqual({ kind: "connection", message: "Connection error." });
    expect(classifyClaudeError(new Anthropic.APIConnectionTimeoutError())).toMatchObject({
      kind: "connection",
    });
    expect(classifyClaudeError(new Anthropic.APIUserAbortError())).toMatchObject({
      kind: "connection",
    });
    expect(classifyClaudeError(new SyntaxError("Unexpected token < in body"))).toEqual({
      kind: "other",
      message: "SyntaxError",
    });
  });
});

describe("request body", () => {
  it("uses the clamp, the default model, disabled thinking and no sampling params", () => {
    expect(clampMaxTokens(undefined)).toBe(2048);
    expect(clampMaxTokens(99999)).toBe(8192);
    expect(clampMaxTokens(100)).toBe(100);
    const body = buildClaudeBody({
      contents: [{ parts: [{ text: "q" }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 300, topK: 3 },
    });
    expect(body).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 300,
      messages: [{ role: "user", content: "q" }],
      thinking: { type: "disabled" },
    });
  });

  it("honours AI_MODEL", () => {
    process.env.AI_MODEL = "claude-other";
    expect(claudeModelName()).toBe("claude-other");
  });

  it("reads ANTHROPIC_API_KEY first, then CLAUDE_API_KEY, and never puts a value in the error", () => {
    expect(resolveClaudeApiKey({ ANTHROPIC_API_KEY: "a", CLAUDE_API_KEY: "c" })).toBe("a");
    expect(resolveClaudeApiKey({ CLAUDE_API_KEY: "c" })).toBe("c");
    expect(() => resolveClaudeApiKey({ ANTHROPIC_API_KEY: "  " })).toThrow(
      "Set the server-only ANTHROPIC_API_KEY (or CLAUDE_API_KEY)",
    );
  });
});

describe("token rates and billing labels by provider", () => {
  const dec2026 = Date.UTC(2026, 11, 7);
  const feb2027 = Date.UTC(2027, 1, 1);

  it("keeps the Gemini schedule when AI_PROVIDER is unset or gemini", () => {
    expect(getActiveTokenRates(dec2026)).toEqual({ input: 0.000075, output: 0.000375 });
    expect(getActiveTokenRates(feb2027)).toEqual({ input: 0.00015, output: 0.00075 });
    process.env.AI_PROVIDER = "gemini";
    expect(getActiveTokenRates(dec2026)).toEqual({ input: 0.000075, output: 0.000375 });
    expect(activeAiProvider()).toEqual({
      provider: "gemini",
      vendor: "google",
      model: "gemini-3.8-flash",
    });
  });

  it("uses Claude Haiku 5.5 rates with no date step when AI_PROVIDER=claude", () => {
    process.env.AI_PROVIDER = "claude";
    expect(getActiveTokenRates(dec2026)).toEqual({ input: 0.00001, output: 0.00005 });
    expect(getActiveTokenRates(feb2027)).toEqual({ input: 0.00001, output: 0.00005 });
    expect(raiseHintCents(dec2026)).toBeCloseTo(994 * 0.00001 + 234 * 0.00005, 12);
    expect(estimateHints(100, dec2026)).toBe(
      Math.round(100 / (994 * 0.00001 + 234 * 0.00005) / 100) * 100,
    );
    expect(estimateMaximumCost(1000, 100)).toBeCloseTo((1000 + 1024) * 0.00001 + 100 * 0.00005, 12);
    expect(activeAiProvider()).toEqual({
      provider: "claude",
      vendor: "anthropic",
      model: "claude-haiku-5-5",
    });
    process.env.AI_MODEL = "claude-x";
    expect(activeAiProvider().model).toBe("claude-x");
  });
});

describe("env groups by provider", () => {
  const landing = { LANDING_ORG_ID: "o", LANDING_VISITOR_COOKIE_SECRET: "s" };

  it("default: landingChat and ai still need GEMINI_API_KEY", () => {
    expect(missingEnv("landingChat", { ...landing, ANTHROPIC_API_KEY: "k" })).toEqual([
      "GEMINI_API_KEY",
    ]);
    expect(missingEnv("ai", { ANTHROPIC_API_KEY: "k" })).toEqual(["GEMINI_API_KEY"]);
    expect(requireEnvGroup("landingChat", { ...landing, GEMINI_API_KEY: "g" })).toEqual({
      ...landing,
      GEMINI_API_KEY: "g",
    });
  });

  it("claude: a Claude-only deployment is complete", () => {
    const env = { ...landing, AI_PROVIDER: "claude", ANTHROPIC_API_KEY: "k" };
    expect(missingEnv("landingChat", env)).toEqual([]);
    expect(missingEnv("ai", env)).toEqual([]);
    expect(
      missingEnv("landingChat", { ...landing, AI_PROVIDER: "claude", CLAUDE_API_KEY: "k" }),
    ).toEqual([]);
    expect(
      missingEnv("landingChat", { ...landing, AI_PROVIDER: "claude", GEMINI_API_KEY: "g" }),
    ).toEqual(["ANTHROPIC_API_KEY"]);
  });

  it("the claude group accepts either Claude variable", () => {
    expect(missingEnv("claude", {})).toEqual(["ANTHROPIC_API_KEY"]);
    expect(missingEnv("claude", { CLAUDE_API_KEY: "c" })).toEqual([]);
    expect(requireEnvGroup("claude", { ANTHROPIC_API_KEY: "a" })).toEqual({
      ANTHROPIC_API_KEY: "a",
    });
  });
});
