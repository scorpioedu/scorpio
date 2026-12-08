/**
 * The data-flow list and the awareness triangle name the AI provider that actually runs: Gemini
 * with the switch unset, Claude (with its mark) only when NEXT_PUBLIC_AI_PROVIDER is "claude".
 */
import { renderToStaticMarkup } from "react-dom/server";

import { AwarenessTriangle } from "../src/components/awareness-triangle";
import { DataFlow } from "../src/components/data-flow";

const saved = process.env.NEXT_PUBLIC_AI_PROVIDER;
afterEach(() => {
  if (saved === undefined) delete process.env.NEXT_PUBLIC_AI_PROVIDER;
  else process.env.NEXT_PUBLIC_AI_PROVIDER = saved;
});

describe("with the switch unset", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_AI_PROVIDER;
  });

  test("data flow names Google as the AI company and never Anthropic", () => {
    const html = renderToStaticMarkup(<DataFlow audience="student" />);
    expect(html).toContain("Google (Gemini");
    expect(html).not.toContain("Anthropic");
  });

  test("triangle says Gemini and does not draw the Claude mark", () => {
    const html = renderToStaticMarkup(<AwarenessTriangle />);
    expect(html).toContain("Gemini");
    expect(html).not.toContain("Claude");
    expect(html).not.toContain("#D97757");
  });
});

describe("on Claude", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_AI_PROVIDER = "claude";
  });

  test("data flow names Anthropic and Claude Haiku 5.5", () => {
    const html = renderToStaticMarkup(<DataFlow audience="student" />);
    expect(html).toContain("Anthropic (Claude Haiku 5.5)");
    expect(html).not.toContain("Gemini");
  });

  test("triangle draws the Claude mark", () => {
    const html = renderToStaticMarkup(<AwarenessTriangle compact />);
    expect(html).toContain("Claude");
    expect(html).toContain("#D97757");
  });
});

describe("audience", () => {
  test("students do not see the payment row; teachers do", () => {
    expect(renderToStaticMarkup(<DataFlow audience="student" />)).not.toContain("Polar");
    expect(renderToStaticMarkup(<DataFlow audience="teacher" />)).toContain("Polar");
  });

  test("every audience is told where data is stored", () => {
    for (const audience of ["student", "teacher", "everyone"] as const) {
      expect(renderToStaticMarkup(<DataFlow audience={audience} />)).toContain(
        "Google Cloud, United States",
      );
    }
  });
});

describe("docs diagrams follow the provider too", () => {
  // Imported here so next/image is only loaded for these tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const figures = require("../src/components/docs-figures");

  test("data-flow diagram: Google with the switch unset, Anthropic on Claude", () => {
    delete process.env.NEXT_PUBLIC_AI_PROVIDER;
    const gemini = renderToStaticMarkup(<figures.DataFlowDiagram />);
    expect(gemini).toContain("Google Cloud, United States");
    expect(gemini).not.toContain("Anthropic");
    process.env.NEXT_PUBLIC_AI_PROVIDER = "claude";
    expect(renderToStaticMarkup(<figures.DataFlowDiagram />)).toContain("Anthropic");
  });

  test("hint journey names the running model", () => {
    delete process.env.NEXT_PUBLIC_AI_PROVIDER;
    expect(renderToStaticMarkup(<figures.HintJourney />)).toContain("Gemini");
    process.env.NEXT_PUBLIC_AI_PROVIDER = "claude";
    expect(renderToStaticMarkup(<figures.HintJourney />)).toContain("Claude Haiku 5.5");
  });
});

describe("AI company data terms", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PROVIDER_DATA_TERMS } = require("../src/lib/ai/provider-data-terms");

  test("every statement links to the company's own https page", () => {
    for (const id of ["claude", "gemini"] as const) {
      expect(PROVIDER_DATA_TERMS[id].terms.length).toBeGreaterThan(0);
      for (const item of PROVIDER_DATA_TERMS[id].terms) {
        expect(item.source.href).toMatch(
          id === "claude"
            ? /^https:\/\/[a-z.]*(anthropic|claude)\.com\//
            : /^https:\/\/ai\.google\.dev\//,
        );
      }
    }
  });

  test("never claims text is not kept at all", () => {
    const all = JSON.stringify(PROVIDER_DATA_TERMS).toLowerCase();
    expect(all).not.toMatch(/not (kept|retained|stored) at all|never (kept|stored)|zero retention/);
  });
});
