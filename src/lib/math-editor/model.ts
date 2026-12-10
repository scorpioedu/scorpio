// The structured math model behind the math input: a small tree of atoms (characters, symbols,
// fractions, scripts, roots) with a cursor, the typing rules ("3/4" makes a fraction, "^" a
// power, "alpha" becomes α), and LaTeX in and out. Saved answers stay plain `$…$` LaTeX, so the
// grader and the markdown renderer never see this model. DOM-free so it can be unit tested.

export type Atom =
  | { k: "ch"; v: string }
  | { k: "sym"; cmd: string }
  | { k: "frac"; num: Block; den: Block; cmd?: "dfrac" | "tfrac" }
  /** `bare`: written without braces (`x^2`, `30^\circ`), printed that way while it stays one atom. */
  | { k: "sup"; body: Block; bare?: boolean }
  | { k: "sub"; body: Block; bare?: boolean }
  | { k: "sqrt"; body: Block; index?: Block }
  /** An accent over its body: \vec by default, or \hat, \bar, \overline. */
  | { k: "vec"; body: Block; cmd?: "hat" | "bar" | "overline" }
  | { k: "text"; cmd: string; v: string }
  | { k: "raw"; latex: string };

export interface Block {
  atoms: Atom[];
}

export interface Cursor {
  block: Block;
  i: number;
}

// ─── Symbol tables ────────────────────────────────────────────────────────────

const GREEK_LOWER = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "varepsilon",
  "zeta",
  "eta",
  "theta",
  "vartheta",
  "iota",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "pi",
  "rho",
  "sigma",
  "tau",
  "upsilon",
  "phi",
  "varphi",
  "chi",
  "psi",
  "omega",
];
const GREEK_UPPER = [
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Xi",
  "Pi",
  "Sigma",
  "Phi",
  "Psi",
  "Omega",
];
export const GREEK = new Set([...GREEK_LOWER, ...GREEK_UPPER]);

const BIN = new Set(["pm", "mp", "times", "cdot", "div"]);
const REL = new Set([
  "le",
  "leq",
  "ge",
  "geq",
  "ne",
  "neq",
  "approx",
  "sim",
  "propto",
  "equiv",
  "to",
  "rightarrow",
  "leftarrow",
  "Rightarrow",
  "implies",
  "perp",
  "parallel",
]);
const BIG_OP = new Set(["int", "iint", "oint", "sum", "prod", "lim"]);
const FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "arcsin",
  "arccos",
  "arctan",
  "ln",
  "log",
  "exp",
]);
const OTHER_SYMS = new Set([
  "infty",
  "circ",
  "degree",
  "partial",
  "nabla",
  "hbar",
  "ell",
  "angle",
  "triangle",
  "ldots",
  "cdots",
  "dots",
  "therefore",
  "because",
  "quad",
  "qquad",
  "prime",
]);
const TEXT_CMDS = new Set(["text", "mathrm", "textrm", "mathit", "operatorname"]);
/** Control symbols that stand alone: `\,` `\;` `\%` and friends. */
const CONTROL_SYMBOLS = new Set([",", ";", ":", "!", " ", "%", "#", "&", "{", "}", "_", "$"]);

export const KNOWN_SYMS = new Set([
  ...GREEK,
  ...BIN,
  ...REL,
  ...BIG_OP,
  ...FUNCTIONS,
  ...OTHER_SYMS,
]);

/** Names typed without a backslash inside math that turn into a symbol (MathQuill style). */
const AUTO_NAMES = [
  ...GREEK_LOWER.filter(
    (n) => !["iota", "nu", "xi", "upsilon", "varepsilon", "vartheta", "varphi"].includes(n),
  ),
  ...GREEK_UPPER.filter((n) => n !== "Xi"),
  "sin",
  "cos",
  "tan",
  "ln",
  "log",
  "infty",
  "partial",
  "nabla",
  "hbar",
];
const AUTO_SQRT = "sqrt";

