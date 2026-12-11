/**
 * Product stars in problem text ("m*v*d") must reach the screen as typed, not turn into italics,
 * while real emphasis, math and code are left alone (src/lib/markdown-text.ts), and the render
 * check (src/lib/content/render-check.ts) must flag what would show wrong.
 */
import { greekSymbols, remarkSubSup, tidyPlainMath, splitSubSup } from "@/lib/markdown-text";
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

describe("Greek letter names and braced subscripts", () => {
  // What a text node of the parsed Markdown ends up as.
  const show = (t: string) => {
    const text = greekSymbols(tidyPlainMath(t));
    return (splitSubSup(text) ?? [{ type: "text", value: text }])
      .map((n) => (n.data ? `<${String(n.data.hName)}:${n.value}>` : n.value))
      .join("");
  };

  it("draws a name as its letter where it is plainly a symbol", () => {
    expect(show("omega_X = 2 omega_Y")).toBe("ω<sub:X> = 2 ω<sub:Y>");
    expect(show("K = (1/2)*I*omega^2")).toBe("K = (1/2)·I·ω<sup:2>");
    expect(show("tau = I*alpha")).toBe("τ = I·α");
    expect(show("mu_k*m*g")).toBe("μ<sub:k>·m·g");
    expect(show("the angular speed omega")).toBe("the angular speed ω");
    expect(show("a constant angular acceleration alpha. Point X")).toBe(
      "a constant angular acceleration α. Point X",
    );
    expect(show("charge density sigma at P")).toBe("charge density σ at P");
    expect(show("k*Q/(2*pi*R^2)")).toBe("k·Q/(2·π·R<sup:2>)");
    expect(show("K_alpha and J_theta")).toBe("K<sub:α> and J<sub:θ>");
  });

  it("reads formulas written with spaces the same way", () => {
    expect(show("T = 2 * pi * sqrt(L / g)")).toBe("T = 2 * π * √(L / g)");
    expect(show("0.5 * alpha * t^2")).toBe("0.5 * α * t<sup:2>");
    expect(show("alpha = 3.2 rad/s^2")).toBe("α = 3.2 rad/s<sup:2>");
    expect(show("x(t) = A cos(omega*t + phi)")).toBe("x(t) = A cos(ω·t + φ)");
    expect(show("mu_0/(2 pi)")).toBe("μ<sub:0>/(2 π)");
    expect(show("Phi = B * A * cos(phi)")).toBe("Φ = B * A * cos(φ)");
    expect(show("kappa*eps0*A/d")).toBe("κ·ε<sub:0>·A/d");
  });

  it("a minus sign or a division is not a word boundary", () => {
    expect(show("-tau_f * theta")).toBe("-τ<sub:f> * θ");
    expect(show("2*pi/omega and v/lambda")).toBe("2·π/ω and v/λ");
    expect(show("theta = pi/2")).toBe("θ = π/2");
    expect(show("sqrt(T/mu)")).toBe("√(T/μ)");
    expect(show("theta1 and theta2")).toBe("θ1 and θ2");
    expect(show("pi R^2 B and pi rad")).toBe("π R<sup:2> B and π rad");
    expect(show("from -pi/2 to +pi/2")).toBe("from -π/2 to +π/2");
    expect(show("sigma/(2*epsilon_0) and sigma/epsilon_0")).toBe("σ/(2·ε<sub:0>) and σ/ε<sub:0>");
    expect(show("q_enc/eps0 and v_thick/mu_thin")).toBe(
      "q<sub:enc>/ε<sub:0> and v<sub:thick>/μ<sub:thin>",
    );
    expect(show("Sigma F_x = m * a")).toBe("ΣF<sub:x> = m * a".replace("ΣF", "Σ F"));
    expect(show("0.5013 Omega")).toBe("0.5013 Ω");
    expect(show("delta K = -delta U")).toBe("ΔK = -ΔU");
  });

  it("Delta before a symbol is a change", () => {
    expect(show("Delta_theta = omega*t")).toBe("Δθ = ω·t");
    expect(show("Delta x = x_f - x_i")).toBe("Δx = x<sub:f> - x<sub:i>");
    expect(show("m*g*Delta y")).toBe("m·g·Δy");
    expect(show("k * delta_x")).toBe("k * Δx");
    expect(show("Delta theta")).toBe("Δθ");
  });

  it("leaves everyday words, addresses and commands alone", () => {
    for (const plain of [
      "an alpha particle in beta testing",
      "alpha decay, beta-minus, beta-plus and gamma rays",
      "pi day at the Mississippi delta",
      "Delta Air Lines and the Nile delta",
      "see /lessons/theta-and-omega",
      "omega-3 and me@theta.org with #omega",
      "a rhombus, a muon and Tau Ceti",
      "list: alpha,beta,gamma",
      "\\omega and &theta;",
    ])
      expect(show(plain)).toBe(plain);
  });

  it("takes a script in braces whole, and a power after it", () => {
    expect(show("v_{t,X} = 2 v_{t,Y}")).toBe("v<sub:t,X> = 2 v<sub:t,Y>");
    expect(show("10^{-3} m")).toBe("10<sup:-3> m");
    expect(show("v_{t,X}^2")).toBe("v<sub:t,X><sup:2>");
  });

  it("only touches the text of the parsed Markdown: not links, code, maths or bold markers", () => {
    type Node = {
      type: string;
      value?: string;
      children?: Node[];
      data?: Record<string, unknown>;
    };
    const text = (value: string): Node => ({ type: "text", value });
    const tree: Node = {
      type: "root",
      children: [
        { type: "strong", children: [text("alpha decay")] },
        { type: "link", children: [text("omega_0 notes")] },
        { type: "inlineCode", value: "omega" },
        { type: "inlineMath", value: "\\omega" },
        { type: "paragraph", children: [text("so omega_0 = 2*pi*f")] },
      ],
    };
    remarkSubSup()(tree);
    const flat = (n: Node): string =>
      n.children ? n.children.map(flat).join("") : (n.value ?? "");
    expect(tree.children!.map(flat)).toEqual([
      "alpha decay",
      "omega_0 notes",
      "omega",
      "\\omega",
      "so ω0 = 2*π*f",
    ]);
  });
});
