/**
 * Regression tests for the review of the Claude adapter (AI_PROVIDER=claude):
 * - a non-streaming reply that takes longer than the old 25 s per-attempt limit still succeeds in
 *   one attempt, and a reply slower than the 60 s deadline is stopped once, never restarted;
 * - a whitespace-only turn (e.g. an earlier reply that was only "\n") is not sent to the Messages
 *   API, which rejects text with no non-whitespace character.
 * global.fetch is mocked; metering and firebase-admin are mocked as in claude-config.test.ts.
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
import {
  CLAUDE_ATTEMPT_TIMEOUT_MS,
  CLAUDE_DEADLINE_MS,
  contentsToMessages,
} from "../src/lib/ai/provider-claude";

const ENV = [
  "AI_PROVIDER",
  "AI_MODEL",
  "ANTHROPIC_API_KEY",
  "CLAUDE_API_KEY",
  "GEMINI_API_KEY",
] as const;
const saved: Record<string, string | undefined> = {};
let fetchSpy: jest.SpyInstance;

const claudeReply = {
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [{ type: "text", text: "done" }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 4000 },
};
const jsonResponse = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false" },
  });

/** A fetch that answers after `ms` of (fake) time, and rejects like real fetch if its signal aborts first. */
const slowFetch = (ms: number) => (_url: unknown, init?: { signal?: AbortSignal }) =>
  new Promise<Response>((resolve, reject) => {
    const t = setTimeout(() => resolve(jsonResponse(claudeReply)), ms);
    const signal = init?.signal;
    const onAbort = () => {
      clearTimeout(t);
      const e = new Error("This operation was aborted");
      e.name = "AbortError";
      reject(e);
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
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
  fetchSpy = jest.spyOn(global, "fetch").mockImplementation(async () => jsonResponse(claudeReply));
});
afterEach(() => {
  jest.useRealTimers();
  ENV.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  });
  jest.restoreAllMocks();
});

const inOrg = <T>(fn: () => Promise<T>) =>
  billingContext.run({ type: "grading", organizationId: "org1", userId: "u1" }, fn);
const sentBody = (i = 0) =>
  JSON.parse(String((fetchSpy.mock.calls[i][1] as { body?: unknown }).body));

describe("timeouts on a non-streaming call", () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    // AbortSignal.timeout uses Node's internal timers, which fake timers do not reach: back it with a
    // faked setTimeout so the 60 s deadline follows the fake clock.
    jest.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      const c = new AbortController();
      setTimeout(
        () => c.abort(new DOMException("The operation was aborted due to timeout", "TimeoutError")),
        ms,
      );
      return c.signal;
    });
  });

  it("the SDK attempt limit sits past the 60 s deadline, so a slow attempt is never restarted", () => {
    expect(CLAUDE_DEADLINE_MS).toBe(60000);
    expect(CLAUDE_ATTEMPT_TIMEOUT_MS).toBeGreaterThan(CLAUDE_DEADLINE_MS);
  });

  it("a reply that takes 40 s to generate succeeds in one attempt and settles real usage", async () => {
    fetchSpy.mockImplementation(slowFetch(40000));
    const p = inOrg(() =>
      model.generateContent({ contents: ["long"], generationConfig: { maxOutputTokens: 8192 } }),
    );
    await jest.advanceTimersByTimeAsync(40000);
    const res = await p;
    expect((await res.response).text()).toBe("done");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledWith({ kind: "db" }, "res-1", 10, 4000);
  });

  it("a reply slower than the deadline is stopped at 60 s after one attempt, with the input estimate settled", async () => {
    fetchSpy.mockImplementation(slowFetch(10 * 60000));
    const p = inOrg(() => model.generateContent("slow")).catch((e) => e);
    await jest.advanceTimersByTimeAsync(CLAUDE_DEADLINE_MS);
    const err = await p;
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toMatch(/^AI provider request failed: /);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    const [, id, input, output] = mockSettle.mock.calls[0];
    expect(id).toBe("res-1");
    expect(input).toBeGreaterThan(0);
    expect(output).toBe(0);
  });
});

describe("whitespace-only turns", () => {
  it("contentsToMessages drops a turn whose text is only whitespace", () => {
    expect(
      contentsToMessages([
        { role: "user", parts: [{ text: "hi" }] },
        { role: "model", parts: [{ text: "\n" }] },
        { role: "user", parts: [{ text: "next" }] },
        { role: "model", parts: [{ text: " \t " }, { text: "\n\n" }] },
      ]),
    ).toEqual([{ role: "user", content: "hi\n\nnext" }]);
  });

  it("keeps the whitespace inside a turn that has text", () => {
    expect(contentsToMessages([{ role: "user", parts: [{ text: "  a\n" }] }])).toEqual([
      { role: "user", content: "  a\n" },
    ]);
  });

  it('a chat whose history holds a "\\n" reply sends no whitespace-only message', async () => {
    const chat = model.startChat({
      history: [
        { role: "user", parts: [{ text: "hi" }] },
        { role: "model", parts: [{ text: "\n" }] },
      ],
    });
    await inOrg(() => chat.sendMessage("next"));
    const messages = sentBody().messages as { role: string; content: string }[];
    expect(messages).toEqual([{ role: "user", content: "hi\n\nnext" }]);
    for (const m of messages) expect(m.content.trim()).not.toBe("");
  });
});
