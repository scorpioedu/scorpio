import { domToValue, valueToHTML } from "./markdown";

// Jest runs in node here, so build just enough of a DOM for domToValue to walk.
class FakeElement {
  childNodes: FakeNode[];
  parentElement: FakeElement | null = null;
  nodeType = 1;
  constructor(
    public tagName: string,
    private attrs: Record<string, string> = {},
    children: FakeNode[] = [],
  ) {
    this.childNodes = children;
    for (const c of children) if (c instanceof FakeElement) c.parentElement = this;
  }
  get children() {
    return this.childNodes.filter((c): c is FakeElement => c instanceof FakeElement);
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  hasAttribute(n: string) {
    return n in this.attrs;
  }
  getAttribute(n: string) {
    return this.attrs[n] ?? null;
  }
}
type FakeNode = FakeElement | { nodeType: 3; textContent: string };

beforeAll(() => {
  (globalThis as Record<string, unknown>).Node = { TEXT_NODE: 3 };
  (globalThis as Record<string, unknown>).HTMLElement = FakeElement;
});

const text = (t: string): FakeNode => ({ nodeType: 3, textContent: t });
const chip = (latex: string) => new FakeElement("SPAN", { "data-math": latex });
const box = (...children: FakeNode[]) =>
  domToValue(new FakeElement("DIV", {}, children) as unknown as HTMLElement);

describe("domToValue", () => {
  it("saves a chip as $…$", () => {
    expect(box(text("v = "), chip("\\frac{3}{4}"), text(" m/s"))).toBe("v = $\\frac{3}{4}$ m/s");
  });

  it("joins chips that touch, so the value never holds $$", () => {
    expect(box(text("= "), chip("\\infty"), chip("\\circ"), chip("\\int"))).toBe(
      "= $\\infty \\circ \\int$",
    );
  });

  it("keeps chips apart when anything sits between them", () => {
    expect(box(chip("x"), text(" "), chip("y"))).toBe("$x$ $y$");
  });

  it("treats a zero-width space between chips as touching", () => {
    expect(box(chip("a"), text("​"), chip("b"))).toBe("$a b$");
  });

  it("skips empty chips", () => {
    expect(box(text("a"), chip(" "), text("b"))).toBe("ab");
  });
});

describe("typed text that markdown would misread", () => {
  it.each([
    ["a $ sign", [text("costs $5 and "), chip("x")], "costs \\$5 and $x$"],
    ["a backslash just before math", [text("a \\"), chip("x")], "a \\\\$x$"],
    ["two backslashes before math", [text("a \\\\"), chip("x")], "a \\\\\\\\$x$"],
    ["a backslash before a $", [text("\\$5")], "\\\\\\$5"],
    ["a backtick", [text("`"), chip("x"), text("`")], "\\`$x$\\`"],
    ["a tag-like <", [text("<b> "), chip("x")], "\\<b> $x$"],
    ["a plain <", [text("a < b")], "a < b"],
    ["leading indentation", [text("    "), chip("x")], "$x$"],
  ])("%s", (_, nodes, expected) => {
    expect(box(...(nodes as FakeNode[]))).toBe(expected);
  });

  it("joins a chip that starts with a prime using {}", () => {
    expect(box(chip("x^{2}"), chip("'"))).toBe("$x^{2}{}'$");
  });
});

describe("loading a saved value back", () => {
  const chipsOf = (html: string) =>
    [...html.matchAll(/data-math="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

  it.each([
    ["costs \\$5 and $x$", ["x"]],
    ["a \\\\$x$", ["x"]],
    ["\\`$x$\\`", ["x"]],
    ["\\<b> $x$", ["x"]],
    ["$a \\\\ b$", ["a \\\\ b"]], // a LaTeX line break inside math is kept
  ])("%s", (value, chips) => {
    expect(chipsOf(valueToHTML(value))).toEqual(chips);
  });

  it("shows escaped characters as typed", () => {
    expect(valueToHTML("costs \\$5")).toContain("costs $5");
    expect(valueToHTML("\\<b>")).toContain("&lt;b&gt;");
    expect(valueToHTML("a \\\\")).toContain("a \\");
  });
});

// Found by mapping every saved question and answer (prod, emulator and course content) through
// load + save: these used to be rewritten whenever a teacher edited a question.
describe("existing markdown the editor doesn't model is kept as written", () => {
  const fence = '```dg\nmotion dt=1\nobj "Cart X" v0=1 n=4\n```';
  const el = (tag: string, attrs: Record<string, string> = {}, ...kids: FakeNode[]) =>
    new FakeElement(tag, attrs, kids);

  it("loads a diagram fence as a locked block", () => {
    const html = valueToHTML(`Which cart?\n\n${fence}`);
    expect(html).toContain('class="md-raw md-raw-block"');
    expect(html).toContain('data-raw="```dg\nmotion dt=1\nobj &quot;Cart X&quot; v0=1 n=4\n```"');
  });

  it("saves a locked block byte for byte", () => {
    expect(
      box(
        el("DIV", {}, text("Which cart?")),
        el("DIV", {}, el("BR")),
        el("DIV", {}, el("SPAN", { "data-raw": fence })),
      ),
    ).toBe(`Which cart?\n\n${fence}`);
  });

  it("keeps inline code locked", () => {
    expect(valueToHTML("run `x$y` now")).toContain('data-raw="`x$y`"');
  });

  it("keeps display math as $$…$$", () => {
    expect(valueToHTML("$$J = \\int F\\,dt$$")).toContain("data-display");
    expect(box(el("SPAN", { "data-math": "J = \\int F", "data-display": "" }))).toBe(
      "$$J = \\int F$$",
    );
    expect(box(el("SPAN", { "data-math": "a", "data-display": "" }), chip("b"))).toBe("$$a$$ $b$");
  });

  it("keeps a numbered list's own numbers, with no extra blank lines", () => {
    expect(valueToHTML("1. one\n2. two")).toContain(
      '<li data-n="1">one</li><li data-n="2">two</li>',
    );
    const list = el("OL", {}, el("LI", { "data-n": "3" }, text("c")), el("LI", {}, text("d")));
    expect(box(el("DIV", {}, text("Steps:")), list)).toBe("Steps:\n3. c\n4. d");
  });

  it("doesn't add a line break for a last empty line", () => {
    expect(box(el("DIV", {}, text("a")), el("DIV", {}, el("BR")))).toBe("a\n");
  });
});
