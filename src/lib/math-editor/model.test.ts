import katex from "katex";
import { MathModel, parseLatex, toLatex, toSpeech, type RenderIds } from "./model";

const typed = (keys: string, start = "") => {
  const m = new MathModel(start);
  for (const c of keys) m.type(c);
  return m;
};

// MathML without the source annotation: the same tree means the same maths.
const html = (latex: string) =>
  katex
    .renderToString(latex, { output: "mathml", throwOnError: false, strict: "ignore" })
    .replace(/<annotation[\s\S]*?<\/annotation>/, "");

describe("typing rules", () => {
  it.each([
    ["3/4", "\\frac{3}{4}", "0.1/1"],
    ["12.5/4", "\\frac{12.5}{4}", "0.1/1"],
    ["2x/3", "\\frac{2x}{3}", "0.1/1"],
    ["(a+b)/2", "\\frac{(a+b)}{2}", "0.1/1"],
    ["a+b/2", "a+\\frac{b}{2}", "2.1/1"],
    ["/", "\\frac{}{}", "0.0/0"],
    ["x^2", "x^{2}", "1.0/1"],
    ["v_0", "v_{0}", "1.0/1"],
    ["x_0^2", "x_{0}^{2}", "2.0/1"],
    ["x^2_0", "x^{2}_{0}", "2.0/1"],
    ["e^x^2", "e^{x^{2}}", "1.0/1.0/1"],
    ["v_0^2", "v_{0}^{2}", "2.0/1"],
    ["sqrt2", "\\sqrt{2}", "0.0/1"],
    ["theta", "\\theta", "1"],
    ["Delta x", "\\Delta x", "2"],
    ["beta", "\\beta", "1"],
    ["phi", "\\phi", "1"],
    ["omega_0", "\\omega_{0}", "1.0/1"],
    ["2*3", "2\\cdot 3", "3"],
    ["a<=b", "a\\le b", "3"],
    ["a>=b", "a\\ge b", "3"],
    ["a!=b", "a\\ne b", "3"],
    ["a->b", "a\\rightarrow b", "3"],
    ["sin x", "\\sin x", "2"],
    ["10%", "10\\%", "3"],
    ["m/s", "\\frac{m}{s}", "0.1/1"],
    ["x²", "x^{2}", "2"],
    ["5 θ", "5\\theta", "2"],
  ])("%s → %s", (keys, latex, cursor) => {
    // Spaces are handled by the field (they leave a block), so the model skips them here.
    const m = typed(keys.replace(/ /g, ""));
    expect(m.latex()).toBe(latex);
    expect(m.cursorPath()).toBe(cursor);
  });

  it("space leaves the denominator: 3/4 then more", () => {
    const m = typed("3/4");
    expect(m.exitBlock()).toBe(true);
    expect(m.atTopEnd()).toBe(true);
    m.type("+");
    m.type("1");
    expect(m.latex()).toBe("\\frac{3}{4}+1");
  });

  it("toolbar structures put the cursor in the first empty box", () => {
    const m = new MathModel();
    m.fraction(false);
    m.type("1");
    m.right();
    m.type("2");
    expect(m.latex()).toBe("\\frac{1}{2}");
    const t = typed("3.0");
    t.timesTenPower();
    t.type("8");
    expect(t.latex()).toBe("3.0\\times 10^{8}");
  });

  it("moves through structures with arrows and leaves at the edges", () => {
    const m = typed("3/4");
    expect(m.left()).toBe(true); // to the start of the denominator
    expect(m.cursorPath()).toBe("0.1/0");
    expect(m.left()).toBe(true); // to the end of the numerator
    expect(m.cursorPath()).toBe("0.0/1");
    m.left();
    m.left(); // before the fraction
    expect(m.cursorPath()).toBe("0");
    expect(m.left()).toBe(false);
    m.home(true);
    expect(m.right()).toBe(false);
  });

  it("up and down move between numerator and denominator", () => {
    const m = typed("12/34");
    expect(m.vertical(true)).toBe(true);
    expect(m.cursorPath()).toBe("0.0/2");
    expect(m.vertical(true)).toBe(false);
    expect(m.vertical(false)).toBe(true);
    expect(m.cursorPath()).toBe("0.1/2");
  });

  it("backspace steps into structures and takes empty ones apart", () => {
    const m = typed("3/4");
    m.backspace(); // removes 4
    expect(m.latex()).toBe("\\frac{3}{}");
    m.backspace(); // denominator start → end of numerator
    expect(m.cursorPath()).toBe("0.0/1");
    m.home(false);
    m.right(); // into the numerator
    m.backspace(); // at numerator start: unwrap
    expect(m.latex()).toBe("3");
    expect(m.backspace()).toBe("left");
  });

  it("backspace after a filled power goes into it", () => {
    const m = typed("x^2");
    m.exitBlock();
    m.backspace();
    expect(m.cursorPath()).toBe("1.0/1");
    m.backspace();
    m.backspace();
    expect(m.latex()).toBe("x");
  });
});

