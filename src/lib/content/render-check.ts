// Checks one problem string after it has gone through the app's Markdown + KaTeX pipeline
// (MarkdownRenderer: remark-gfm, remark-math, remark-breaks, rehype-katex). Pure: it walks the
// rendered hast tree, so tools/check-problem-render.mts and tests share it.

export interface Finding {
  kind:
    | "katex-error" // KaTeX could not typeset a $…$ span (shown in red)
    | "raw-tex" // `$` or a \command left as plain text
    | "markdown" // Markdown turned plain text into italics, strike-through, a list…
    | "lost-text" // characters in the source that never reach the screen
    | "missing"
    | "diagram";
  detail: string;
}

export interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const classes = (n: HastNode): string[] => {
  const c = n.properties?.className;
  return Array.isArray(c) ? c.map(String) : typeof c === "string" ? c.split(/\s+/) : [];
};

/** Elements a choice or an answer may contain. Anything else means Markdown read the text as syntax. */
const INLINE_OK = new Set(["p", "br", "span", "sub", "sup", "math", "semantics", "annotation"]);
/** Elements that never belong in problem text, block or inline. */
const NEVER = new Set([
  "del",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "hr",
  "img",
  "input",
]);

/**
 * Findings for one string. `kind` is "inline" for choices and answers (shown on one line in a radio
 * label), "block" for stems and solutions (paragraphs, lists and ```dg diagrams are fine there).
 */
export function checkText(
  source: string,
  tree: HastNode,
  katexMessages: string[],
  kind: "inline" | "block",
): Finding[] {
  const out: Finding[] = [];
  for (const m of katexMessages) out.push({ kind: "katex-error", detail: m });

  const shown: string[] = [];
  const odd = new Set<string>();
  const walk = (n: HastNode, inMath: boolean, inCode: boolean) => {
    if (n.type === "text") {
      if (!inMath) shown.push(n.value ?? "");
      return;
    }
    if (n.type === "element") {
      const cls = classes(n);
      if (cls.includes("katex-error")) {
        out.push({
          kind: "katex-error",
          detail: `KaTeX error on ${JSON.stringify(String(n.properties?.title ?? "")).slice(0, 120)}`,
        });
        return;
      }
      const tag = n.tagName ?? "";
      // A plain-text subscript or power ("K_A", "v^2") is drawn as <sub>/<sup>: its marker is shown.
      if (!inMath && (tag === "sub" || tag === "sup")) shown.push(tag === "sub" ? "_" : "^");
      const math = inMath || cls.includes("katex") || cls.includes("katex-display");
      // A ```dg fence is a diagram, drawn by the renderer: its source never shows as text.
      const dg = tag === "code" && cls.some((c) => c === "language-dg");
      if (dg) return;
      if (!math) {
        if (NEVER.has(tag)) odd.add(tag);
        else if (kind === "inline" && !INLINE_OK.has(tag)) odd.add(tag);
        else if (
          kind === "block" &&
          (tag === "em" || tag === "strong") &&
          !/[*_]{1,2}\S/.test(source)
        )
          odd.add(tag);
      }
      for (const c of n.children ?? []) walk(c, math, inCode || tag === "code");
      return;
    }
    for (const c of n.children ?? []) walk(c, inMath, inCode);
  };
  walk(tree, false, false);

  if (odd.size) {
    out.push({ kind: "markdown", detail: `renders as <${[...odd].join(">, <")}>` });
  }

  const text = shown.join("");
  const dollar = text.match(/.{0,20}\$.{0,20}/);
  if (dollar && !/\$\s?\d/.test(dollar[0])) {
    // "$5" money is fine; a $ around letters or a backslash is unrendered math.
    out.push({ kind: "raw-tex", detail: `shows a raw $: “${dollar[0]}”` });
  }
  const cmd = text.match(/\\[a-zA-Z]+|\\[()[\]]/);
  if (cmd) out.push({ kind: "raw-tex", detail: `shows ${cmd[0]} as text` });

  // Characters the reader never sees. Markdown and math syntax is expected to go; letters, digits
  // and symbols that carry meaning (*, ~, _, ^, <, >) going missing is a bug.
  const withoutMath = source
    .replace(/```dg[\s\S]*?```/g, "")
    .replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, "");
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
  for (const ch of ["*", "~", "_", "^", "<", ">", "\\"]) {
    const re = new RegExp(`\\${ch}`, "g");
    const before = count(withoutMath, re);
    // A product star is drawn as · or × (tidyPlainMath): it is still shown.
    const after =
      count(text, re) + (ch === "*" ? count(text, /[·×]/g) - count(withoutMath, /[·×]/g) : 0);
    if (after < before && !(ch === "*" && /\*\*?\S[^*]*\S?\*\*?/.test(source) && odd.size === 0)) {
      out.push({ kind: "lost-text", detail: `${before - after} “${ch}” of ${before} not shown` });
    }
  }
  return out;
}
