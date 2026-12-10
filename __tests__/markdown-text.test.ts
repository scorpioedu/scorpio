/**
 * Product stars in problem text ("m*v*d") must reach the screen as typed, not turn into italics,
 * while real emphasis, math and code are left alone (src/lib/markdown-text.ts), and the render
 * check (src/lib/content/render-check.ts) must flag what would show wrong.
 */
import { tidyPlainMath, splitSubSup } from "@/lib/markdown-text";
import { checkText as check } from "@/lib/content/render-check";

// Hand-built hast trees; the checker only reads type, tagName, value, properties and children.
const checkText = (source: string, tree: object, messages: string[], kind: "inline" | "block") =>
  check(source, tree as Parameters<typeof check>[1], messages, kind);

describe("tidyPlainMath", () => {
  it("draws a * between two operands as a product dot", () => {
    expect(tidyPlainMath("m*v*d")).toBe("m·v·d");
    expect(tidyPlainMath("k*Q/(2*pi*R^2)")).toBe("k·Q/(2·pi·R^2)");
    expect(tidyPlainMath("12.2 kg*m/s")).toBe("12.2 kg·m/s");
    expect(tidyPlainMath("(2.70*10^6)*t")).toBe("(2.70×10^6)·t");
  });

  it("draws sqrt(…) as a root sign", () => {
    expect(tidyPlainMath("sqrt(2)*m*v")).toBe("√2·m·v");
    expect(tidyPlainMath("v = sqrt(2*g*h)")).toBe("v = √(2·g·h)");
    expect(tidyPlainMath("v(t) = sqrt( (2*P_0*t)/m )")).toBe("v(t) = √((2·P_0·t)/m)");
    expect(tidyPlainMath("$\\sqrt{2}$ and `sqrt(x)`")).toBe("$\\sqrt{2}$ and `sqrt(x)`");
  });

  it("leaves emphasis, spaced stars, math and code alone", () => {
    for (const s of [
      "**bold** and *italic*",
      "pi * mv",
      "$a*b$ and $$x*y$$",
      "`a*b` stays code",
      "```dg\nfn 0.8*sqrt(x) 0..12\n```",
      "no stars at all",
    ]) {
      expect(tidyPlainMath(s)).toBe(s);
    }
    expect(tidyPlainMath("**F**=ma")).toBe("**F**=ma");
  });
});

describe("checkText", () => {
  const p = (children: object[]) => ({
    type: "root",
    children: [{ type: "element", tagName: "p", children }],
  });
  const text = (value: string) => ({ type: "text", value });

  it("passes plain text that shows as typed", () => {
    expect(checkText("m*v*d", p([text("m*v*d")]), [], "inline")).toEqual([]);
    expect(checkText("m*v*d", p([text("m·v·d")]), [], "inline")).toEqual([]);
  });

  it("flags KaTeX errors, raw TeX and eaten markdown", () => {
    const err = p([
      {
        type: "element",
        tagName: "span",
        properties: { className: ["katex-error"], title: "ParseError" },
        children: [text("\\frac{1}{2")],
      },
    ]);
    expect(checkText("$\\frac{1}{2$", err, [], "inline").map((f) => f.kind)).toContain(
      "katex-error",
    );
    expect(checkText("\\frac{a}{b}", p([text("\\frac{a}{b}")]), [], "inline")[0].kind).toBe(
      "raw-tex",
    );
    expect(checkText("a $x", p([text("a $x")]), [], "inline")[0].kind).toBe("raw-tex");
    const em = p([text("m"), { type: "element", tagName: "em", children: [text("v")] }, text("d")]);
    const kinds = checkText("m*v*d", em, [], "inline").map((f) => f.kind);
    expect(kinds).toEqual(expect.arrayContaining(["markdown", "lost-text"]));
  });

  it("does not count math or money as raw TeX", () => {
    const math = p([
      {
        type: "element",
        tagName: "span",
        properties: { className: ["katex"] },
        children: [text("\\frac12")],
      },
    ]);
    expect(checkText("$\\frac12$", math, [], "inline")).toEqual([]);
    expect(checkText("costs $5", p([text("costs $5")]), [], "inline")).toEqual([]);
  });
});

describe("splitSubSup", () => {
  const shown = (s: string) =>
    (splitSubSup(s) ?? [{ type: "text", value: s }])
      .map((n) =>
        n.data?.hName === "sub"
          ? `<sub>${n.value}</sub>`
          : n.data?.hName === "sup"
            ? `<sup>${n.value}</sup>`
            : n.value,
      )
      .join("");
  it("draws plain-text subscripts and powers", () => {
    expect(shown("K_A = 2 K_B")).toBe("K<sub>A</sub> = 2 K<sub>B</sub>");
    expect(shown("(1/2)M v_f^2")).toBe("(1/2)M v<sub>f</sub><sup>2</sup>");
    expect(shown("(2v)^2 and 10^-5")).toBe("(2v)<sup>2</sup> and 10<sup>-5</sup>");
  });
  it("keeps a letter after a number out of the script", () => {
    expect(shown("L d^2q/dt^2")).toBe("L d<sup>2</sup>q/dt<sup>2</sup>");
    expect(shown("a neutron (^1_0n)")).toBe("a neutron (<sup>1</sup><sub>0</sub>n)");
  });
  it("draws nuclide notation", () => {
    expect(shown("polonium-210 (^210_84Po)")).toBe("polonium-210 (<sup>210</sup><sub>84</sub>Po)");
    expect(shown("an electron (^0_-1e)")).toBe("an electron (<sup>0</sup><sub>-1</sub>e)");
  });
  it("leaves Delta_theta as typed", () => {
    expect(shown("-tau_f * Delta_theta")).toBe("-tau<sub>f</sub> * Delta_theta");
    expect(shown("v_max and L_hoop")).toBe("v<sub>max</sub> and L<sub>hoop</sub>");
  });
  it("leaves a lone _ or ^ alone", () => {
    expect(splitSubSup("fill in the _ blank ^ here")).toBeNull();
    expect(splitSubSup("no markers")).toBeNull();
  });
});