const UNICODE_TO_SYM: Record<string, string> = {
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  µ: "mu",
  ν: "nu",
  ξ: "xi",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
  Γ: "Gamma",
  Δ: "Delta",
  Θ: "Theta",
  Λ: "Lambda",
  Ξ: "Xi",
  Π: "Pi",
  Σ: "Sigma",
  Φ: "Phi",
  Ψ: "Psi",
  Ω: "Omega",
  "×": "times",
  "·": "cdot",
  "÷": "div",
  "±": "pm",
  "∓": "mp",
  "≤": "le",
  "≥": "ge",
  "≠": "ne",
  "≈": "approx",
  "∝": "propto",
  "≡": "equiv",
  "→": "rightarrow",
  "←": "leftarrow",
  "⇒": "Rightarrow",
  "∞": "infty",
  "°": "circ",
  "∂": "partial",
  "∇": "nabla",
  ℏ: "hbar",
  "∫": "int",
  "∑": "sum",
  "∏": "prod",
  "∠": "angle",
  "⊥": "perp",
  "∥": "parallel",
  "∴": "therefore",
  "∵": "because",
};
export const symForUnicode = (c: string): string | undefined => UNICODE_TO_SYM[c];

/** Display glyph for a symbol, used in speech and toolbars. */
export const SYM_GLYPH: Record<string, string> = Object.fromEntries(
  Object.entries(UNICODE_TO_SYM).map(([g, s]) => [s, g]),
);

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const block = (atoms: Atom[] = []): Block => ({ atoms });

/** The editable child blocks of an atom, in reading order. */
export function childBlocks(a: Atom): Block[] {
  switch (a.k) {
    case "frac":
      return [a.num, a.den];
    case "sqrt":
      return a.index ? [a.index, a.body] : [a.body];
    case "sup":
    case "sub":
    case "vec":
      return [a.body];
    default:
      return [];
  }
}

interface ParentInfo {
  atom: Atom;
  parent: Block;
  index: number;
}

function findParent(root: Block, target: Block): ParentInfo | undefined {
  for (let index = 0; index < root.atoms.length; index++) {
    const atom = root.atoms[index];
    for (const child of childBlocks(atom)) {
      if (child === target) return { atom, parent: root, index };
      const deeper = findParent(child, target);
      if (deeper) return deeper;
    }
  }
  return undefined;
}

const isLetter = (c: string) => /^[A-Za-z]$/.test(c);
const isDigit = (c: string) => /^[0-9]$/.test(c);

/** Atoms that can sit in a fraction's numerator when "/" is typed after them. */
function isOperandAtom(a: Atom): boolean {
  switch (a.k) {
    case "ch":
      return /^[A-Za-z0-9.']$/.test(a.v);
    case "sym":
      return GREEK.has(a.cmd) || ["infty", "hbar", "ell", "partial", "nabla"].includes(a.cmd);
    case "text":
      return false;
    default:
      return true;
  }
}

const isScript = (a: Atom | undefined) => !!a && (a.k === "sup" || a.k === "sub");

// ─── LaTeX out ────────────────────────────────────────────────────────────────

export interface RenderIds {
  /** Atom n is drawn inside `data-mfa="n"`. */
  atoms: { block: Block; index: number }[];
  /** Empty block n is drawn as a placeholder inside `data-mfe="n"`. */
  empties: Block[];
}

/** LaTeX for a block. With `ids`, every atom is wrapped in \htmlData so the editor can find it. */
export function toLatex(b: Block, ids?: RenderIds): string {
  if (ids && b.atoms.length === 0) {
    ids.empties.push(b);
    return `\\htmlData{mfe=${ids.empties.length - 1}}{\\phantom{0}}`;
  }
  let out = "";
  b.atoms.forEach((a, index) => {
    let piece = atomLatex(a, b, index, ids);
    if (ids && a.k !== "sup" && a.k !== "sub") {
      ids.atoms.push({ block: b, index });
      const wrapped = `\\htmlData{mfa=${ids.atoms.length - 1}}{${piece}}`;
      piece = wrapClass(a, wrapped);
    }
    // A control word needs a space before a following letter: "\alpha x", not "\alphax".
    if (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z0-9]/.test(piece)) out += " ";
    out += piece;
  });
  return out;
}

