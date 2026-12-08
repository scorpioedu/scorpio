/**
 * End to end through config.ts with global.fetch mocked: the Try AI page repairs a failed diagram on
 * Claude with one short call, and makes no second call on Gemini.
 */
import { NextRequest } from "next/server";
import { claudeDeadline, CLAUDE_DEADLINE_MS } from "../src/lib/ai/provider-claude";

const mockReserve = jest.fn();
const mockSettle = jest.fn();
jest.mock("../functions/src/metering", () => ({
  reserveBudget: (...a: unknown[]) => mockReserve(...a),
  settleBudget: (...a: unknown[]) => mockSettle(...a),
  estimateMaximumCost: jest.fn(() => 0.01),
}));
jest.mock("../src/lib/firebase-admin", () => ({
  adminDb: {
    collection: jest.fn(() => ({
      doc: jest.fn(() => ({
        get: jest.fn(async () => ({ exists: false, data: () => undefined })),
        set: jest.fn(),
      })),
    })),
    runTransaction: jest.fn(async (cb: (tx: unknown) => unknown) =>
      cb({ get: jest.fn(async () => ({ exists: false, data: () => null })), set: jest.fn() }),
    ),
  },
}));

import { POST as landingChatPost } from "../src/app/api/chat/landing/route";

const GOOD = 'scene\nground 0..5\nblock A 2,0 "m"\ndim 0,0 2,0 "L"';
const BAD = 'scene\nground 0..5\nblock A 2,0 "m"\ndim 0 2 "L"';
const withDiagram = (src: string) =>
  `Here is the setup:\n\n\`\`\`dg\n${src}\n\`\`\`\n\nWhat forces act on the block?`;

const ENV = [
  "AI_PROVIDER",
  "AI_MODEL",
  "ANTHROPIC_API_KEY",
  "CLAUDE_API_KEY",
  "GEMINI_API_KEY",
  "LANDING_ORG_ID",
  "LANDING_VISITOR_COOKIE_SECRET",
  "RAISE_DIAGRAMS",
] as const;
const saved: Record<string, string | undefined> = {};
let fetchSpy: jest.SpyInstance;
let timeoutSpy: jest.SpyInstance;

const claudeReply = (text: string) =>
  new Response(
    JSON.stringify({
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: {
        input_tokens: 30,
        output_tokens: 12,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    }),
    { status: 200, headers: { "content-type": "application/json", "x-should-retry": "false" } },
  );
const geminiReply = (text: string) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 12, totalTokenCount: 42 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
const post = () =>
  landingChatPost(
    new NextRequest("https://scorpio.test/api/chat/landing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Draw a block on the floor.", visitorId: "v_repair_1" }),
    }),
  );
const bodyOf = (i: number) =>
  JSON.parse(String((fetchSpy.mock.calls[i][1] as { body?: unknown }).body));

beforeEach(() => {
  mockReserve.mockReset().mockResolvedValue("res-1");
  mockSettle.mockReset().mockResolvedValue(undefined);
  ENV.forEach((k) => {
    saved[k] = process.env[k];
    delete process.env[k];
  });
  process.env.ANTHROPIC_API_KEY = "test-claude-key-not-real";
  process.env.GEMINI_API_KEY = "test-gemini-key-not-real";
  process.env.LANDING_ORG_ID = "landing-test-org";
  process.env.LANDING_VISITOR_COOKIE_SECRET = "test-only-landing-cookie-secret-0123456789";
  process.env.RAISE_DIAGRAMS = "on";
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  timeoutSpy = jest.spyOn(AbortSignal, "timeout");
});
afterEach(() => {
  ENV.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  });
  jest.restoreAllMocks();
});

