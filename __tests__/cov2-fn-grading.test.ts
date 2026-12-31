// Remaining branches of functions/src/grading.ts: missing profile/org/assignment data, roster-name fallbacks,
// non-Error failures, partial organization budget fields and trigger events with no payload.
// Same in-memory fakes as cov-functions-grading.test.ts; Claude and Firestore are never contacted.
// stuck-submission sweep, with firebase-admin, Claude and Firestore replaced by in-memory fakes.
const mockCreate = jest.fn();
const mockState: { db?: unknown } = {};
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
// Resolve the worker's SDK, even if the web package has a different copy.
const mockSdkPath = require.resolve("@anthropic-ai/sdk", { paths: [`${__dirname}/../functions`] });
jest.mock(require.resolve("@anthropic-ai/sdk", { paths: [`${__dirname}/../functions`] }), () => {
  const actual = jest.requireActual(mockSdkPath);
  const Anthropic = jest.fn().mockImplementation(() => ({
    messages: { create: (...args: unknown[]) => mockCreate(...args) },
  }));
  Object.assign(Anthropic, {
    APIError: actual.APIError,
    APIConnectionTimeoutError: actual.APIConnectionTimeoutError,
  });
  return { __esModule: true, default: Anthropic };
});

import * as logger from "../functions/node_modules/firebase-functions/lib/logger/index.js";
import { onSubmissionCreated, onSubmissionUpdated } from "../functions/src/grading";

type Doc = Record<string, unknown>;

/** Dates read back carry toMillis() like Firestore Timestamps do. */
const shim = (v: unknown): unknown => {
  if (v instanceof Date)
    return Object.assign(new Date(v.getTime()), { toMillis: () => v.getTime() });
  return v;
};
const present = (d: Doc | undefined): Doc | undefined =>
  d ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, shim(v)])) : undefined;
const raw = (v: unknown) => (v instanceof Date ? v.getTime() : v);

import { currentUsageMonth } from "../functions/src/budget-policy";