/** Keeps operator spacing when an atom is wrapped for editing. */
function wrapClass(a: Atom, wrapped: string): string {
  if (a.k === "ch") {
    if ("+-".includes(a.v)) return `\\mathbin{${wrapped}}`;
    if ("=<>".includes(a.v)) return `\\mathrel{${wrapped}}`;
    if (a.v === ",") return `\\mathpunct{${wrapped}}`;
  }
  if (a.k === "sym") {
    if (BIN.has(a.cmd)) return `\\mathbin{${wrapped}}`;
    if (REL.has(a.cmd)) return `\\mathrel{${wrapped}}`;
    if (BIG_OP.has(a.cmd) || FUNCTIONS.has(a.cmd)) return `\\mathop{${wrapped}}`;
  }
  return wrapped;
}

const isPrime = (a: Atom | undefined) => a?.k === "ch" && a.v === "'";

/**
 * Whether the script or prime at `index` can't join the scripts already on its base, as KaTeX
 * reads them: one subscript and one superscript per base, a prime counts as a superscript and
 * must come before "^", and after "x'_0" nothing superscript-like may follow.
 */
function needsBase(parent: Block, index: number): boolean {
  let start = index;
  while (start > 0) {
    const p = parent.atoms[start - 1];
    if (p.k !== "sup" && p.k !== "sub" && !isPrime(p)) break;
    start--;
  }
  let sub = false;
  let sup = false;
  let primeBeforeSub = false;
  for (let j = start; j <= index; j++) {
    const a = parent.atoms[j];
    const bad =
      a.k === "sub"
        ? sub
        : a.k === "sup"
          ? sup || (sub && primeBeforeSub)
          : sup || (sub && primeBeforeSub);
    if (bad) {
      if (j === index) return true;
      // This one starts a fresh base; carry on from there.
      sub = a.k === "sub";
      sup = a.k === "sup";
      primeBeforeSub = isPrime(a);
      continue;
    }
    if (a.k === "sub") sub = true;
    else if (a.k === "sup") sup = true;
    else if (!sub) primeBeforeSub = true;
  }
  return false;
}

function atomLatex(a: Atom, parent: Block, index: number, ids?: RenderIds): string {
  switch (a.k) {
    case "ch":
      if ("%#&".includes(a.v)) return `\\${a.v}`;
      // A prime KaTeX can't attach to the last base ("x^{2}'") gets a group of its own.
      if (a.v === "'" && needsBase(parent, index)) return "{'}";
      return a.v;
    case "sym":
      return `\\${a.cmd}`;
    case "frac":
      return `\\${a.cmd ?? "frac"}{${toLatex(a.num, ids)}}{${toLatex(a.den, ids)}}`;
    case "sup":
    case "sub": {
      const mark = a.k === "sup" ? "^" : "_";
      // A script needs something to sit on: at the start of a block, or where KaTeX can't attach
      // it to the last base ("x^{2}^{3}", left when what sat between was deleted), an empty one.
      const base = index === 0 || needsBase(parent, index) ? "{}" : "";
      let body = toLatex(a.body, ids);
      if (ids) {
        ids.atoms.push({ block: parent, index });
        body = `\\htmlData{mfa=${ids.atoms.length - 1}}{${body}}`;
      }
      const only = a.body.atoms.length === 1 ? a.body.atoms[0] : undefined;
      if (
        !ids &&
        a.bare &&
        only &&
        (only.k === "sym" || (only.k === "ch" && /^[A-Za-z0-9]$/.test(only.v)))
      ) {
        return `${base}${mark}${body}`;
      }
      return `${base}${mark}{${body}}`;
    }
    case "sqrt":
      return a.index
        ? `\\sqrt[${toLatex(a.index, ids)}]{${toLatex(a.body, ids)}}`
        : `\\sqrt{${toLatex(a.body, ids)}}`;
    case "vec":
      return `\\${a.cmd ?? "vec"}{${toLatex(a.body, ids)}}`;
    case "text":
      return `\\${a.cmd}{${a.v}}`;
    case "raw":
      return parent.atoms.length === 1 ? a.latex : `{${a.latex}}`;
  }
}

