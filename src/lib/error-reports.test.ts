import {
  allowErrorReport,
  cleanReport,
  groupingKey,
  resetErrorReportLimiter,
  scrub,
} from "./error-reports";
import { errorReportId, shouldRecordErrors } from "./error-reports-server";

describe("scrub", () => {
  it("removes emails, query strings and long ids", () => {
    const out = scrub(
      "Cannot load https://x.test/a?token=secret for jo@school.org (user hjGANFmS1234567890abcdEFGH)",
      300,
    );
    expect(out).not.toContain("secret");
    expect(out).not.toContain("jo@school.org");
    expect(out).not.toContain("hjGANFmS1234567890abcdEFGH");
    expect(out).toContain("<email>");
    expect(out).toContain("<id>");
  });

  it("redacts invite paths even when codes are short and contain no digits", () => {
    expect(scrub("/join/class/ABCDEFGH?token=test", 300)).toBe("/join/class/<code>");
    expect(scrub("at https://example.test/join/network/SCORP-AAAA-BBBB", 300)).toBe(
      "at https://example.test/join/network/<code>",
    );
  });

  it("keeps long plain identifiers and caps length", () => {
    expect(scrub("at renderAssignmentSubmissionList", 300)).toContain(
      "renderAssignmentSubmissionList",
    );
    expect(scrub("x".repeat(500), 300)).toHaveLength(300);
    expect(scrub(42, 300)).toBe("");
  });
});

describe("cleanReport", () => {
  it("builds a report from a browser payload", () => {
    const report = cleanReport(
      {
        name: "TypeError",
        message: "x is undefined",
        stack: "at f (app.js:1:2)",
        path: "/student",
      },
      "client",
      "Mozilla/5.0",
    );
    expect(report).toMatchObject({ source: "client", name: "TypeError", path: "/student" });
  });

  it.each([
    [{ message: "Script error." }],
    [{ message: "ResizeObserver loop limit exceeded" }],
    [{ message: "Failed to fetch", name: "TypeError" }],
    [{ message: "boom", stack: "at chrome-extension://abc/content.js:1:1" }],
    [{ message: "Error: No Listener: tabs:outgoing.message.ready" }],
    [{ message: "No Listener: tabs:outgoing.message.ready" }],
    [{}],
    ["not an object"],
  ])("drops noise and junk: %j", (body) => {
    expect(cleanReport(body, "client")).toBeNull();
  });

  it("keeps a digest-only server render error", () => {
    expect(cleanReport({ digest: "12345" }, "client")?.message).toContain("12345");
  });
});

describe("grouping", () => {
  const base = cleanReport(
    { name: "Error", message: "Item 3 missing", where: "api grade" },
    "server",
  )!;

  it("groups repeats that differ only by a number", () => {
    const other = { ...base, message: "Item 14 missing" };
    expect(groupingKey(other)).toBe(groupingKey(base));
    expect(errorReportId(other)).toBe(errorReportId(base));
    expect(errorReportId(base)).toMatch(/^[a-f0-9]{32}$/);
  });

  it("separates server errors by where they were caught", () => {
    expect(errorReportId({ ...base, where: "api chat" })).not.toBe(errorReportId(base));
  });
});

describe("limits", () => {
  beforeEach(resetErrorReportLimiter);

  it("accepts 10 reports a minute per instance, then a new window", () => {
    const results = Array.from({ length: 11 }, () => allowErrorReport("client", 1000));
    expect(results.filter(Boolean)).toHaveLength(10);
    expect(allowErrorReport("client", 62_000)).toBe(true);
  });

  it("counts browser and server reports apart", () => {
    for (let i = 0; i < 11; i++) allowErrorReport("client", 1000);
    expect(allowErrorReport("client", 1000)).toBe(false);
    expect(allowErrorReport("server", 1000)).toBe(true);
  });

  it("records only for deployed builds and emulator runs", () => {
    expect(shouldRecordErrors({ NODE_ENV: "test", FIRESTORE_EMULATOR_HOST: "x" })).toBe(false);
    expect(shouldRecordErrors({ NODE_ENV: "development" })).toBe(false);
    expect(shouldRecordErrors({ NODE_ENV: "development", FIRESTORE_EMULATOR_HOST: "x" })).toBe(
      true,
    );
    expect(shouldRecordErrors({ NODE_ENV: "production" })).toBe(true);
  });
});
