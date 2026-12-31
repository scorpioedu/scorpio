// Only loaded by the private suite. Incomplete checkouts must fail before any tests run.
import fs from "node:fs";
import path from "node:path";
import type { DraftProblem } from "../../src/lib/content/problem-format";
import { CONTENT_FILES } from "../../src/data/curricula/content-files";

const ROOT = path.join(__dirname, "../..");
const files = Object.values(CONTENT_FILES).flat();
if (!files.every((file) => fs.existsSync(path.join(ROOT, file))))
  throw new Error(
    "Private course files missing. Run test:private in a checkout with the full local content/ bank.",
  );

interface CourseContentFile {
  drafts: Array<{
    id: string;
    course?: string;
    apUnit: number;
    apTopic: string;
    reviewKind: string | null;
    reviewNote?: string | null;
    problem: DraftProblem;
  }>;
  sets: Array<{ draftIds: string[]; unit: number; title: string; topics: string[] }>;
}

export function courseContent(file: string): CourseContentFile {
  if (!files.includes(file)) throw new Error("Unknown course file");
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
}