// ─── LaTeX in ─────────────────────────────────────────────────────────────────

type Token = { t: "cmd"; v: string } | { t: "ch"; v: string };

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const word = src.slice(i + 1).match(/^[A-Za-z]+/);
      if (word) {
        out.push({ t: "cmd", v: word[0] });
        i += 1 + word[0].length;
      } else {
        out.push({ t: "cmd", v: src[i + 1] ?? "" });
        i += 2;
      }
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    out.push({ t: "ch", v: c });
    i++;
  }
  return out;
}

class ParseError extends Error {}

/**
 * Parses LaTeX into a block. Anything outside the supported subset becomes one raw atom, so the
 * original LaTeX is kept exactly and still renders.
 */
export function parseLatex(src: string): Block {
  try {
    const p = new Parser(src);
    const b = p.block();
    if (p.pos < p.toks.length) throw new ParseError("trailing");
    return b;
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    return src.trim() ? block([{ k: "raw", latex: src }]) : block();
  }
}

class Parser {
  toks: Token[];
  pos = 0;
  constructor(private src: string) {
    this.toks = tokenize(src);
  }

  private peek(): Token | undefined {
    return this.toks[this.pos];
  }

  block(stop?: string): Block {
    const atoms: Atom[] = [];
    while (this.pos < this.toks.length) {
      const t = this.peek()!;
      if (t.t === "ch" && t.v === stop) break;
      if (t.t === "ch" && (t.v === "}" || t.v === "]")) {
        if (stop) break;
        throw new ParseError("unbalanced");
      }
      this.atom(atoms);
    }
    return block(atoms);
  }

  /** `{…}` as a block, or a single token as a one-atom block. */
  private arg(): Block {
    const t = this.peek();
    if (!t) throw new ParseError("missing argument");
    if (t.t === "ch" && t.v === "{") {
      this.pos++;
      const b = this.block("}");
      this.expect("}");
      return b;
    }
    const atoms: Atom[] = [];
    this.atom(atoms, true);
    return block(atoms);
  }

  private expect(v: string) {
    const t = this.peek();
    if (!t || t.t !== "ch" || t.v !== v) throw new ParseError(`expected ${v}`);
    this.pos++;
  }

  /** The raw text inside `{…}`, braces balanced, for \text and friends. */
  private rawArg(): string {
    const t = this.peek();
    if (!t || t.t !== "ch" || t.v !== "{") throw new ParseError("expected {");
    // Read from the source so spaces inside \text{ m/s} survive.
    const start = this.sourceIndexOf(this.pos);
    let depth = 0;
    for (let j = start; j < this.src.length; j++) {
      const c = this.src[j];
      if (c === "\\") {
        j++;
        continue;
      }
      if (c === "{") depth++;
      if (c === "}" && --depth === 0) {
        const inner = this.src.slice(start + 1, j);
        // Skip the tokens we just read through.
        const end = j + 1;
        while (this.pos < this.toks.length && this.sourceIndexOf(this.pos) < end) this.pos++;
        return inner;
      }
    }
    throw new ParseError("unclosed text");
  }

  private sourceIndexes?: number[];
  private sourceIndexOf(tokenIndex: number): number {
    if (!this.sourceIndexes) {
      const idx: number[] = [];
      let i = 0;
      while (i < this.src.length) {
        const c = this.src[i];
        if (c === "\\") {
          idx.push(i);
          const word = this.src.slice(i + 1).match(/^[A-Za-z]+/);
          i += word ? 1 + word[0].length : 2;
          continue;
        }
        if (/\s/.test(c)) {
          i++;
          continue;
        }
        idx.push(i);
        i++;
      }
      this.sourceIndexes = idx;
    }
    return this.sourceIndexes[tokenIndex] ?? this.src.length;
  }