class FakeDb {
  store = new Map<string, Doc>();
  failQueries: unknown = false;
  ghost = new Set<string>();
  failGet = new Set<string>();
  txCount = 0;
  seed(path: string, data: Doc) {
    this.store.set(path, data);
  }
  private snap(path: string) {
    const id = path.split("/")[1];
    const data = this.store.get(path);
    return {
      id,
      exists: data !== undefined || this.ghost.has(path),
      data: () => present(data),
      ref: this.docRef(path),
    };
  }
  docRef(path: string) {
    return {
      path,
      id: path.split("/")[1],
      get: async () => {
        if (this.failGet.has(path)) throw new Error(`read failed ${path}`);
        return this.snap(path);
      },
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
    const build = (
      filters: Array<[string, string, unknown]>,
      order: string | undefined,
      lim: number,
      after: string | undefined,
    ) => ({
      where: (f: string, op: string, v: unknown) =>
        build([...filters, [f, op, v]], order, lim, after),
      orderBy: (f: string) => build(filters, f, lim, after),
      limit: (n: number) => build(filters, order, n, after),
      startAfter: (d: { id: string }) => build(filters, order, lim, d.id),
      get: async () => {
        if (this.failQueries)
          throw this.failQueries === true ? new Error("query failed") : this.failQueries;
        let entries = [...this.store.entries()].filter(([p]) => p.startsWith(`${name}/`));
        entries = entries.filter(([, d]) =>
          filters.every(([f, op, v]) =>
            op === "==" ? raw(d[f]) === raw(v) : (raw(d[f]) as number) < (raw(v) as number),
          ),
        );
        if (order)
          entries.sort((a, b) => (raw(a[1][order]) as number) - (raw(b[1][order]) as number));
        if (after)
          entries = entries.slice(entries.findIndex(([p]) => p === `${name}/${after}`) + 1);
        entries = entries.slice(0, lim);
        const docs = entries.map(([p]) => this.snap(p));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    });
    return {
      doc: (id: string) => this.docRef(`${name}/${id}`),
      ...build([], undefined, Infinity, undefined),
    };
  }
  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    this.txCount++;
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
const run = (fn: unknown, event: unknown) => (fn as Runnable).run(event);

const textReply = (text: string) => ({
  content: [{ type: "text", text }],
  stop_reason: "end_turn",
  usage: { input_tokens: 1000, output_tokens: 150 },
});
const modelReply = (score: number, extra: Record<string, unknown> = {}) =>
  textReply(
    JSON.stringify({
      score,
      student_feedback: `fb${score}`,
      technical_reasoning: `why${score}`,
      ...extra,
    }),
  );

let db: FakeDb;

const seedBase = (
  opts: {
    questions?: Doc[];
    assignment?: Doc;
    student?: Doc;
    org?: Doc;
    key?: Doc;
    answers?: Doc[];
  } = {},
) => {
  db.seed("courses/c1", { teacherId: "t1", studentAi: true, gradeDraftProvider: "claude" });
  db.seed("users/stu", {
    courseId: "c1",
    role: "student",
    organizationId: "org1",
    teacherId: "t1",
    displayName: "Zed Quux",
    ...opts.student,
  });
  db.seed("users/peer", { role: "student", teacherId: "t1", name: "Peggy Sue" });
  db.seed("organizations/org1", {
    subscriptionStatus: "active",
    aiBudgetLimit: 100,
    aiUsageCurrent: 0,
    aiUsageReserved: 0,
    ...opts.org,
  });
  db.seed("assignments/a1", {
    courseId: "c1",
    teacherId: "t1",
    gradingType: "ai",
    questions: opts.questions ?? [],
    ...opts.assignment,
  });
  if (opts.key) db.seed("assignment_keys/a1", opts.key);
  db.seed("submissions/s1", {
    status: "submitted",
    graded: false,
    assignmentId: "a1",
    studentId: "stu",
    answers: opts.answers ?? [],
  });
};

const grade = () =>
  run(onSubmissionCreated, {
    params: { submissionId: "s1" },
    data: { data: () => db.store.get("submissions/s1") },
  });
const sub = () => db.store.get("submissions/s1") as Doc;
const answersOf = () => sub().answers as Doc[];
// What the AI scored is a draft: it sits in submission_drafts (teacher-only) and the submission
// waits. `held` is the submission in that state; `draftOf()` the drafts by question id.
const draftOf = () =>
  (((db.store.get("submission_drafts/s1") as Doc) ?? {}).answers ?? {}) as Record<string, Doc>;
const held = {
  graded: false,
  status: "pending_review",
  gradingError: expect.stringMatching(/AI draft/),
};

beforeEach(() => {
  process.env.AI_PROVIDER = "claude";
  process.env.ANTHROPIC_API_KEY = "test-placeholder";
  db = new FakeDb();
  mockState.db = db;
  mockCreate.mockReset();
  (logger.error as jest.Mock).mockClear();
});

const mc = { id: "q1", text: "pick", type: "multiple-choice", correctAnswer: "A" };
const mcAnswers = [{ questionId: "q1", answer: "A" }];
const promptSent = () => mockCreate.mock.calls[0][0].messages[0].content as string;

// The organisation (and its AI budget) only matters for answers the AI must grade.
const fr = { id: "q1", text: "Explain why the sky appears blue during the day", type: "text" };
const frAnswers = [{ questionId: "q1", answer: "Rayleigh scattering" }];
const noBudget = { status: "pending_review", gradingError: "AI budget unavailable", graded: false };
// A network with nothing left to spend this month: its free allowance is used and it has no credit.
const spent = { aiFreeMonth: currentUsageMonth(), aiFreeUsedCents: 100 };

const denied = {
  status: "pending_review",
  gradingError: expect.stringMatching(/grade drafts are off/),
  graded: false,
};

describe("class AI permissions", () => {
  test.each([
    ["no permission recorded", {}],
    ["Raise only", { studentAi: true }],
    ["Raise revoked", { studentAi: false, gradeDraftProvider: "claude" }],
    ["malformed permission", { studentAi: "true", gradeDraftProvider: "claude" }],
    ["wrong owner", { studentAi: true, teacherId: "t2", gradeDraftProvider: "claude" }],
    ["paper", { studentAi: true, gradeDraftProvider: "claude", onPaper: true }],
    ["archived", { studentAi: true, gradeDraftProvider: "claude", archivedAt: "yesterday" }],
  ])("preserves deterministic scores and routes the rest to review with %s", async (_, course) => {
    seedBase({
      questions: [mc, { ...fr, id: "q2" }, { id: "q3", type: "numeric", correctAnswer: "4" }],
      answers: [
        ...mcAnswers,
        { questionId: "q2", answer: "Rayleigh scattering" },
        { questionId: "q3", answer: "I think the force is four Newtons" },
      ],
    });
    db.seed("courses/c1", { teacherId: "t1", ...course });
    await grade();
    expect(sub()).toMatchObject({ ...denied, earnedPoints: 10, totalPoints: 30 });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(db.store.has("submission_drafts/s1")).toBe(false);
  });

  test("a different class with the same teacher cannot authorize the old work", async () => {
    seedBase({ questions: [fr], answers: frAnswers, assignment: { courseId: "c2" } });
    await grade();
    expect(sub()).toMatchObject(denied);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe("organization resolution", () => {
  test("a missing student profile: free response is flagged for the teacher, the model is never called", async () => {
    seedBase({ questions: [fr], answers: frAnswers });
    db.store.delete("users/stu");
    await grade();
    expect(sub()).toMatchObject(denied);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test("a student whose teacher profile is missing has no organization", async () => {
    seedBase({
      student: { organizationId: undefined, teacherId: "ghost-teacher" },
      questions: [fr],
      answers: frAnswers,
    });
    await grade();
    expect(sub()).toMatchObject(denied);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test("a student with neither an organization nor a teacher", async () => {
    seedBase({
      student: { organizationId: undefined, teacherId: undefined },
      questions: [fr],
      answers: frAnswers,
    });
    await grade();
    expect(sub()).toMatchObject(denied);
  });

  test("only students inherit the teacher organization", async () => {
    seedBase({
      student: { role: "teacher", organizationId: undefined, teacherId: "t1" },
      questions: [fr],
      answers: frAnswers,
    });
    db.seed("users/t1", { role: "teacher", organizationId: "org1" });
    await grade();
    expect(sub()).toMatchObject(denied);
  });

  test("multiple choice is graded even with no organization at all", async () => {
    seedBase({
      student: { organizationId: undefined, teacherId: undefined },
      questions: [mc],
      answers: mcAnswers,
    });
    await grade();
    expect(sub()).toMatchObject({ graded: true, status: "graded", score: 100 });
  });
});

describe("roster name resolution", () => {
  test('a classmate or the student stored under "name" is masked, and a roster entry with no name is ignored', async () => {
    seedBase({
      student: { displayName: undefined, name: "Quinn Zeta" },
      questions: [{ id: "q1", text: "Describe a trip", type: "text" }],
      answers: [{ questionId: "q1", answer: "Quinn Zeta and Peggy Sue travelled" }],
    });
    db.seed("users/nameless", { role: "student", teacherId: "t1" });
    mockCreate.mockResolvedValue(modelReply(6));
    await grade();
    expect(promptSent()).not.toMatch(/Quinn|Zeta|Peggy/);
    expect(sub()).toMatchObject(held);
    expect(draftOf().q1).toMatchObject({ score: 6 });
  });

  test("a student with no name at all is graded without adding a name to the roster", async () => {
    seedBase({
      student: { displayName: undefined, name: undefined },
      questions: [mc],
      answers: mcAnswers,
    });
    await grade();
    expect(sub()).toMatchObject({ graded: true, score: 100 });
  });

  test("a roster failure blocks AI before any answer leaves", async () => {
    seedBase({ questions: [fr], answers: frAnswers });
    db.failQueries = "roster offline";
    mockCreate.mockResolvedValue(modelReply(10));
    await grade();
    expect(logger.error).toHaveBeenCalledWith("Error resolving student names", {
      submissionId: "s1",
      error: "roster offline",
    });
    expect(sub()).toMatchObject({ status: "pending_review", graded: false });
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe("assignment and organization documents", () => {
  test("an assignment document that exists but has no data is skipped", async () => {
    seedBase();
    db.store.delete("assignments/a1");
    db.ghost.add("assignments/a1");
    await grade();
    expect(sub()).toMatchObject({ status: "submitted", graded: false });
  });

  test("an organization whose balance is used up has no budget", async () => {
    seedBase({ org: spent, questions: [fr], answers: frAnswers });
    await grade();
    expect(sub()).toMatchObject(noBudget);
    expect(mockCreate).not.toHaveBeenCalled();
    expect(db.store.has("submission_drafts/s1")).toBe(false);
  });

  test("no monthly cap is not a missing budget: the free allowance pays for a draft", async () => {
    seedBase({ org: { aiBudgetLimit: 0 }, questions: [fr], answers: frAnswers });
    mockCreate.mockResolvedValue(modelReply(7));
    await grade();
    expect(sub()).toMatchObject(held);
    expect(draftOf().q1).toMatchObject({ score: 7 });
  });

  test("no budget still grades the deterministic answers and keeps their scores for the teacher", async () => {
    seedBase({
      org: spent,
      questions: [mc, { ...fr, id: "q2" }],
      answers: [...mcAnswers, { questionId: "q2", answer: "Rayleigh scattering" }],
    });
    await grade();
    expect(sub()).toMatchObject({ ...noBudget, earnedPoints: 10, totalPoints: 20 });
    expect(answersOf()[1]).toMatchObject({ reviewFlag: "Waiting for your teacher" });
  });

  test("a trialing organization with a limit and no usage recorded yet may be graded", async () => {
    seedBase({
      org: { subscriptionStatus: "trialing", aiBudgetLimit: 50, aiUsageCurrent: undefined },
      questions: [mc],
      answers: mcAnswers,
    });
    await grade();
    expect(sub()).toMatchObject({ graded: true, status: "graded", score: 100 });
  });

  test("an assignment with no questions field grades to zero with the answers carried through", async () => {
    seedBase({ answers: [{ questionId: "q1", answer: "orphan" }] });
    delete (db.store.get("assignments/a1") as Doc).questions;
    await grade();
    expect(sub()).toMatchObject({
      graded: true,
      score: 0,
      totalPoints: 0,
      answers: [{ questionId: "q1", answer: "orphan" }],
    });
  });

  test("an answer key without an answers map leaves the question correct answer in force", async () => {
    seedBase({
      questions: [mc],
      key: { rubric: "unused for multiple choice" },
      answers: mcAnswers,
    });
    await grade();
    expect(answersOf()[0]).toMatchObject({ score: 10, feedback: "Correct." });
  });
});

describe("model failures", () => {
  test("a non-Error rejection routes to review without logging the provider body", async () => {
    seedBase({
      questions: [
        { id: "q1", text: "Explain why the sky appears blue during the day", type: "text" },
      ],
      answers: [{ questionId: "q1", answer: "Rayleigh scattering" }],
    });
    mockCreate.mockRejectedValue("quota exceeded");
    await grade();
    expect(logger.error).toHaveBeenCalledWith("Error in gradeResponseAI", {
      error: "Claude request failed",
    });
    expect(sub()).toMatchObject({
      status: "pending_review",
      graded: false,
      gradingError: "AI grading unavailable; teacher review required",
    });
  });

  test("a reply missing token counts keeps the reservation pending and produces no draft", async () => {
    seedBase({
      questions: [
        { id: "q1", text: "Explain why the sky appears blue during the day", type: "text" },
      ],
      answers: [{ questionId: "q1", answer: "Rayleigh scattering" }],
    });
    mockCreate.mockResolvedValue({ ...modelReply(8), usage: {} });
    await grade();
    expect(sub()).toMatchObject({ status: "pending_review", graded: false });
    expect(draftOf().q1).toBeUndefined();
    const org = db.store.get("organizations/org1") as Doc;
    expect(org.aiUsageCurrent).toBe(0);
    expect(org.aiUsageReserved).toBeGreaterThan(0);
  });
});

describe("trigger events without a payload", () => {
  test("onSubmissionCreated ignores an event with no document snapshot", async () => {
    seedBase({ questions: [mc], answers: mcAnswers });
    await run(onSubmissionCreated, { params: { submissionId: "s1" }, data: undefined });
    expect(sub()).toMatchObject({ status: "submitted", graded: false });
  });

  test("onSubmissionUpdated ignores an event with no snapshots", async () => {
    seedBase({ questions: [mc], answers: mcAnswers });
    await run(onSubmissionUpdated, { params: { submissionId: "s1" }, data: undefined });
    expect(sub()).toMatchObject({ status: "submitted", graded: false });
  });

  test("onSubmissionUpdated grades a submission that had no previous state", async () => {
    seedBase({ questions: [mc], answers: mcAnswers });
    await run(onSubmissionUpdated, {
      params: { submissionId: "s1" },
      data: {
        before: { data: () => undefined },
        after: { data: () => ({ status: "submitted", graded: false }) },
      },
    });
    expect(sub()).toMatchObject({ graded: true, score: 100 });
  });
});
