// Anthropic-only Firebase grading. Mock the worker SDK so no provider is contacted.
const mockCreate = jest.fn();
const mockAnthropicOptions: unknown[] = [];
const mockState: { db?: unknown } = {};
const mockSdkPath = require.resolve("@anthropic-ai/sdk", {
  paths: [`${__dirname}/../functions`],
});
jest.mock(require.resolve("../functions/node_modules/firebase-admin"), () => {
  const firestore = Object.assign(() => mockState.db, {
    FieldValue: { serverTimestamp: () => "SERVER_TS" },
  });
  return { firestore, initializeApp: jest.fn() };
});
jest.mock(
  require.resolve("../functions/node_modules/firebase-functions/lib/logger/index.js"),
  () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  }),
);
// Resolve like functions/src/grading.ts does (bare specifier, honours the package's "exports"), or the mock is missed.
jest.mock(require.resolve("@anthropic-ai/sdk", { paths: [`${__dirname}/../functions`] }), () => {
  // The real error classes, so the code's instanceof checks are exercised as in production.
  const actual = jest.requireActual(mockSdkPath);
  const Anthropic = jest.fn().mockImplementation((options: unknown) => {
    mockAnthropicOptions.push(options);
    return { messages: { create: (...a: unknown[]) => mockCreate(...a) } };
  });
  Object.assign(Anthropic, {
    APIError: actual.APIError,
    APIConnectionError: actual.APIConnectionError,
    APIConnectionTimeoutError: actual.APIConnectionTimeoutError,
    APIUserAbortError: actual.APIUserAbortError,
  });
  return { __esModule: true, default: Anthropic, Anthropic };
});

import * as logger from "../functions/node_modules/firebase-functions/lib/logger/index.js";
import { onSubmissionCreated, CLAUDE_JSON_ONLY } from "../functions/src/grading";
import { currentUsageMonth, getActiveTokenRates } from "../functions/src/budget-policy";

const actualSdk = jest.requireActual(mockSdkPath);

type Doc = Record<string, unknown>;

const shim = (v: unknown): unknown => {
  if (v instanceof Date)
    return Object.assign(new Date(v.getTime()), { toMillis: () => v.getTime() });
  return v;
};
const present = (d: Doc | undefined): Doc | undefined =>
  d ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, shim(v)])) : undefined;

class FakeDb {
  store = new Map<string, Doc>();
  seed(path: string, data: Doc) {
    this.store.set(path, data);
  }
  private snap(path: string) {
    const id = path.split("/")[1];
    const data = this.store.get(path);
    return { id, exists: data !== undefined, data: () => present(data), ref: this.docRef(path) };
  }
  docRef(path: string) {
    return {
      path,
      id: path.split("/")[1],
      get: async () => this.snap(path),
      update: async (u: Doc) => {
        this.store.set(path, { ...this.store.get(path), ...u });
      },
      set: async (d: Doc) => {
        this.store.set(path, d);
      },
      delete: async () => {
        this.store.delete(path);
      },
    };
  }
  collection(name: string) {
    const build = (filters: Array<[string, string, unknown]>) => ({
      where: (f: string, op: string, v: unknown) => build([...filters, [f, op, v]]),
      orderBy: () => build(filters),
      limit: () => build(filters),
      startAfter: () => build(filters),
      get: async () => {
        const docs = [...this.store.entries()]
          .filter(([p]) => p.startsWith(`${name}/`))
          .filter(([, d]) => filters.every(([f, , v]) => d[f] === v))
          .map(([p]) => this.snap(p));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    });
    return { doc: (id: string) => this.docRef(`${name}/${id}`), ...build([]) };
  }
  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const writes: Array<() => void> = [];
    const tx = {
      get: async (ref: { get: () => Promise<unknown> }) => ref.get(),
      update: (ref: { path: string }, u: Doc) =>
        writes.push(() => {
          if (!this.store.has(ref.path)) throw new Error(`update of missing ${ref.path}`);
          this.store.set(ref.path, { ...this.store.get(ref.path), ...u });
        }),
      set: (ref: { path: string }, d: Doc) =>
        writes.push(() => {
          this.store.set(ref.path, d);
        }),
      create: (ref: { path: string }, d: Doc) =>
        writes.push(() => {
          if (this.store.has(ref.path)) throw new Error(`already exists ${ref.path}`);
          this.store.set(ref.path, d);
        }),
      delete: (ref: { path: string }) =>
        writes.push(() => {
          this.store.delete(ref.path);
        }),
    };
    const result = await fn(tx);
    writes.forEach((w) => w());
    return result;
  }
}