  private atom(into: Atom[], single = false) {
    const t = this.toks[this.pos++];
    if (t.t === "ch") {
      if (t.v === "{") {
        // A group: keep it only when flattening cannot change the meaning.
        const inner = this.block("}");
        this.expect("}");
        if (inner.atoms.length > 1) throw new ParseError("group");
        into.push(...inner.atoms);
        return;
      }
      if ((t.v === "^" || t.v === "_") && !single) {
        const next = this.peek();
        const bare = !(next && next.t === "ch" && next.v === "{");
        const body = this.arg();
        const k = t.v === "^" ? "sup" : "sub";
        // Two scripts of the same kind on one base is a KaTeX error; keep it raw.
        let j = into.length - 1;
        while (j >= 0 && isScript(into[j])) {
          if (into[j].k === k) throw new ParseError("double script");
          j--;
        }
        into.push(bare ? { k, body, bare } : { k, body });
        return;
      }
      if ("^_&$~".includes(t.v) || t.v === "]" || t.v === "}") throw new ParseError("unexpected");
      into.push({ k: "ch", v: t.v });
      return;
    }
    const cmd = t.v;
    if (CONTROL_SYMBOLS.has(cmd)) {
      if ("%#&".includes(cmd)) into.push({ k: "ch", v: cmd });
      else into.push({ k: "sym", cmd });
      return;
    }
    if (single && !KNOWN_SYMS.has(cmd) && !TEXT_CMDS.has(cmd)) {
      throw new ParseError("complex single argument");
    }
    switch (cmd) {
      case "frac":
      case "dfrac":
      case "tfrac": {
        const num = this.arg();
        const den = this.arg();
        into.push(cmd === "frac" ? { k: "frac", num, den } : { k: "frac", num, den, cmd });
        return;
      }
      case "sqrt": {
        let index: Block | undefined;
        const next = this.peek();
        if (next && next.t === "ch" && next.v === "[") {
          this.pos++;
          index = this.block("]");
          this.expect("]");
        }
        into.push(index ? { k: "sqrt", body: this.arg(), index } : { k: "sqrt", body: this.arg() });
        return;
      }
      case "vec":
        into.push({ k: "vec", body: this.arg() });
        return;
      case "hat":
      case "bar":
      case "overline":
        into.push({ k: "vec", body: this.arg(), cmd });
        return;
      case "text":
      case "mathrm":
      case "textrm":
      case "mathit":
      case "operatorname":
        into.push({ k: "text", cmd, v: this.rawArg() });
        return;
    }
    if (KNOWN_SYMS.has(cmd)) {
      into.push({ k: "sym", cmd });
      return;
    }
    throw new ParseError(`unknown command ${cmd}`);
  }
}

// ─── Editing ──────────────────────────────────────────────────────────────────

export type BoundaryHit = "left" | "right" | undefined;

/** A math expression being edited, with its cursor. */
export class MathModel {
  root: Block;
  cursor: Cursor;

  constructor(latex = "") {
    this.root = parseLatex(latex);
    this.cursor = { block: this.root, i: this.root.atoms.length };
  }

  latex(): string {
    return toLatex(this.root);
  }

  isEmpty(): boolean {
    return this.root.atoms.length === 0;
  }

  /** Puts the cursor at the very start or end of the expression. */
  home(end: boolean) {
    this.cursor = { block: this.root, i: end ? this.root.atoms.length : 0 };
  }

  private get atoms() {
    return this.cursor.block.atoms;
  }

  private parentOf(b: Block) {
    return b === this.root ? undefined : findParent(this.root, b);
  }

  private insert(a: Atom) {
    this.atoms.splice(this.cursor.i, 0, a);
    this.cursor.i++;
  }