describe("repair time limit", () => {
  test("a requested limit is honoured only when it is sane and shorter than the ceiling", () => {
    expect(claudeDeadline()).toBe(CLAUDE_DEADLINE_MS);
    expect(claudeDeadline(15000)).toBe(15000);
    expect(claudeDeadline(120000)).toBe(CLAUDE_DEADLINE_MS);
    expect(claudeDeadline(0)).toBe(CLAUDE_DEADLINE_MS);
    expect(claudeDeadline(-5)).toBe(CLAUDE_DEADLINE_MS);
    expect(claudeDeadline(Number.NaN)).toBe(CLAUDE_DEADLINE_MS);
  });
});

describe("landing chat diagram repair", () => {
  test("on Claude a failed diagram is repaired with one extra short call on the landing budget", async () => {
    process.env.AI_PROVIDER = "claude";
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementationOnce(async () => claudeReply(withDiagram(BAD)))
      .mockImplementationOnce(async () => claudeReply(GOOD));
    const res = await post();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.text).toContain('dim 0,0 2,0 "L"');
    expect(data.text).toContain("What forces act on the block?");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(bodyOf(1).max_tokens).toBe(600);
    expect(bodyOf(1).system).toContain("You fix one diagram");
    expect(bodyOf(1).messages[0].content).toEqual(expect.stringContaining('dim 0 2 "L"'));
    // First call: the full 60 s. Repair call: 15 s.
    expect(timeoutSpy.mock.calls.map((c) => c[0])).toEqual([60000, 15000]);
    // Both calls are reserved and settled for the landing org, as type "landing".
    expect(mockReserve).toHaveBeenCalledTimes(2);
    for (const call of mockReserve.mock.calls) {
      expect(call[1]).toBe("landing-test-org");
      expect(call[2]).toBe("landing");
    }
    expect(mockSettle).toHaveBeenCalledTimes(2);
  });

  test("on Claude a repair that fails leaves the reply without the diagram", async () => {
    process.env.AI_PROVIDER = "claude";
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementationOnce(async () => claudeReply(withDiagram(BAD)))
      .mockImplementationOnce(
        async () =>
          new Response('{"type":"error","error":{"type":"overloaded_error","message":"x"}}', {
            status: 529,
            headers: { "content-type": "application/json", "x-should-retry": "false" },
          }),
      );
    const res = await post();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.text).not.toContain("```dg");
    expect(data.text).toContain("What forces act on the block?");
  });

  test("on Claude a refused repair budget still returns the reply", async () => {
    process.env.AI_PROVIDER = "claude";
    mockReserve
      .mockReset()
      .mockResolvedValueOnce("res-1")
      .mockRejectedValueOnce(new Error("Monthly AI spend cap reached"));
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementation(async () => claudeReply(withDiagram(BAD)));
    const res = await post();
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect((await res.json()).text).not.toContain("```dg");
  });

  test("on Claude a good diagram, or diagrams off, means one call", async () => {
    process.env.AI_PROVIDER = "claude";
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementation(async () => claudeReply(withDiagram(GOOD)));
    expect((await (await post()).json()).text).toContain("```dg");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    // Diagrams off: the reply is returned as written and nothing is repaired.
    delete process.env.RAISE_DIAGRAMS;
    fetchSpy.mockClear();
    fetchSpy.mockImplementation(async () => claudeReply(withDiagram(BAD)));
    expect((await (await post()).json()).text).toBe(withDiagram(BAD));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test("on Gemini a failed diagram is dropped with no second call, as before", async () => {
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementation(async () => geminiReply(withDiagram(BAD)));
    const res = await post();
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain("googleapis");
    expect((await res.json()).text).toBe("Here is the setup:\n\nWhat forces act on the block?");
    expect(mockReserve).toHaveBeenCalledTimes(1);
    // The time limit option is ours, not Google's: it is never sent.
    expect(String((fetchSpy.mock.calls[0][1] as { body?: unknown }).body)).not.toContain(
      "timeoutMs",
    );
    expect(timeoutSpy.mock.calls.map((c) => c[0])).toEqual([60000]);
  });
});