type Runnable = { run: (event: unknown) => Promise<unknown> };

let db: FakeDb;

const seed = () => {
  db.seed("courses/c1", { teacherId: "t1", studentAi: true, gradeDraftProvider: "claude" });
  db.seed("users/stu", {
    courseId: "c1",
    role: "student",
    organizationId: "org1",
    teacherId: "t1",
    displayName: "Zed Quux",
  });
  db.seed("organizations/org1", {
    subscriptionStatus: "active",
    aiBudgetLimit: 100,
    aiUsageCurrent: 0,
    aiUsageReserved: 0,
    aiUsageMonth: currentUsageMonth(),
  });
  db.seed("assignments/a1", {
    courseId: "c1",
    teacherId: "t1",
    gradingType: "ai",
    questions: [
      {
        id: "q1",
        text: "Explain why the sky appears blue during the day",
        type: "text",
        points: 10,
      },
    ],
  });
  db.seed("submissions/s1", {
    status: "submitted",
    graded: false,
    assignmentId: "a1",
    studentId: "stu",
    answers: [{ questionId: "q1", answer: "Rayleigh scattering of sunlight by air molecules" }],
  });
};

const grade = () =>
  (onSubmissionCreated as unknown as Runnable).run({
    params: { submissionId: "s1" },
    data: { data: () => db.store.get("submissions/s1") },
  });
const sub = () => db.store.get("submissions/s1") as Doc;
const draftOf = () =>
  (((db.store.get("submission_drafts/s1") as Doc) ?? {}).answers ?? {}) as Record<string, Doc>;
const reservations = () =>
  [...db.store.entries()].filter(([k]) => k.startsWith("ai_reservations/")).map(([, v]) => v);

const graderJson = (score: number) =>
  JSON.stringify({
    score,
    student_feedback: `fb${score}`,
    technical_reasoning: `why${score}`,
    misconceptions: [],
  });

const claudeReply = (text: string, extra: Record<string, unknown> = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [{ type: "text", text }],
  stop_reason: "end_turn",
  usage: {
    input_tokens: 800,
    output_tokens: 120,
    cache_creation_input_tokens: 150,
    cache_read_input_tokens: 50,
  },
  ...extra,
});

const savedEnv = { ...process.env };

beforeEach(() => {
  db = new FakeDb();
  mockState.db = db;
  seed();
  mockCreate.mockReset();
  mockAnthropicOptions.length = 0;
  AnthropicCtor().mockClear();
  (logger.error as jest.Mock).mockClear();
  process.env = { ...savedEnv };
  delete process.env.AI_PROVIDER;
  delete process.env.AI_MODEL;
  delete process.env.ANTHROPIC_API_KEY;
});
afterAll(() => {
  process.env = savedEnv;
});

const AnthropicCtor = () => jest.requireMock<{ default: jest.Mock }>(mockSdkPath).default;

describe("fail closed unless Claude is selected and approved", () => {
  test.each([undefined, "", "gemini", "Claude", "unknown"])(
    "AI_PROVIDER=%s never starts a client or reserves credit, even with a key",
    async (provider) => {
      if (provider !== undefined) process.env.AI_PROVIDER = provider;
      process.env.ANTHROPIC_API_KEY = "test-placeholder";
      await grade();
      expect(AnthropicCtor()).not.toHaveBeenCalled();
      expect(mockCreate).not.toHaveBeenCalled();
      expect(reservations()).toHaveLength(0);
      expect(sub()).toMatchObject({ graded: false, status: "pending_review" });
      expect(sub().score).toBeUndefined();
      expect(draftOf().q1).toBeUndefined();
    },
  );

  test("an earlier provider's approval cannot authorize Anthropic", async () => {
    process.env.AI_PROVIDER = "claude";
    process.env.ANTHROPIC_API_KEY = "test-placeholder";
    db.seed("courses/c1", { teacherId: "t1", studentAi: true, gradeDraftProvider: "gemini" });
    await grade();
    expect(AnthropicCtor()).not.toHaveBeenCalled();
    expect(reservations()).toHaveLength(0);
    expect(sub()).toMatchObject({ graded: false, status: "pending_review" });
  });

  test.each(["unset provider", "missing key", "blank key", "API error", "truncated response"])(
    "%s preserves local scores in a mixed submission and never gives an unavailable answer zero",
    async (scenario) => {
      if (scenario !== "unset provider") process.env.AI_PROVIDER = "claude";
      if (scenario !== "missing key")
        process.env.ANTHROPIC_API_KEY = scenario === "blank key" ? "  " : "test-placeholder";
      const assignment = db.store.get("assignments/a1")!;
      (assignment.questions as Doc[]).push({
        id: "q2",
        type: "multiple-choice",
        text: "Pick",
        correctAnswer: "A",
        points: 5,
      });
      (sub().answers as Doc[]).push({ questionId: "q2", answer: "A" });
      if (scenario === "API error") mockCreate.mockRejectedValue(new Error("outage"));
      if (scenario === "truncated response")
        mockCreate.mockResolvedValue(claudeReply(graderJson(0), { stop_reason: "max_tokens" }));
      await grade();
      const requested = scenario === "API error" || scenario === "truncated response";
      expect(mockCreate).toHaveBeenCalledTimes(requested ? 1 : 0);
      expect(reservations()).toHaveLength(requested ? 1 : 0);
      expect(sub()).toMatchObject({ status: "pending_review", graded: false, earnedPoints: 5 });
      expect((sub().answers as Doc[])[0]).not.toHaveProperty("score");
      expect((sub().answers as Doc[])[1]).toMatchObject({ score: 5 });
      expect(sub().score).toBeUndefined();
      expect(draftOf().q1).toBeUndefined();
    },
  );
});

