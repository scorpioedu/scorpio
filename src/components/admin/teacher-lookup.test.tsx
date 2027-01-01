import { renderToStaticMarkup } from "react-dom/server";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { PendingReview } from "./access-review";
import { LookupEvidence } from "./teacher-lookup";

jest.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
  expect(authenticatedFetch).not.toHaveBeenCalled();
});

test.each([
  ["mock", "true", true],
  ["off", "true", false],
  ["mock", "false", false],
  ["live", "true", false],
])("lookup mode %s and emulator flag %s require explicit opt-in", (mode, emulator, visible) => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NEXT_PUBLIC_TEACHER_LOOKUP: mode,
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: emulator,
  });
  const review = jest.fn();
  const html = renderToStaticMarkup(
    <PendingReview
      request={{
        id: "demo",
        name: "Alex Rivera",
        email: "alex@demo.example",
        institution: "Demo High School",
        role: "high_school_teacher",
        message: null,
        status: "pending",
        createdAt: null,
        reviewedAt: null,
        generatedCode: null,
      }}
      busy={false}
      onReview={review}
    />,
  );
  expect(html.includes("Run deeper verification")).toBe(visible);
  expect(html.includes("Simulation only")).toBe(visible);
  expect(html).toContain("Decision reason");
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Approve<\/button>/);
  expect(review).not.toHaveBeenCalled();
});

const report = {
  mode: "mock" as const,
  checkedAt: "2026-12-31T20:00:00Z",
  cached: true,
  summary: "Sample evidence.",
  sources: [{ url: "https://demo.example/staff", title: "Demo School" }],
  findings: [{ text: "Matching name.", sourceUrl: "https://demo.example/staff" }],
};

test.each([
  ["strong", "Strong affiliation evidence"],
  ["partial", "Partial affiliation evidence"],
  ["conflicting", "Conflicting evidence"],
] as const)("shows %s evidence with timestamp and local citations only", (outcome, label) => {
  const html = renderToStaticMarkup(<LookupEvidence result={{ ...report, outcome }} />);
  expect(html).toContain(label);
  expect(html).toContain("Cached result");
  expect(html).toContain(report.checkedAt);
  expect(html).toContain(report.sources[0].url);
  expect(html).toContain(report.findings[0].text);
  expect(html).toMatch(/href="#([^"]+)"[^>]*>Source 1<\/a>.*id="\1"/);
  expect(html).not.toMatch(/href="https|<button/);
});

test("an inconclusive check stays neutral without uncited findings or external actions", () => {
  const html = renderToStaticMarkup(
    <LookupEvidence result={{ ...report, outcome: "inconclusive", cached: false, sources: [] }} />,
  );
  expect(html).toContain("Missing evidence is no reason to reject");
  expect(html).not.toMatch(/Cached result|Matching name|<a |<button/);
});
