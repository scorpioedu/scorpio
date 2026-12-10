// Renders every course problem's stem, choices, key and worked solution through the same Markdown
// pipeline the app's MarkdownRenderer uses (react-markdown = remark-parse + remark-rehype, with
// remark-gfm, remark-math, remark-breaks and rehype-katex), and draws every ```dg diagram with the
// app's diagram renderer. Lists anything that would show wrong: a KaTeX error, raw `$` or `\frac`
// left as text, Markdown that eats characters (a `*` or `~` turned into italics or strike-through),
// stray HTML, or a diagram that fails to draw.
//
//   npx tsx tools/check-problem-render.mts            # every file in CONTENT_FILES
//   npx tsx tools/check-problem-render.mts --json out.json
//
// Reads the local content/ folder (never committed); exits 1 when anything fails.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import { VFile } from "vfile";
import { CONTENT_FILES } from "../src/data/curricula/content-files";
import { render as renderDiagram } from "../src/lib/diagram";
import { checkText, type Finding } from "../src/lib/content/render-check";
import { escapeProductStars, remarkSubSup } from "../src/lib/markdown-text";

interface Problem {
  text: string;
  type: string;
  options?: string[];
  correctAnswer?: string;
  solution?: string;
}
interface Draft {
  id: string;
  apTopic?: string;
  status?: string;
  problem: Problem;
}

// The same chain react-markdown builds (react-markdown/lib/index.js), with MarkdownRenderer's plugins.
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkBreaks)
  .use(remarkSubSup)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeKatex);

function toTree(md: string) {
  // MarkdownRenderer escapes product stars before parsing; do the same.
  const file = new VFile({ value: escapeProductStars(md) });
  const hast = processor.runSync(processor.parse(file), file);
  return { hast, messages: file.messages.map((m) => m.reason) };
}

const args = process.argv.slice(2);
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;

const failures: { course: string; id: string; topic?: string; field: string; finding: Finding }[] =
  [];
let problems = 0;
let strings = 0;
let diagrams = 0;
let mathStrings = 0;

for (const [course, files] of Object.entries(CONTENT_FILES)) {
  for (const path of files) {
    if (!existsSync(path)) {
      console.error(`missing ${path} (content/ is local only)`);
      process.exitCode = 1;
      continue;
    }
    const drafts: Draft[] = JSON.parse(readFileSync(path, "utf8")).drafts;
    for (const d of drafts) {
      const p = d.problem;
      problems++;
      const fields: [string, string | undefined, "block" | "inline"][] = [
        ["stem", p.text, "block"],
        ...(p.options ?? []).map((o, i): [string, string, "inline"] => [
          `choice ${String.fromCharCode(65 + i)}`,
          o,
          "inline",
        ]),
        ["answer", p.correctAnswer, "inline"],
        ["solution", p.solution, "block"],
      ];
      for (const [field, value, kind] of fields) {
        if (typeof value !== "string") {
          if (field === "stem" || field === "answer")
            failures.push({
              course,
              id: d.id,
              topic: d.apTopic,
              field,
              finding: { kind: "missing", detail: `${field} is not a string` },
            });
          continue;
        }
        strings++;
        if (/\$/.test(value)) mathStrings++;
        const { hast, messages } = toTree(value);
        for (const finding of checkText(value, hast, messages, kind)) {
          failures.push({ course, id: d.id, topic: d.apTopic, field, finding });
        }
        // Diagrams: every ```dg block must draw.
        for (const m of value.matchAll(/```dg\n([\s\S]*?)```/g)) {
          diagrams++;
          const r = renderDiagram(m[1]);
          if (!r.ok || r.errors.length) {
            failures.push({
              course,
              id: d.id,
              topic: d.apTopic,
              field,
              finding: {
                kind: "diagram",
                detail:
                  r.errors.map((e) => `line ${e.line}: ${e.msg}`).join("; ") || "did not draw",
              },
            });
          }
        }
      }
    }
  }
}

for (const f of failures) {
  console.log(
    `${f.course}  ${f.id}  ${f.topic ?? ""}  ${f.field}: [${f.finding.kind}] ${f.finding.detail}`,
  );
}
console.log(
  `\n${problems} problems, ${strings} strings (${mathStrings} with $), ${diagrams} diagrams: ${failures.length} failure${failures.length === 1 ? "" : "s"}`,
);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(failures, null, 2));
if (failures.length) process.exitCode = 1;