describe('AI_PROVIDER="claude"', () => {
  beforeEach(() => {
    process.env.AI_PROVIDER = "claude";
    process.env.ANTHROPIC_API_KEY = "test-placeholder";
  });

  test("sends model, system + JSON-only line, one user turn, max_tokens 1024, thinking disabled and no sampling params", async () => {
    mockCreate.mockResolvedValue(claudeReply(graderJson(8)));
    await grade();
    expect(mockCreate).toHaveBeenCalledTimes(1);
    const [body, requestOptions] = mockCreate.mock.calls[0];
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.max_tokens).toBe(1024);
    expect(body.thinking).toEqual({ type: "disabled" });
    expect(body).not.toHaveProperty("temperature");
    expect(body).not.toHaveProperty("top_p");
    expect(body).not.toHaveProperty("top_k");
    expect(Object.keys(body).sort()).toEqual(
      ["max_tokens", "messages", "model", "system", "thinking"].sort(),
    );
    expect(typeof body.system).toBe("string");
    expect(body.system.endsWith(`\n\n${CLAUDE_JSON_ONLY}`)).toBe(true);
    expect(body.system).toMatch(/Return ONLY a JSON object/);
    expect(body.messages).toHaveLength(1);
    expect(body.messages[0].role).toBe("user");
    expect(body.messages[0].content).toContain("Rayleigh scattering");
    // Student name scrubbed before it leaves.
    expect(body.messages[0].content).not.toMatch(/Zed Quux/);
    expect(requestOptions.signal).toBeInstanceOf(AbortSignal);
    // Client built lazily with the secret, a bounded timeout and one retry.
    expect(AnthropicCtor()).toHaveBeenCalledTimes(1);
    const opts = mockAnthropicOptions[0] as Record<string, unknown>;
    expect(opts.apiKey).toBe("test-placeholder");
    expect(opts.baseURL).toBe("https://api.anthropic.com");
    expect(opts.logLevel).toBe("off");
    expect(opts.openTelemetry).toBe(false);
    expect(opts.maxRetries).toBe(1);
    expect(opts.timeout as number).toBeLessThanOrEqual(120_000);
    expect(draftOf().q1).toMatchObject({ score: 8, feedback: "fb8", reasoning: "why8" });
  });

  test("an AI_MODEL override cannot bypass the disclosed and metered model", async () => {
    process.env.AI_MODEL = "claude-haiku-5-5-custom";
    mockCreate.mockResolvedValue(claudeReply(graderJson(8)));
    await grade();
    expect(mockCreate.mock.calls[0][0].model).toBe("claude-haiku-5-5");
  });

  test("usage settles the reservation: cached prompt tokens count as input, output_tokens as output", async () => {
    mockCreate.mockResolvedValue(claudeReply(graderJson(6)));
    await grade();
    const res = reservations();
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe("settled");
    const org = db.store.get("organizations/org1") as Doc;
    expect(org.aiUsageReserved).toBe(0);
    const analytics = [...db.store.entries()].filter(([k]) => k.startsWith("usage_analytics/"));
    expect(analytics).toHaveLength(1);
    // 800 uncached + 150 cache writes + 50 cache reads; thinking adds nothing.
    expect(analytics[0][1]).toMatchObject({
      inputTokens: 1000,
      outputTokens: 120,
      type: "grading",
    });
    const rates = getActiveTokenRates();
    expect(org.aiUsageCurrent as number).toBeCloseTo(1000 * rates.input + 120 * rates.output, 10);
  });

  test("a code-fenced JSON reply still parses into a draft grade", async () => {
    mockCreate.mockResolvedValue(claudeReply("```json\n" + graderJson(9) + "\n```"));
    await grade();
    expect(draftOf().q1).toMatchObject({ score: 9, feedback: "fb9" });
    expect(sub()).toMatchObject({ status: "pending_review", graded: false });
  });

  test("a refusal settles the tokens and routes the submission to teacher review like a safety block", async () => {
    mockCreate.mockResolvedValue(
      claudeReply(graderJson(10), {
        stop_reason: "refusal",
        usage: { input_tokens: 500, output_tokens: 3 },
      }),
    );
    await grade();
    expect(sub()).toMatchObject({
      graded: false,
      status: "pending_review",
      gradingError: "AI grading unavailable; teacher review required",
    });
    expect(sub().score).toBeUndefined();
    expect(db.store.has("submission_drafts/s1")).toBe(false);
    expect(reservations()[0].status).toBe("settled");
    expect(db.store.has("grading_locks/s1")).toBe(false);
  });

  test("an API error routes to teacher review, keeps the reservation pending and never logs the provider body", async () => {
    mockCreate.mockRejectedValue(
      actualSdk.APIError.generate(
        429,
        { type: "error", error: { type: "rate_limit_error", message: "SECRET-BODY-TEXT" } },
        "SECRET-BODY-TEXT",
        new Headers(),
      ),
    );
    await grade();
    expect(sub()).toMatchObject({
      graded: false,
      status: "pending_review",
      gradingError: "AI grading unavailable; teacher review required",
    });
    expect(reservations()[0].status).toBe("pending");
    const logged = JSON.stringify((logger.error as jest.Mock).mock.calls);
    expect(logged).not.toContain("SECRET-BODY-TEXT");
    expect(logged).toContain("HTTP 429");
  });

  test("a connection error routes to teacher review", async () => {
    mockCreate.mockRejectedValue(new actualSdk.APIConnectionError({ message: "socket hang up" }));
    await grade();
    expect(sub()).toMatchObject({
      status: "pending_review",
      gradingError: "AI grading unavailable; teacher review required",
    });
  });

  test("a response without usage fails the grade and keeps the reservation pending", async () => {
    mockCreate.mockResolvedValue(claudeReply(graderJson(8), { usage: undefined }));
    await grade();
    expect(sub()).toMatchObject({ status: "pending_review", graded: false });
    const res = reservations();
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe("pending");
  });

  test("an empty reply routes to teacher review", async () => {
    mockCreate.mockResolvedValue(claudeReply("", { content: [] }));
    await grade();
    expect(sub()).toMatchObject({
      status: "pending_review",
      gradingError: "AI grading unavailable; teacher review required",
    });
  });

  test("a missing key fails closed without constructing the client", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await grade();
    expect(AnthropicCtor()).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(sub()).toMatchObject({
      status: "pending_review",
      gradingError: "AI grading unavailable; teacher review required",
    });
  });
});

describe("the grading provider is logged so a Vercel/Functions split is visible", () => {
  // Each grading needs a fresh ungraded submission, or the trigger skips it.
  const gradeFresh = async () => {
    db = new FakeDb();
    mockState.db = db;
    seed();
    await grade();
  };
  const providerLogs = () =>
    (logger.info as jest.Mock).mock.calls.filter(([msg]) => msg === "Grading AI provider");

  test("logs the provider on first grading and whenever the switch changes, never per submission", async () => {
    process.env.ANTHROPIC_API_KEY = "test-placeholder";
    mockCreate.mockResolvedValue(claudeReply(graderJson(6)));

    delete process.env.AI_PROVIDER;
    await gradeFresh();
    (logger.info as jest.Mock).mockClear();

    process.env.AI_PROVIDER = "claude";
    await gradeFresh();
    await gradeFresh();
    expect(providerLogs()).toEqual([["Grading AI provider", { provider: "claude" }]]);

    (logger.info as jest.Mock).mockClear();
    delete process.env.AI_PROVIDER;
    await gradeFresh();
    expect(providerLogs()).toEqual([["Grading AI provider", { provider: "disabled" }]]);
  });
});
