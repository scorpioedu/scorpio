import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import corpus from "../fixtures/verifier-corpus.json";
import { CURRICULA } from "../../src/data/curricula";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const tool = require("../../tools/verify-content.cjs");
const ROOT = path.join(__dirname, "../..");

describe("on the content files", () => {
  const env = { ...process.env };
  delete env.JEST_WORKER_ID;
  const node = (args: string[]) =>
    spawnSync(process.execPath, [path.join(ROOT, "tools", "verify-content.cjs"), ...args], {
      cwd: ROOT,
      env,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });

  test("--all finds no failed check in any course, and reads every course folder", () => {
    const run = node(["--all", "--report", "json"]);
    expect(run.stderr).toBe("");
    const report = JSON.parse(run.stdout);
    const failed = report.drafts.filter((d: { verdict: string }) => d.verdict === "failed");
    expect(failed.map((d: { id: string; failed: string[] }) => [d.id, d.failed])).toEqual([]);
    expect(run.status).toBe(0);
    expect(report.summary.drafts).toBe(
      CURRICULA.flatMap((c) => c.sets.flatMap((s) => s.draftIds)).length,
    );
    expect(new Set(report.drafts.map((d: { course: string }) => d.course))).toEqual(
      new Set(["ap-physics-1", "ap-physics-2", "ap-physics-c-mech", "ap-physics-c-em"]),
    );
    // Every draft belongs to a set of its course definition.
    expect(report.drafts.filter((d: { set: string | null }) => !d.set)).toEqual([]);
    // A stamped draft must still be entitled to its stamp.
    for (const d of report.drafts)
      if (d.reviewKind === "verified") expect([d.id, d.verdict]).toEqual([d.id, "verified"]);
  });

  test("--strict exits 1 while evidence is missing; a selection of nothing is an error", () => {
    const strict = node(["--set", "ap-physics-1:4A", "--strict"]);
    expect(strict.stdout).toMatch(/\b\d+ drafts: /);
    expect(strict.status).toBe(/ 0 incomplete/.test(strict.stdout) ? 0 : 1);
    const none = node(["--set", "ap-physics-1:nope"]);
    expect(none.status).toBe(1);
    expect(none.stderr).toMatch(/Nothing matches/);
  });

  test("the committed regression corpus is what the content files give today", () => {
    const { entries } = tool.loadContent(ROOT);
    expect(tool.buildCorpus(entries)).toEqual(corpus);
    expect(
      execFileSync(process.execPath, [path.join(ROOT, "tools", "verify-content.cjs"), "corpus"], {
        cwd: ROOT,
        env,
        encoding: "utf8",
      }),
    ).toMatch(/"wrongKeys": 33/);
  });
});