  /** Enters an atom's first or last editable block. */
  private enter(a: Atom, atEnd: boolean): boolean {
    const blocks = childBlocks(a);
    if (!blocks.length) return false;
    const b = atEnd ? blocks[blocks.length - 1] : blocks[0];
    this.cursor = { block: b, i: atEnd ? b.atoms.length : 0 };
    return true;
  }

  // ── Typing ──

  /** Types one character with the math typing rules. */
  type(c: string) {
    if (c === "/") return this.fraction(true);
    if (c === "^" || c === "_") {
      // "v_0^2": a power typed at the end of a subscript belongs to the base, and the reverse.
      const p = this.parentOf(this.cursor.block);
      const other = c === "^" ? "sub" : "sup";
      if (p?.atom.k === other && this.cursor.i === this.atoms.length && this.atoms.length) {
        this.exitBlock();
      }
      return this.script(c === "^" ? "sup" : "sub");
    }
    if (c === "*") return this.insert({ k: "sym", cmd: "cdot" });
    if ('\\$~{}"'.includes(c) || /\s/.test(c)) return;
    const prev = this.atoms[this.cursor.i - 1];
    if (c === "=" && prev?.k === "ch" && "<>!".includes(prev.v)) {
      const cmd = prev.v === "<" ? "le" : prev.v === ">" ? "ge" : "ne";
      this.atoms[this.cursor.i - 1] = { k: "sym", cmd };
      return;
    }
    if (c === ">" && prev?.k === "ch" && prev.v === "-") {
      this.atoms[this.cursor.i - 1] = { k: "sym", cmd: "rightarrow" };
      return;
    }
    const sym = symForUnicode(c);
    if (sym) return this.insert({ k: "sym", cmd: sym });
    if (c === "²" || c === "³") {
      this.script("sup");
      this.insert({ k: "ch", v: c === "²" ? "2" : "3" });
      return this.exitBlock();
    }
    this.insert({ k: "ch", v: c === "−" ? "-" : c });
    if (isLetter(c)) this.autoName();
  }

  /** Turns a just-typed name ("theta", "sqrt") into its symbol or structure. */
  private autoName() {
    const atoms = this.atoms;
    let j = this.cursor.i;
    let letters = "";
    while (j > 0) {
      const a = atoms[j - 1];
      if (a.k !== "ch" || !isLetter(a.v)) break;
      letters = a.v + letters;
      j--;
    }
    if (letters.endsWith(AUTO_SQRT)) {
      atoms.splice(this.cursor.i - 4, 4);
      this.cursor.i -= 4;
      const s: Atom = { k: "sqrt", body: block() };
      this.insert(s);
      this.cursor = { block: s.body, i: 0 };
      return;
    }
    let best = "";
    for (const name of AUTO_NAMES) {
      if (letters.endsWith(name) && name.length > best.length) best = name;
    }
    if (!best) return;
    atoms.splice(this.cursor.i - best.length, best.length, { k: "sym", cmd: best });
    this.cursor.i -= best.length - 1;
  }

  /** "/" : a fraction whose numerator is what was typed just before the cursor. */
  fraction(takeOperand: boolean) {
    const atoms = this.atoms;
    const end = this.cursor.i;
    let start = end;
    if (takeOperand) {
      while (start > 0) {
        const a = atoms[start - 1];
        if (a.k === "ch" && a.v === ")") {
          // Take a whole bracket group.
          let depth = 0;
          let j = start - 1;
          for (; j >= 0; j--) {
            const b = atoms[j];
            if (b.k === "ch" && b.v === ")") depth++;
            if (b.k === "ch" && b.v === "(" && --depth === 0) break;
          }
          if (j < 0) break;
          start = j;
          continue;
        }
        if (!isOperandAtom(a)) break;
        start--;
      }
    }
    const num = block(atoms.splice(start, end - start));
    const frac: Atom = { k: "frac", num, den: block() };
    atoms.splice(start, 0, frac);
    this.cursor = num.atoms.length > 0 ? { block: frac.den, i: 0 } : { block: num, i: 0 };
  }