// LaTeX already in assignments and answers, including what the old chip builder wrote.
const CORPUS = [
  "\\frac{3}{4}",
  "x^2",
  "x^{2}",
  "v_0",
  "v_{0}^{2}",
  "1.2 \\times 10^{3}",
  "3.0\\times10^8",
  "\\sqrt{2gh}",
  "\\sqrt[3]{27}",
  "\\vec{F}",
  "\\vec{F}_{net} = m\\vec{a}",
  "\\Delta x = v_0 t + \\frac{1}{2} a t^2",
  "\\theta = 30^\\circ",
  "\\mu_k",
  "K_A + U_A = K_B + U_B",
  "p_X",
  "\\omega = 2\\pi f",
  "F = \\frac{G m_1 m_2}{r^2}",
  "\\tau = rF\\sin\\theta",
  "9.8 \\text{ m/s}^2",
  "12.5\\,\\text{m/s}",
  "\\mathrm{kg\\cdot m/s}",
  "\\int_0^1 x\\,dx",
  "\\sum_{i=1}^{n} F_i",
  "\\frac{\\partial V}{\\partial x}",
  "a \\le b",
  "50\\%",
  "\\frac{1}{2}mv^2",
  "\\dfrac{a}{b}",
  "{}^{14}C",
  "E = mc^2",
  "\\lambda = \\frac{h}{p}",
  "\\left( \\frac{a}{b} \\right)",
  "\\begin{aligned} a &= b \\end{aligned}",
  "x^{a}^{b}",
  "\\overline{x}",
  "\\hat{x}",
  "v_\\text{max}",
  "\\mathcal{E}",
];

describe("LaTeX round trip", () => {
  it.each(CORPUS)("%s renders the same after parse and print", (src) => {
    const printed = toLatex(parseLatex(src));
    expect(html(printed)).toBe(html(src));
  });

  it("keeps unsupported LaTeX exactly as written", () => {
    for (const src of [
      "\\left( \\frac{a}{b} \\right)",
      "\\begin{aligned} a &= b \\end{aligned}",
      "\\mathcal{E}",
    ]) {
      expect(toLatex(parseLatex(src))).toBe(src);
    }
  });

  it("prints a stable form: printing twice changes nothing", () => {
    for (const src of CORPUS) {
      const once = toLatex(parseLatex(src));
      expect(toLatex(parseLatex(once))).toBe(once);
    }
  });

  it("typed then saved then reopened gives the same expression", () => {
    const m = typed("v_0^2/2");
    const reopened = new MathModel(m.latex());
    expect(reopened.latex()).toBe(m.latex());
  });

  it("edit-mode LaTeX renders and lists every atom", () => {
    const m = typed("3/");
    const ids: RenderIds = { atoms: [], empties: [] };
    const latex = toLatex(m.root, ids);
    expect(ids.empties).toHaveLength(1);
    expect(ids.atoms.length).toBe(2);
    const out = katex.renderToString(latex, { trust: true, strict: "ignore", throwOnError: true });
    expect(out).toContain('data-mfe="0"');
    expect(out).toContain('data-mfa="0"');
  });
});

describe("speech", () => {
  it.each([
    ["\\frac{3}{4}", "3 over 4"],
    ["x^{2}", "x squared"],
    ["12.5\\times 10^{3}", "12.5 times 10 to the power 3"],
    ["\\sqrt{2}", "square root of 2"],
    ["v_{0}", "v sub 0"],
  ])("%s reads as %s", (latex, words) => {
    expect(toSpeech(parseLatex(latex))).toBe(words);
  });
});

describe("primes and scripts KaTeX would reject", () => {
  const renders = (latex: string) => () => katex.renderToString(latex, { throwOnError: true });
  it.each([
    ["x'_{0}^{2}", "x'_{0}{}^{2}"],
    ["x'_{0}'", "x'_{0}{'}"],
    ["x^{2}_{0}'", "x^{2}_{0}{'}"],
    ["x^{2}'^{3}", "x^{2}{'}^{3}"],
    // Kept as written: these are fine already.
    ["x'^{2}", "x'^{2}"],
    ["x_{0}'^{2}", "x_{0}'^{2}"],
    ["f'(x)", "f'(x)"],
  ])("%s prints as %s, renders and stays stable", (src, expected) => {
    const out = toLatex(parseLatex(src));
    expect(out).toBe(expected);
    expect(renders(out)).not.toThrow();
    expect(toLatex(parseLatex(out))).toBe(out);
  });

  it("a power typed after a prime that follows a power gets its own base", () => {
    const m = new MathModel("x^{2}");
    m.type("'");
    expect(m.latex()).toBe("x^{2}{'}");
    m.type("^");
    m.type("3");
    expect(m.latex()).toBe("x^{2}{'}^{3}");
    expect(renders(m.latex())).not.toThrow();
  });

  it("two powers left side by side by a delete still render", () => {
    const m = new MathModel("x^{2}a^{3}");
    m.root.atoms.splice(2, 1); // what deleting the "a" leaves
    expect(m.latex()).toBe("x^{2}{}^{3}");
    expect(renders(m.latex())).not.toThrow();
  });

  it("spaces typed in math are ignored", () => {
    const m = new MathModel();
    for (const c of "a b") m.type(c);
    expect(m.latex()).toBe("ab");
  });
});
