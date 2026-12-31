// Synthetic import/export records keep the command behavior covered on clean checkouts.
export {};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseArgs, toRecord, toImportDoc } = require("../tools/content-drafts.cjs");

const draft = {
  id: "synthetic",
  course: "physics-1",
  apUnit: 4,
  apTopic: "4.1",
  problem: { text: "Example" },
};

describe("content-drafts tool", () => {
  test("the project is never inferred and commands are checked", () => {
    expect(() => parseArgs(["export", "--out", "x.json"])).toThrow(/--project/);
    expect(() => parseArgs(["import", "--project", "p"])).toThrow(/--file/);
    expect(() => parseArgs(["publish", "--project", "p"])).toThrow(/export or import/);
    expect(parseArgs(["import", "--project", "p", "--file", "f.json"])).toMatchObject({
      apply: false,
    });
    expect(parseArgs(["export", "--project", "p", "--out", "o", "--units", "4,5"]).units).toEqual([
      4, 5,
    ]);
  });

  test("import writes approved, unpublished, unassigned drafts and keeps the AI-review mark", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const doc = toImportDoc(
      {
        ...draft,
        status: "published",
        reviewKind: "ai",
        reviewNote: "AI review; a person still needs to check this.",
      },
      now,
    );
    expect(doc).toMatchObject({
      status: "approved",
      assignmentId: null,
      reviewKind: "ai",
      importedAt: now,
    });
    expect(doc.reviewNote).toMatch(/a person still needs to check/);
    expect(() => toImportDoc({ ...draft, status: "draft" }, now)).toThrow(/only reviewed/);
    expect(() => toImportDoc({ ...draft, problem: null }, now)).toThrow(/no problem/);
  });

  test("export records keep the problem and turn timestamps into strings", () => {
    const ts = { toDate: () => new Date("2026-11-16T10:00:00Z") };
    const r = toRecord("d1", {
      apUnit: 4,
      apTopic: "4.1",
      status: "approved",
      problem: {},
      createdAt: ts,
    });
    expect(r).toMatchObject({ id: "d1", createdAt: "2026-11-16T10:00:00.000Z", reviewKind: null });
  });
});

// Made-up drafts, so these run without the private content files.
describe("verified drafts through export and import", () => {
  const verification = {
    textHash: "abc",
    checks: { recompute: { pass: true } },
    solvers: [{ id: "s1", answer: "2.0 m/s", agrees: true }],
    verifiedAt: "2026-11-21T00:00:00.000Z",
  };
  const solves = [{ id: "s1", answer: "2.0 m/s", textHash: "abc" }];
  const stored = {
    course: "physics-1",
    apUnit: 4,
    apTopic: "4.1",
    status: "approved",
    reviewKind: "verified",
    problem: { text: "t", spec: { givens: {}, expr: "1", unit: "" } },
    verification,
    solves,
  };

  test("the mark, the record, the solves and the spec all survive the round trip", () => {
    const record = toRecord("d1", stored);
    expect(record).toMatchObject({ reviewKind: "verified", verification, solves });
    expect(record.problem.spec).toEqual(stored.problem.spec);
    const doc = toImportDoc(record, new Date("2026-12-01T00:00:00Z"));
    expect(doc).toMatchObject({ status: "approved", reviewKind: "verified", verification, solves });
    expect(doc.problem.spec).toEqual(stored.problem.spec);
    // Accepting AI reviews does not touch a verified draft.
    expect(toImportDoc(record, new Date(), { acceptAiReview: true }).reviewKind).toBe("verified");
  });

  test("drafts without a verification get no empty fields", () => {
    const record = toRecord("d1", {
      ...stored,
      reviewKind: "ai",
      verification: undefined,
      solves: undefined,
    });
    expect("verification" in record || "solves" in record).toBe(false);
    const doc = toImportDoc(record, new Date());
    expect("verification" in doc || "solves" in doc).toBe(false);
    expect(toImportDoc(record, new Date(), { acceptAiReview: true }).reviewKind).toBe(
      "owner-accepted",
    );
  });
});