  /** "^" or "_": a script on the atom before the cursor, or into the one already there. */
  script(k: "sup" | "sub") {
    const atoms = this.atoms;
    let s = this.cursor.i;
    while (s > 0 && isScript(atoms[s - 1])) s--;
    let e = this.cursor.i;
    while (e < atoms.length && isScript(atoms[e])) e++;
    for (let j = s; j < e; j++) {
      const a = atoms[j];
      if (a.k === k) {
        this.cursor = { block: a.body, i: a.body.atoms.length };
        return;
      }
    }
    const body = block();
    this.insert({ k, body });
    this.cursor = { block: body, i: 0 };
  }

  sqrt() {
    const a: Atom = { k: "sqrt", body: block() };
    this.insert(a);
    this.cursor = { block: a.body, i: 0 };
  }

  vec() {
    const a: Atom = { k: "vec", body: block() };
    this.insert(a);
    this.cursor = { block: a.body, i: 0 };
  }

  symbol(cmd: string) {
    this.insert({ k: "sym", cmd });
  }

  /** "× 10ⁿ" with the cursor in the exponent. */
  timesTenPower() {
    this.insert({ k: "sym", cmd: "times" });
    this.insert({ k: "ch", v: "1" });
    this.insert({ k: "ch", v: "0" });
    this.script("sup");
  }

  /** Inserts LaTeX at the cursor (a toolbar template), keeping the cursor after it. */
  insertLatex(latex: string) {
    for (const a of parseLatex(latex).atoms) this.insert(a);
  }

  // ── Moving ──

  /** Leaves the current block to just after its structure. False at the top level. */
  exitBlock(): boolean {
    const p = this.parentOf(this.cursor.block);
    if (!p) return false;
    this.cursor = { block: p.parent, i: p.index + 1 };
    return true;
  }

  /** At the end of a power or subscript. */
  cursorInScriptEnd(): boolean {
    const p = this.parentOf(this.cursor.block);
    return (
      !!p &&
      (p.atom.k === "sup" || p.atom.k === "sub") &&
      this.cursor.i === this.cursor.block.atoms.length
    );
  }

  atTopEnd(): boolean {
    return this.cursor.block === this.root && this.cursor.i === this.root.atoms.length;
  }

  left(): boolean {
    const { block: b, i } = this.cursor;
    if (i > 0) {
      const a = b.atoms[i - 1];
      if (!this.enter(a, true)) this.cursor.i--;
      return true;
    }
    const p = this.parentOf(b);
    if (!p) return false;
    const blocks = childBlocks(p.atom);
    const at = blocks.indexOf(b);
    if (at > 0) this.cursor = { block: blocks[at - 1], i: blocks[at - 1].atoms.length };
    else this.cursor = { block: p.parent, i: p.index };
    return true;
  }

  right(): boolean {
    const { block: b, i } = this.cursor;
    if (i < b.atoms.length) {
      const a = b.atoms[i];
      if (!this.enter(a, false)) this.cursor.i++;
      return true;
    }
    const p = this.parentOf(b);
    if (!p) return false;
    const blocks = childBlocks(p.atom);
    const at = blocks.indexOf(b);
    if (at < blocks.length - 1) this.cursor = { block: blocks[at + 1], i: 0 };
    else this.cursor = { block: p.parent, i: p.index + 1 };
    return true;
  }

  /** Up from a denominator to its numerator (down is the reverse). */
  vertical(up: boolean): boolean {
    let b = this.cursor.block;
    for (let p = this.parentOf(b); p; b = p.parent, p = this.parentOf(b)) {
      if (p.atom.k === "frac" && (up ? p.atom.den === b : p.atom.num === b)) {
        const target = up ? p.atom.num : p.atom.den;
        this.cursor = { block: target, i: target.atoms.length };
        return true;
      }
    }
    return false;
  }

  // ── Deleting ──

