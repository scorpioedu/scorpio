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
// the number ("v^-1", "d^2q/dt^2" is d²q): a letter after a number is not part of the script. A
// script in braces is taken whole: "v_{t,X}".
// Nuclide notation "(^210_84Po)" gets both: mass number up, atomic number down. "Delta_theta" is
// left as typed (it means Δθ, not a subscript). Math ($…$), code and link text are left alone.
const SUB_SUP =
  /(?<![\p{L}\p{N})\]])\^(\d+)_(-?\d+)(?=\p{L})|(?<=[\p{L}\p{N})\]}])(?<![Dd]elta)([_^])(\{[^{}\n]+\}|-?\d+|\p{L}[\p{L}\p{N}]*)/gu;

// Course problems also spell Greek letters out: "omega_X = 2 omega_Y", "the angle theta", "2*pi*r",
// "Delta x". A name is drawn as its letter where it is plainly a symbol: it carries a subscript or a
// power, it is itself a subscript, it stands in a product or a formula ("0.5 * alpha * t^2",
// "alpha = 3.2", "cos(phi)", "2 pi"), or it follows Delta. On its own, only names that are not also
// everyday words are drawn as letters ("omega", "theta"; not "alpha" or "pi", so "alpha decay" and
// "pi day" stay as written). "Delta x" and "Delta_theta" are the change in x and in theta: Δx, Δθ.
// This runs on text nodes of the parsed Markdown (remarkSubSup), never on the raw source, so links,
// code, maths, HTML and the stars of **bold** are out of its reach.
const GREEK: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  theta: "θ",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  phi: "φ",
  omega: "ω",
  Delta: "Δ",
  Gamma: "Γ",
  Lambda: "Λ",
  Phi: "Φ",
  Omega: "Ω",
  Sigma: "Σ",
};
const NAMES = Object.keys(GREEK).join("|");
const ALONE = "omega|theta|lambda|rho|tau|epsilon|phi|kappa|Phi";
// Not the tail of a word, an address, a tag or a command, nor of a hyphenated word or a path
// ("pre-theta", "/lessons/theta"); a minus sign or a division before it is fine ("-tau_f", "T/mu").
const NOT_PATH = "(?<!/[\\p{L}\\p{N}_-]+/)";
const START = `(?<![\\p{L}\\p{N}.#@\\\\&])(?<![\\p{L}\\p{N}]-)${NOT_PATH}`;
// Not the head of a longer word or of a hyphenated one ("omega-3"); a digit may follow ("theta1").
const END = "(?![\\p{L}]|-[\\p{L}\\p{N}])";
const OPERAND = "[\\p{L}\\p{N})\\]]";
const GREEK_SYMBOL = new RegExp(
  [
    // "Delta x", "Delta_theta", "delta_t": a change, not a subscript.
    `${START}Delta[ _](?=(?:${NAMES}|\\p{L})\\d*(?![\\p{L}]))`,
    `${START}delta[ _](?=\\p{L}\\d*(?![\\p{L}]))`,
    // "eps0" is how the course files write the permittivity of free space.
    `${START}(eps)(?=0(?![\\p{L}\\p{N}]))`,
    // Before a subscript, a power, a product, an equals sign, its argument, a division by a number
    // or another symbol, a variable with a script ("pi R^2"), "rad", or a force ("Sigma F").
    `${START}(${NAMES})(?=[_^]|\\s?[*·]\\s?[\\p{L}\\p{N}(]| = |\\(|\\s?/\\s?(?:[\\d(]|${NAMES})| \\p{L}[_^]| rad(?![\\p{L}])| F(?![\\p{L}]))`,
    // As a subscript or power, after Delta, in a product, after an operator, inside a function, or
    // named by the quantity before it ("angular acceleration alpha").
    `${NOT_PATH}(?<=[_^{Δ]|(?:acceleration|angle|density) |${OPERAND}\\s?[*·]\\s?|[+/=]\\s?|\\p{L}\\(|\\d ?(?=pi|Omega))(${NAMES})${END}`,
    // On its own.
    `${START}(${ALONE})${END}`,
  ].join("|"),
  "gu",
);
const MAYBE_GREEK = new RegExp(`${NAMES}|eps0`);

/** Spelled-out Greek letter names in plain text, drawn as letters (see above). */
export function greekSymbols(text: string): string {
  if (!MAYBE_GREEK.test(text)) return text;
  // Twice: in "omega*theta" the second name only follows a product once the first is drawn.
  const once = (t: string) =>
    t.replace(GREEK_SYMBOL, (_m, eps?: string, a?: string, b?: string, c?: string) => {
      if (eps) return "ε_";
      const name = a ?? b ?? c;
      return name ? GREEK[name] : "Δ";
    });
  return once(once(text));
}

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
      out.push({
        type: "text",
        value: m[4].replace(/^\{|\}$/g, ""),
        data: { hName: m[3] === "_" ? "sub" : "sup" },
      });
    }
    last = at + m[0].length;
  }
  if (!out.length) return null;
  if (last < value.length) out.push({ type: "text", value: value.slice(last) });
  return out;
}

/** remark plugin: Greek letter names (greekSymbols), then subscripts and powers (splitSubSup). */
export function remarkSubSup() {
  const walk = (node: MdNode) => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" && typeof child.value === "string") {
        const value = greekSymbols(child.value);
        return splitSubSup(value) ?? (value === child.value ? [child] : [{ ...child, value }]);
      }
      walk(child);
      return [child];
    });
  };
  return (tree: MdNode) => walk(tree);
}
