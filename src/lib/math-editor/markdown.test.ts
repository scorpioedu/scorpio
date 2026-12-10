import { MathModel } from "./model";
import { textTrigger, valueToHTML } from "./markdown";

/** What typing `c` after `before` turns into: the LaTeX of the new math, or a marker. */
function after(before: string, c: string) {
  const t = textTrigger(before, c);
  if (!t) return undefined;
  if (t.kind === "text") return `text:${t.text}`;
  if (t.kind === "chip") return `chip:${t.latex}${t.after ? `+${t.after}` : ""} (-${t.remove})`;
  const m = new MathModel(t.latex);
  t.then(m);
  return `${m.latex()} (-${t.remove})`;
}

describe("starting math from plain text", () => {
  it.each([
    ["v = 3", "/", "\\frac{3}{} (-1)"],
    ["12.5", "/", "\\frac{12.5}{} (-4)"],
    ["12.5 m", "/", undefined], // units stay as written
    ["and", "/", undefined],
    ["x", "^", "x^{} (-1)"],
    ["10", "^", "10^{} (-2)"],
    ["9.8 m/s", "^", "s^{} (-1)"],
    ["1/2 mv", "^", "mv^{} (-2)"],
    ["kinetic", "_", "c_{} (-1)"],
    ["K", "_", "K_{} (-1)"],
    ["and p", "_", "p_{} (-1)"],
    ["θ", "_", "\\theta_{} (-1)"],
    ["word ", "_", undefined], // _italic_ still types
    ["a sqr", "t", "\\sqrt{} (-3)"],
    ["\\thet", "a", "\\theta (-5)"],
    ["\\le", " ", "chip:\\le+  (-3)"], // could have grown into \leq, so it waits
    ["\\fra", "c", "\\frac{}{} (-4)"],
    ["3.0", "*", "text:×"],
    ["a", "*", undefined],
    ["cost $x", "^", undefined], // inside hand-typed $…$
    ["cost $x^2", "$", "chip:x^2 (-4)"],
    ["costs $5 or ", "$", undefined], // a space inside the dollars: still text
    ["$^", "$", undefined], // KaTeX can't render it: stays text
    ["$a\\", "$", undefined],
  ])("%j then %j", (before, c, expected) => {
    expect(after(before, c)).toBe(expected);
  });
});

describe("markdown into the editor", () => {
  it("does not italicise p_X … p_Y", () => {
    const html = valueToHTML("How does p_Y compare to p_X?");
    expect(html).not.toContain("<em>");
    expect(html).toContain("p_Y compare to p_X");
  });

  it("still shows _italic_ and **bold**", () => {
    const html = valueToHTML("an _italic_ and **bold** word");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<strong>bold</strong>");
  });

  it("turns $…$ into math chips that keep their LaTeX", () => {
    const html = valueToHTML("v = $\\frac{3}{4}$ m/s and $p_X$");
    expect(html).toContain('data-math="\\frac{3}{4}"');
    expect(html).toContain('data-math="p_X"');
    expect(html).toContain("katex");
  });

  it("escapes HTML in text and in LaTeX", () => {
    const html = valueToHTML('a <b> & $x<"y"$');
    expect(html).toContain("a &lt;b&gt; &amp;");
    expect(html).toContain('data-math="x&lt;&quot;y&quot;"');
  });
});