  /** Backspace. Returns "left" when the cursor is already at the very start. */
  backspace(): BoundaryHit {
    const { block: b, i } = this.cursor;
    if (i > 0) {
      const a = b.atoms[i - 1];
      // Step into a structure that still has something in it; an empty one goes in one press.
      if (childBlocks(a).some((c) => c.atoms.length)) {
        this.enter(a, true);
        return;
      }
      b.atoms.splice(i - 1, 1);
      this.cursor.i--;
      return;
    }
    const p = this.parentOf(b);
    if (!p) return "left";
    const blocks = childBlocks(p.atom);
    const at = blocks.indexOf(b);
    if (p.atom.k === "frac" && at === 1) {
      this.cursor = { block: p.atom.num, i: p.atom.num.atoms.length };
      return;
    }
    // At the start of a structure: take it apart and keep what was inside.
    const kept = blocks.flatMap((x) => x.atoms);
    p.parent.atoms.splice(p.index, 1, ...kept);
    const before = blocks.slice(0, at).reduce((n, x) => n + x.atoms.length, 0);
    this.cursor = { block: p.parent, i: p.index + before };
    return;
  }

  /** Forward delete. Returns "right" at the very end. */
  deleteForward(): BoundaryHit {
    const { block: b, i } = this.cursor;
    if (i < b.atoms.length) {
      const a = b.atoms[i];
      if (childBlocks(a).some((c) => c.atoms.length)) {
        this.enter(a, false);
        return;
      }
      b.atoms.splice(i, 1);
      return;
    }
    if (!this.parentOf(b)) return "right";
    this.right();
    return;
  }

  /** Where the cursor is, as a path of indexes, for tests. */
  cursorPath(): string {
    const parts: string[] = [];
    let b = this.cursor.block;
    for (let p = this.parentOf(b); p; b = p.parent, p = this.parentOf(b)) {
      parts.unshift(`${p.index}.${childBlocks(p.atom).indexOf(b)}`);
    }
    parts.push(String(this.cursor.i));
    return parts.join("/");
  }
}

// ─── Speech ───────────────────────────────────────────────────────────────────

const SPOKEN: Record<string, string> = {
  times: "times",
  cdot: "times",
  div: "divided by",
  pm: "plus or minus",
  le: "less than or equal to",
  leq: "less than or equal to",
  ge: "greater than or equal to",
  geq: "greater than or equal to",
  ne: "not equal to",
  neq: "not equal to",
  approx: "approximately",
  infty: "infinity",
  circ: "degrees",
  degree: "degrees",
  to: "goes to",
  rightarrow: "arrow",
  partial: "partial",
  nabla: "del",
  int: "integral",
  sum: "sum",
  hbar: "h bar",
  propto: "proportional to",
};

/** A plain spoken reading for screen readers: "3 over 4", "x squared". */
export function toSpeech(b: Block): string {
  const words: string[] = [];
  for (const a of b.atoms) {
    switch (a.k) {
      case "ch":
        words.push(a.v === "-" ? "minus" : a.v === "+" ? "plus" : a.v === "=" ? "equals" : a.v);
        break;
      case "sym":
        words.push(SPOKEN[a.cmd] ?? a.cmd);
        break;
      case "frac":
        words.push(`${toSpeech(a.num) || "blank"} over ${toSpeech(a.den) || "blank"}`);
        break;
      case "sup": {
        const s = toSpeech(a.body);
        words.push(s === "2" ? "squared" : `to the power ${s || "blank"}`);
        break;
      }
      case "sub":
        words.push(`sub ${toSpeech(a.body) || "blank"}`);
        break;
      case "sqrt":
        words.push(`square root of ${toSpeech(a.body) || "blank"}`);
        break;
      case "vec":
        words.push(`vector ${toSpeech(a.body)}`);
        break;
      case "text":
        words.push(a.v);
        break;
      case "raw":
        words.push(a.latex);
        break;
    }
  }
  // Join digit runs: "1 2 . 5" reads as "12.5".
  return words
    .join(" ")
    .replace(/(\d|\.) (?=[\d.])/g, "$1")
    .trim();
}

export { isDigit };
