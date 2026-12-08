/**
 * AI_PROVIDER=claude through src/lib/ai/config.ts: the shared request assembly, PII scrubbing and
 * budget path with the Claude transport. global.fetch is mocked with Messages API shaped replies;
 * metering and firebase-admin are mocked as in cov2-lib-ai-config.test.ts.
 */
const mockReserve = jest.fn();
const mockSettle = jest.fn();
jest.mock("../src/lib/firebase-admin", () => ({ adminDb: { kind: "db" } }));
jest.mock("../functions/src/metering", () => ({
  reserveBudget: (...a: unknown[]) => mockReserve(...a),
  settleBudget: (...a: unknown[]) => mockSettle(...a),
  estimateMaximumCost: jest.fn(() => 42),
}));

import { model } from "../src/lib/ai/config";
import { billingContext } from "../src/lib/billing-context";
import { AiProviderError } from "../src/lib/ai/errors";

const ENV = [
  "AI_PROVIDER",
  "AI_MODEL",
  "ANTHROPIC_API_KEY",
  "CLAUDE_API_KEY",
  "GEMINI_API_KEY",
  "NEXT_PUBLIC_APP_URL",
] as const;
const saved: Record<string, string | undefined> = {};
let fetchSpy: jest.SpyInstance;

const claudeReply = (over: Record<string, unknown> = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [
    { type: "text", text: "Hello " },
    { type: "text", text: "there" },
  ],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: {
    input_tokens: 11,
    output_tokens: 7,
    cache_creation_input_tokens: 2,
    cache_read_input_tokens: 3,
  },
  ...over,
});
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false" },
  });

beforeEach(() => {
  mockReserve.mockReset().mockResolvedValue("res-1");
  mockSettle.mockReset().mockResolvedValue(undefined);
  ENV.forEach((k) => {
    saved[k] = process.env[k];
    delete process.env[k];
  });
  process.env.AI_PROVIDER = "claude";
  process.env.ANTHROPIC_API_KEY = "test-claude-key-not-real";
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  fetchSpy = jest
    .spyOn(global, "fetch")
    .mockImplementation(async () => jsonResponse(claudeReply()));
});
afterEach(() => {
  ENV.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  });
  jest.restoreAllMocks();
});

const inOrg = <T>(
  fn: () => Promise<T>,
  extra: Partial<{ type: string; userId: string; scrubNames: string[] }> = {},
) => billingContext.run({ type: "grading", organizationId: "org1", userId: "u1", ...extra }, fn);
const asResearch = <T>(fn: () => Promise<T>) =>
  billingContext.run({ type: "research", organizationId: "" }, fn);
const callUrl = (i = 0) =>
  String(
    fetchSpy.mock.calls[i][0] instanceof Request
      ? (fetchSpy.mock.calls[i][0] as Request).url
      : fetchSpy.mock.calls[i][0],
  );
const rawBody = (i = 0) => {
  const init = fetchSpy.mock.calls[i][1] as { body?: unknown } | undefined;
  return String(init?.body);
};
const body = (i = 0) => JSON.parse(rawBody(i));
const headerOf = (name: string, i = 0) =>
  new Headers((fetchSpy.mock.calls[i][1] as { headers?: HeadersInit }).headers).get(name);
/** The SDK sends the key as x-api-key or as a Bearer authorization header, depending on version. */
const sentKey = (i = 0) =>
  headerOf("x-api-key", i) ?? headerOf("authorization", i)?.replace(/^Bearer /, "") ?? null;

