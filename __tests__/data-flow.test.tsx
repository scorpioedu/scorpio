import { renderToStaticMarkup } from "react-dom/server";

import { AwarenessTriangle } from "../src/components/awareness-triangle";
import { DataFlow } from "../src/components/data-flow";
import { PROVIDER_DATA_TERMS } from "../src/lib/ai/provider-data-terms";
import SchoolsPage from "../src/app/(docs)/schools/page";
import PrivacyPage from "../src/app/(docs)/privacy/page";

jest.mock("../src/components/halftone-illustration.module.css", () => ({}));

const saved = process.env.NEXT_PUBLIC_AI_PROVIDER;
afterEach(() => {
  if (saved === undefined) delete process.env.NEXT_PUBLIC_AI_PROVIDER;
  else process.env.NEXT_PUBLIC_AI_PROVIDER = saved;
});

describe.each([undefined, "gemini", "claude"])(
  "provider disclosure with legacy switch %p",
  (value) => {
    beforeEach(() => {
      if (value === undefined) delete process.env.NEXT_PUBLIC_AI_PROVIDER;
      else process.env.NEXT_PUBLIC_AI_PROVIDER = value;
    });

    test("school and privacy disclosures identify only Claude for automatic grading", () => {
      for (const page of [<SchoolsPage key="schools" />, <PrivacyPage key="privacy" />]) {
        const html = renderToStaticMarkup(page);
        expect(html).toContain("automatic grader use only Anthropic");
        expect(html).toContain("Claude API");
        expect(html).not.toMatch(/Gemini|Vertex AI|ai\.google\.dev/);
      }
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
  },
);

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

  test("the diagram distinguishes cloud storage from Anthropic processing", () => {
    const diagram = renderToStaticMarkup(<figures.DataFlowDiagram />);
    expect(diagram).toContain("Google Cloud, United States");
    expect(diagram).toContain("Anthropic");
    expect(diagram).not.toMatch(/Gemini|Vertex AI/);
  });

  test("hint journey names the running model", () => {
    expect(renderToStaticMarkup(<figures.HintJourney />)).toContain("Claude Haiku 5.5");
  });
});

describe("AI company data terms", () => {
  test("every statement links to Anthropic’s own HTTPS pages", () => {
    expect(Object.keys(PROVIDER_DATA_TERMS)).toEqual(["claude"]);
    expect(PROVIDER_DATA_TERMS.claude.terms.length).toBeGreaterThan(0);
    for (const item of PROVIDER_DATA_TERMS.claude.terms) {
      expect(item.source.href).toMatch(/^https:\/\/[a-z.]*(anthropic|claude)\.com\//);
    }
  });

  test("never claims text is not kept at all", () => {
    const all = JSON.stringify(PROVIDER_DATA_TERMS).toLowerCase();
    expect(all).not.toMatch(/not (kept|retained|stored) at all|never (kept|stored)|zero retention/);
  });
});
