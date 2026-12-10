// Text fixes applied before Markdown is parsed (MarkdownRenderer and tools/check-problem-render.mts).
//
// Course problems write products and roots in plain text: "m*v*d", "k*Q/R^2", "sqrt(2)*m*v".
// Markdown reads a pair of those `*` as italics, so "m*v*d" showed as "m" + italic "v" + "d", and
// a typed star looks like code anyway. A `*` with a letter, digit or closing bracket right before
// it and a letter, digit or opening bracket right after it is a product: it is drawn as a middle
// dot ("m·v·d"), or × before a power of ten ("2.7×10^6"). "sqrt(2)" is drawn as "√2" and
// "sqrt(2*g*h)" as "√(2·g·h)". Display only: the stored text (and so grading) is unchanged.
// Math ($…$, $$…$$) and code (`…`, ``` fences) are left alone.

const SEGMENT = /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g;
const PRODUCT_STAR = /(?<=[\p{L}\p{N})\]}^.])\*(?=[\p{L}\p{N}([{])/gu;
// The root's argument may hold one level of brackets: "sqrt( (2*P_0*t)/m )".
const SQRT = /\bsqrt\(\s*((?:[^()\n]|\([^()\n]*\))*?)\s*\)/g;

function tidy(text: string): string {
  return text
    .replace(PRODUCT_STAR, (_m, at: number, all: string) =>
      /^10\^/.test(all.slice(at + 1)) ? "×" : "·",
    )
    .replace(SQRT, (_m, arg: string) => (/^[\p{L}\p{N}.]+$/u.test(arg) ? `√${arg}` : `√(${arg})`));
}

export function tidyPlainMath(markdown: string): string {
  if (!markdown.includes("*") && !markdown.includes("sqrt(")) return markdown;
  return markdown
    .split(SEGMENT)
    .map((part, i) => (i % 2 === 1 ? part : tidy(part)))
    .join("");
}

// Course problems write subscripts and powers in plain text: "K_A", "p_X", "v_f^2", "(2v)^2". This
// draws them as real subscripts and superscripts, in the text's own font. Only an `_` or `^` that
// follows a letter, digit or closing bracket counts. It takes the word after it ("v_max"), or only
// the number ("v^-1", "d^2q/dt^2" is d²q): a letter after a number is not part of the script.
// Nuclide notation "(^210_84Po)" gets both: mass number up, atomic number down. "Delta_theta" is
// left as typed (it means Δθ, not a subscript). Math ($…$), code and link text are left alone.
const SUB_SUP =
  /(?<![\p{L}\p{N})\]])\^(\d+)_(-?\d+)(?=\p{L})|(?<=[\p{L}\p{N})\]])(?<![Dd]elta)([_^])(-?\d+|\p{L}[\p{L}\p{N}]*)/gu;

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

/** Splits a text value into text and <sub>/<sup> nodes; null when there is nothing to split. */
export function splitSubSup(value: string): MdNode[] | null {
  if (!value.includes("_") && !value.includes("^")) return null;
  const out: MdNode[] = [];
  let last = 0;
  for (const m of value.matchAll(SUB_SUP)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ type: "text", value: value.slice(last, at) });
    if (m[1] !== undefined) {
      out.push({ type: "text", value: m[1], data: { hName: "sup" } });
      out.push({ type: "text", value: m[2], data: { hName: "sub" } });
    } else {
      out.push({ type: "text", value: m[4], data: { hName: m[3] === "_" ? "sub" : "sup" } });
    }
    last = at + m[0].length;
  }
  if (!out.length) return null;
  if (last < value.length) out.push({ type: "text", value: value.slice(last) });
  return out;
}

/** remark plugin: plain-text subscripts and powers (see splitSubSup). */
export function remarkSubSup() {
  const walk = (node: MdNode) => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" && typeof child.value === "string")
        return splitSubSup(child.value) ?? [child];
      walk(child);
      return [child];
    });
  };
  return (tree: MdNode) => walk(tree);
}
