/**
 * /api/chat/landing with AI_PROVIDER=claude: the route goes through model.generateContent, so the
 * switch in config.ts covers it. global.fetch is mocked with Messages API shaped replies.
 */
import { NextRequest } from "next/server";

const mockReserve = jest.fn();
const mockSettle = jest.fn();
jest.mock("../functions/src/metering", () => ({
  reserveBudget: (...a: unknown[]) => mockReserve(...a),
  settleBudget: (...a: unknown[]) => mockSettle(...a),
  estimateMaximumCost: jest.fn(() => 0.01),
}));

const mockTxSet = jest.fn();
jest.mock("../src/lib/firebase-admin", () => ({
  adminDb: {
    collection: jest.fn(() => ({
      doc: jest.fn(() => ({
        get: jest.fn(async () => ({ exists: false, data: () => undefined })),
        set: jest.fn(),
      })),
    })),
    runTransaction: jest.fn(async (cb: (tx: unknown) => unknown) =>
      cb({
        get: jest.fn(async () => ({ exists: false, data: () => null })),
        set: (...a: unknown[]) => mockTxSet(...a),
      }),
    ),
  },
}));

import { POST as landingChatPost } from "../src/app/api/chat/landing/route";

const ENV = [
  "AI_PROVIDER",
  "AI_MODEL",
  "ANTHROPIC_API_KEY",
  "CLAUDE_API_KEY",
  "GEMINI_API_KEY",
  "LANDING_ORG_ID",
  "LANDING_VISITOR_COOKIE_SECRET",
] as const;
const saved: Record<string, string | undefined> = {};
let fetchSpy: jest.SpyInstance;

const claudeReply = (over: Record<string, unknown> = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [{ type: "text", text: "Scorpio is free for students." }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: {
    input_tokens: 30,
    output_tokens: 12,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  },
  ...over,
});
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false" },
  });
const urlOf = (i = 0) => {
  const a = fetchSpy.mock.calls[i][0];
  return String(a instanceof Request ? a.url : a);
};
const post = () =>
  landingChatPost(
    new NextRequest("https://scorpio.test/api/chat/landing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "How much does Scorpio cost?", visitorId: "v_claude_1" }),
    }),
  );

beforeEach(() => {
  mockReserve.mockReset().mockResolvedValue("res-1");
  mockSettle.mockReset().mockResolvedValue(undefined);
  mockTxSet.mockReset();
  ENV.forEach((k) => {
    saved[k] = process.env[k];
    delete process.env[k];
  });
  process.env.AI_PROVIDER = "claude";
  process.env.ANTHROPIC_API_KEY = "test-claude-key-not-real";
  process.env.LANDING_ORG_ID = "landing-test-org";
  process.env.LANDING_VISITOR_COOKIE_SECRET = "test-only-landing-cookie-secret-0123456789";
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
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

describe("landing chat on Claude", () => {
  test("calls api.anthropic.com and returns the reply text", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(urlOf()).toContain("api.anthropic.com");
    expect(urlOf()).not.toContain("googleapis");
    const data = await res.json();
    expect(data.text).toBe("Scorpio is free for students.");
    expect(data.remaining).toBe(9);
  });

  test("sends max_tokens 512, thinking disabled and no sampling parameters", async () => {
    await post();
    const body = JSON.parse(String((fetchSpy.mock.calls[0][1] as { body?: unknown }).body));
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.max_tokens).toBe(512);
    expect(body.thinking).toEqual({ type: "disabled" });
    expect(body).not.toHaveProperty("temperature");
    expect(body.messages).toHaveLength(1);
    expect(body.messages[0].role).toBe("user");
  });

  test("spend accounting runs: reserved for the landing org, settled from Claude usage", async () => {
    await post();
    expect(mockReserve).toHaveBeenCalledTimes(1);
    expect(mockReserve.mock.calls[0][1]).toBe("landing-test-org");
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockSettle.mock.calls[0]).toEqual(expect.arrayContaining([30, 12]));
  });

  test("visitor, IP-day and global-day counters are still incremented", async () => {
    await post();
    expect(mockTxSet).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ messageCount: 1 }),
      { merge: true },
    );
    expect(mockTxSet).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ count: 1 }),
      { merge: true },
    );
  });

  test("a max_tokens stop is handled like Gemini MAX_TOKENS: warn, still return the text", async () => {
    fetchSpy.mockImplementation(async () =>
      jsonResponse(
        claudeReply({
          stop_reason: "max_tokens",
          content: [{ type: "text", text: "Scorpio is free for stud" }],
        }),
      ),
    );
    const res = await post();
    expect(res.status).toBe(200);
    expect((await res.json()).text).toBe("Scorpio is free for stud");
    expect(console.warn).toHaveBeenCalledWith("[Landing Chat] reply hit the output limit");
  });

  test("a provider failure returns an error response without the provider body", async () => {
    fetchSpy.mockImplementation(async () =>
      jsonResponse(
        { type: "error", error: { type: "api_error", message: "SECRET-PROVIDER-DETAIL" } },
        500,
      ),
    );
    const res = await post();
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(JSON.stringify(await res.json())).not.toContain("SECRET-PROVIDER-DETAIL");
    expect(mockSettle).toHaveBeenCalled();
  });
});