describe("request", () => {
  it("posts to the Messages API with model, system, messages, max_tokens and thinking disabled only", async () => {
    await asResearch(() =>
      model.generateContent({
        systemInstruction: "Be strict.",
        contents: [{ role: "user", parts: [{ text: "q" }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 300, topP: 0.5 },
        safetySettings: [{ category: "X", threshold: "Y" }],
      }),
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(callUrl()).toBe("https://api.anthropic.com/v1/messages");
    expect(body()).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 300,
      system: "Be strict.",
      messages: [{ role: "user", content: "q" }],
      thinking: { type: "disabled" },
    });
    for (const k of [
      "temperature",
      "top_p",
      "top_k",
      "safetySettings",
      "generationConfig",
      "contents",
    ])
      expect(rawBody()).not.toContain(`"${k}"`);
    expect(sentKey()).toBe("test-claude-key-not-real");
  });

  it("applies the shared output clamp and default", async () => {
    await asResearch(() => model.generateContent("x"));
    expect(body().max_tokens).toBe(2048);
    expect("system" in body()).toBe(false);
    fetchSpy.mockClear();
    await asResearch(() =>
      model.generateContent({ contents: ["x"], generationConfig: { maxOutputTokens: 99999 } }),
    );
    expect(body().max_tokens).toBe(8192);
  });

  it("uses AI_MODEL and falls back to CLAUDE_API_KEY", async () => {
    process.env.AI_MODEL = "claude-test-model";
    delete process.env.ANTHROPIC_API_KEY;
    process.env.CLAUDE_API_KEY = "alias-key-not-real";
    await asResearch(() => model.generateContent("x"));
    expect(body().model).toBe("claude-test-model");
    expect(sentKey()).toBe("alias-key-not-real");
  });

  it("never contacts Gemini, even with a Gemini key present", async () => {
    process.env.GEMINI_API_KEY = "gem-key-not-real";
    await asResearch(() => model.generateContent("x"));
    expect(callUrl()).not.toContain("generativelanguage");
    expect(rawBody()).not.toContain("gem-key-not-real");
  });
});

describe("PII scrubbing", () => {
  const MAIL = "kid@school.edu";
  it("removes an email and a supplied student name from messages and system", async () => {
    await inOrg(
      () =>
        model.generateContent({
          systemInstruction: `Student Jordan Rivera (${MAIL}) asked this.`,
          contents: [{ role: "user", parts: [{ text: `I am Jordan Rivera, mail me at ${MAIL}` }] }],
        }),
      { scrubNames: ["Jordan Rivera"] },
    );
    const raw = rawBody();
    expect(raw).not.toContain(MAIL);
    expect(raw).not.toContain("Jordan");
    expect(raw).not.toContain("Rivera");
    expect(body().system).toContain("[EMAIL]");
    expect(body().messages[0].content).toContain("[EMAIL]");
  });
});

describe("roles and chat", () => {
  it("maps and merges roles for generateContent", async () => {
    await asResearch(() =>
      model.generateContent({
        contents: [
          { role: "user", parts: [{ text: "a" }] },
          { role: "user", parts: [{ text: "b" }] },
          { role: "model", parts: [{ text: "c" }] },
          { parts: [{ text: "d" }] },
        ],
      }),
    );
    expect(body().messages).toEqual([
      { role: "user", content: "a\n\nb" },
      { role: "assistant", content: "c" },
      { role: "user", content: "d" },
    ]);
  });

  it("startChat works with a history that begins with a model turn", async () => {
    const chat = model.startChat({
      history: [
        { role: "model", parts: [{ text: "Hi! I can help with your notebook." }] },
        { role: "user", parts: [{ text: "What is work?" }] },
        { role: "model", parts: [{ text: "Force times displacement." }] },
      ],
    });
    const res = await asResearch(() => chat.sendMessage("And power?"));
    expect((await res.response).text()).toBe("Hello there");
    const msgs = body().messages;
    expect(msgs.map((m: { role: string }) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(msgs[0].content).toContain("Hi! I can help with your notebook.");
    expect(msgs[0].content).toContain("What is work?");
    expect(msgs[2].content).toBe("And power?");
    const history = await chat.getHistory();
    expect(history.slice(-2)).toEqual([
      { role: "user", parts: [{ text: "And power?" }] },
      { role: "model", parts: [{ text: "Hello there" }] },
    ]);
    fetchSpy.mockClear();
    await asResearch(() => chat.sendMessage("Thanks"));
    expect(body().messages.map((m: { role: string }) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
      "user",
    ]);
  });
});

describe("JSON mode", () => {
  it("adds the JSON-only line to system and strips a surrounding fence", async () => {
    fetchSpy.mockImplementation(async () =>
      jsonResponse(claudeReply({ content: [{ type: "text", text: '```json\n{"score":3}\n```' }] })),
    );
    const res = await asResearch(() =>
      model.generateContent({
        systemInstruction: "Grade it.",
        contents: ["x"],
        generationConfig: { responseMimeType: "application/json" },
      }),
    );
    expect(body().system).toMatch(/^Grade it\.\n\n.*JSON only/);
    expect(rawBody()).not.toContain("responseMimeType");
    expect(JSON.parse((await res.response).text())).toEqual({ score: 3 });
  });

  it("leaves an unfenced reply as it is, and does not touch non-JSON replies", async () => {
    fetchSpy.mockImplementation(async () =>
      jsonResponse(claudeReply({ content: [{ type: "text", text: ' {"a":1} ' }] })),
    );
    const r1 = await asResearch(() =>
      model.generateContent({
        contents: ["x"],
        generationConfig: { responseMimeType: "application/json" },
      }),
    );
    expect((await r1.response).text()).toBe(' {"a":1} ');
    fetchSpy.mockImplementation(async () =>
      jsonResponse(claudeReply({ content: [{ type: "text", text: "```\ncode\n```" }] })),
    );
    const r2 = await asResearch(() => model.generateContent("x"));
    expect((await r2.response).text()).toBe("```\ncode\n```");
    expect(body(1).system).toBeUndefined();
  });
});

describe("response and settlement", () => {
  it("returns the Gemini-shaped response and settles mapped usage", async () => {
    const res = await inOrg(() => model.generateContent("x"));
    const r = await res.response;
    expect(r.text()).toBe("Hello there");
    expect(r.usageMetadata).toEqual({
      promptTokenCount: 16,
      candidatesTokenCount: 7,
      thoughtsTokenCount: 0,
      totalTokenCount: 23,
    });
    expect(r.candidates[0].finishReason).toBe("STOP");
    expect(r.candidates[0].content?.parts).toEqual([{ text: "Hello there" }]);
    expect(mockReserve).toHaveBeenCalledWith({ kind: "db" }, "org1", "grading", "u1", 42);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 16, 7);
  });

  it("reports max_tokens as MAX_TOKENS and refusal as SAFETY", async () => {
    fetchSpy.mockImplementation(async () =>
      jsonResponse(claudeReply({ stop_reason: "max_tokens" })),
    );
    expect(
      (await (await asResearch(() => model.generateContent("x"))).response).candidates[0]
        .finishReason,
    ).toBe("MAX_TOKENS");
    fetchSpy.mockImplementation(async () =>
      jsonResponse(claudeReply({ stop_reason: "refusal", content: [] })),
    );
    const r = await (await asResearch(() => model.generateContent("x"))).response;
    expect(r.candidates[0].finishReason).toBe("SAFETY");
    expect(r.text()).toBe("");
  });
});

describe("failures", () => {
  const SECRET = "PROVIDER-BODY-SECRET-TEXT";
  const errorBody = (type: string) => ({ type: "error", error: { type, message: SECRET } });

  it('a 500 throws "AI provider returned 500", settles zero and leaks no body', async () => {
    fetchSpy.mockImplementation(async () => jsonResponse(errorBody("api_error"), 500));
    const err = await inOrg(() => model.generateContent("x")).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toBe("AI provider returned 500");
    expect(JSON.stringify(err)).not.toContain(SECRET);
    expect(String(err.stack)).not.toContain(SECRET);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 0, 0);
  });

  it('a 429 throws "AI provider returned 429" and settles zero', async () => {
    fetchSpy.mockImplementation(async () => jsonResponse(errorBody("rate_limit_error"), 429));
    const err = await inOrg(() => model.generateContent("x")).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toBe("AI provider returned 429");
    expect(err.message).not.toContain(SECRET);
    expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 0, 0);
  });

  it("retries a retryable status once, then succeeds and settles real usage", async () => {
    let n = 0;
    fetchSpy.mockImplementation(async () =>
      n++ === 0
        ? new Response(JSON.stringify(errorBody("overloaded_error")), {
            status: 529,
            headers: { "content-type": "application/json", "retry-after-ms": "1" },
          })
        : jsonResponse(claudeReply()),
    );
    const res = await inOrg(() => model.generateContent("x"));
    expect((await res.response).text()).toBe("Hello there");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 16, 7);
  });

  it('a network error throws "AI provider request failed: ..." and settles the input estimate', async () => {
    fetchSpy.mockImplementation(async () => {
      throw new TypeError(`fetch failed ${SECRET}`);
    });
    const err = await inOrg(() => model.generateContent("hello")).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toMatch(/^AI provider request failed: /);
    expect(err.message).not.toContain(SECRET);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    const [, id, input, output] = mockSettle.mock.calls[0];
    expect(id).toBe("res-1");
    expect(input).toBeGreaterThan(0);
    expect(output).toBe(0);
  });

  it("an unreadable reply settles the input estimate", async () => {
    fetchSpy.mockImplementation(
      async () =>
        new Response("<html>" + SECRET, {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    const err = await inOrg(() => model.generateContent("hello")).catch((e) => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).not.toContain(SECRET);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockSettle.mock.calls[0][2]).toBeGreaterThan(0);
    expect(mockSettle.mock.calls[0][3]).toBe(0);
  });

  it("a missing Claude key throws before any reservation or request", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.GEMINI_API_KEY = "gem-key-not-real";
    await expect(inOrg(() => model.generateContent("x"))).rejects.toThrow(
      "Set the server-only ANTHROPIC_API_KEY",
    );
    expect(mockReserve).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("AI_PROVIDER unset", () => {
  const geminiBody = {
    candidates: [{ content: { parts: [{ text: "g" }] }, finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4, thoughtsTokenCount: 5 },
  };
  it.each([undefined, "gemini"])(
    "AI_PROVIDER=%s still sends the original Gemini body",
    async (value) => {
      if (value === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = value;
      process.env.GEMINI_API_KEY = "gem-key-not-real";
      fetchSpy.mockImplementation(
        async () =>
          ({ ok: true, status: 200, json: async () => geminiBody }) as unknown as Response,
      );
      const res = await inOrg(() =>
        model.generateContent({ systemInstruction: "S", contents: ["x"] }),
      );
      expect(String(fetchSpy.mock.calls[0][0])).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=gem-key-not-real",
      );
      const sent = body();
      expect(Object.keys(sent).sort()).toEqual([
        "contents",
        "generationConfig",
        "safetySettings",
        "systemInstruction",
      ]);
      expect(sent.contents).toEqual([{ parts: [{ text: "x" }] }]);
      expect(sent.generationConfig).toEqual({
        temperature: 0.7,
        maxOutputTokens: 2048,
        thinkingConfig: { thinkingBudget: 0 },
      });
      expect(sent.systemInstruction).toEqual({ parts: [{ text: "S" }] });
      expect(sent.safetySettings).toHaveLength(4);
      expect((await res.response).text()).toBe("g");
      expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 3, 9);
    },
  );

  it("unset still requires GEMINI_API_KEY even when a Claude key is present", async () => {
    delete process.env.AI_PROVIDER;
    await expect(asResearch(() => model.generateContent("x"))).rejects.toThrow(
      "Set the server-only GEMINI_API_KEY",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
