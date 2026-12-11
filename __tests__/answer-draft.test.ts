import {
  clearLocalDraft,
  localDraftKey,
  pickStartingAnswers,
  readLocalDraft,
  sameAnswers,
  toMillis,
  writeLocalDraft,
} from "@/lib/answer-draft";

describe("sameAnswers", () => {
  it("ignores blank answers and key order", () => {
    expect(sameAnswers({ a: "1", b: "" }, { a: "1" })).toBe(true);
    expect(sameAnswers({ b: "2", a: "1" }, { a: "1", b: "2" })).toBe(true);
    expect(sameAnswers({ a: "1" }, { a: "2" })).toBe(false);
    expect(sameAnswers({}, { a: "x" })).toBe(false);
  });
});

describe("pickStartingAnswers", () => {
  const server = { q1: "server" };

  it("keeps the server answers when there is no local copy", () => {
    expect(pickStartingAnswers(server, 1000, null)).toEqual({ answers: server, fromLocal: false });
  });

  it("uses a local copy newer than the server draft", () => {
    const local = { answers: { q1: "typed later" }, savedAt: 2000 };
    expect(pickStartingAnswers(server, 1000, local)).toEqual({
      answers: local.answers,
      fromLocal: true,
    });
  });

  it("keeps the server draft when it is newer (saved on another device)", () => {
    const local = { answers: { q1: "old" }, savedAt: 1000 };
    expect(pickStartingAnswers(server, 2000, local).fromLocal).toBe(false);
  });

  it("uses the local copy when the server has no draft time", () => {
    const local = { answers: { q1: "typed" }, savedAt: 1 };
    expect(pickStartingAnswers({}, null, local).fromLocal).toBe(true);
  });

  it("does not call an identical copy restored", () => {
    const local = { answers: { q1: "server" }, savedAt: 5000 };
    expect(pickStartingAnswers(server, 1000, local).fromLocal).toBe(false);
  });
});

describe("toMillis", () => {
  it("reads Timestamps, Dates, strings and numbers", () => {
    expect(toMillis({ toMillis: () => 42 })).toBe(42);
    expect(toMillis(new Date(7))).toBe(7);
    expect(toMillis("1970-01-01T00:00:01.000Z")).toBe(1000);
    expect(toMillis(5)).toBe(5);
    expect(toMillis(undefined)).toBeNull();
    expect(toMillis("not a date")).toBeNull();
  });
});

describe("local copy", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };

  beforeEach(() => {
    store.clear();
    g.window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
  });
  afterAll(() => {
    delete g.window;
  });

  it("writes, reads and clears", () => {
    const key = localDraftKey("a1", "u1");
    writeLocalDraft(key, { q1: "x" }, 123);
    expect(readLocalDraft(key)).toEqual({ answers: { q1: "x" }, savedAt: 123 });
    clearLocalDraft(key);
    expect(readLocalDraft(key)).toBeNull();
  });

  it("ignores a broken or odd copy", () => {
    store.set("k", "{not json");
    expect(readLocalDraft("k")).toBeNull();
    store.set("k", JSON.stringify({ answers: { q1: 3, q2: "ok" }, savedAt: 1 }));
    expect(readLocalDraft("k")).toEqual({ answers: { q2: "ok" }, savedAt: 1 });
  });

  it("does nothing without a window", () => {
    delete g.window;
    expect(() => writeLocalDraft("k", { q: "x" })).not.toThrow();
    expect(readLocalDraft("k")).toBeNull();
  });
});
