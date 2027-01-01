import {
  EVIDENCE_LABELS,
  submittedDomain,
  teacherEvidence,
  type ListingObservation,
} from "./teacher-evidence";

const now = new Date("2027-02-01T12:00:00Z");
const request = {
  name: "Synthetic Test Applicant",
  email: "synthetic-fixture@washoeschools.net",
  institution: "Damonte Ranch High School",
  role: "high_school_teacher",
};
const observed: ListingObservation = {
  name: "match",
  email: "match",
  institution: "match",
  role: "match",
  checkedAt: now.toISOString(),
};

describe("institutional domains", () => {
  test("normalizes case, international domain names and equivalent Unicode", () => {
    expect(submittedDomain("  Ü+tag@BÜCHER.example ")).toBe("xn--bcher-kva.example");
    expect(submittedDomain("x@bu\u0308cher.example")).toBe("xn--bcher-kva.example");
    expect(submittedDomain("x@xn--bcher-kva.example")).toBe("xn--bcher-kva.example");
    expect(submittedDomain("x@学校.example")).toMatch(/^xn--[a-z0-9]+\.example$/);
  });

  test.each([
    "x@@washoeschools.net",
    "x@washoeschools.net/path",
    "x@washoeschools.net:443",
    "x@%77ashoeschools.net",
    "x@ｗashoeschools.net",
    "x@-school.example",
    "x@school..example",
    "x@127.0.0.1",
    "x@school.example.",
    "x@" + "a".repeat(64) + ".example",
  ])("rejects ambiguous or malformed addresses (%s)", (email) => {
    expect(submittedDomain(email)).toBeNull();
  });

  test.each([
    "washoeschools.net.example",
    "notwashoeschools.net",
    "staff.washoeschools.net",
    "washоeschools.net", // Cyrillic о
    "unr.education",
    "stanford.edu.example",
  ])("does not match a lookalike or subdomain (%s)", (domain) => {
    expect(
      teacherEvidence(
        { ...request, email: "user@" + domain, institution: "Unlisted school" },
        observed,
        now,
      ),
    ).toMatchObject({
      domainKind: "unknown",
      outcome: "insufficient",
      links: [],
      freshness: "unchecked",
    });
  });
});

describe("human review of professional affiliation", () => {
  test("a reviewed domain and institution alone cannot establish affiliation", () => {
    const result = teacherEvidence(
      {
        ...request,
        email: "fixture@WASHOESCHOOLS.net",
        institution: " Damonte   Ranch HS ",
      },
      undefined,
      now,
    );
    expect(result).toMatchObject({
      outcome: "insufficient",
      domain: "washoeschools.net",
      domainKind: "staff",
      checkedAt: now.toISOString(),
      freshness: "unchecked",
    });
    expect(result.directoryReviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(result.links[0].url).toBe(
      "https://damonteranch.washoeschools.net/our-school/staff-directory",
    );
  });

  test("a partial legacy record remains reviewable without inferring a match", () => {
    const legacy = JSON.parse('{"role":"high_school_teacher"}');
    expect(teacherEvidence(legacy, observed, now)).toMatchObject({
      outcome: "insufficient",
      domain: null,
      links: [],
    });
  });

  test("a reviewer can confirm a listing without an AP title or English name", () => {
    const detail = teacherEvidence(
      { ...request, name: "試験 一", role: "other_teacher" },
      observed,
      now,
    );
    expect(detail).toMatchObject({
      outcome: "match",
      label: EVIDENCE_LABELS.match,
      freshness: "current",
    });
    expect(JSON.stringify(detail)).not.toMatch(
      /approved|rejected|verified|試験|synthetic-fixture/i,
    );
  });

  test.each(["unknown", "ambiguous"] as const)(
    "leaves %s names for a human even with a different role",
    (name) => {
      expect(teacherEvidence(request, { ...observed, name, role: "conflict" }, now).outcome).toBe(
        "insufficient",
      );
    },
  );

  test.each(["institution", "email", "role"] as const)(
    "distinguishes missing and contradictory %s evidence",
    (field) => {
      expect(teacherEvidence(request, { ...observed, [field]: "unknown" }, now).outcome).toBe(
        "insufficient",
      );
      expect(teacherEvidence(request, { ...observed, [field]: "conflict" }, now).outcome).toBe(
        "conflict",
      );
    },
  );

  test.each([
    ["synthetic-fixture@washoeschools.org", "Reno High School", "student"],
    ["synthetic-fixture@stanford.edu", "Stanford University", "shared"],
    ["synthetic-fixture@gmail.com", "Reno High School", "unknown"],
    ["synthetic-fixture@unr.edu", "Damonte Ranch High School", "staff"],
    ["synthetic-fixture@washoeschools.net", "Reno High School (another campus)", "staff"],
    ["synthetic-fixture@school.example", "Small Independent School", "unknown"],
  ])("uses manual review for %s at %s", (email, institution, domainKind) => {
    const detail = teacherEvidence({ ...request, email, institution }, observed, now);
    expect(detail).toMatchObject({ domainKind, outcome: "insufficient" });
  });

  test("unsupported roles require clarification and missing pages do not imply a conflict", () => {
    expect(teacherEvidence({ ...request, role: "other" }, observed, now).outcome).toBe(
      "insufficient",
    );
    expect(
      teacherEvidence(request, { ...observed, unavailable: true, role: "conflict" }, now).outcome,
    ).toBe("unavailable");
  });

  test.each(["unknown", "2027-01-02T11:59:59Z", "2027-02-01T12:00:01Z"])(
    "ignores stale or invalid evidence dated %s",
    (checkedAt) => {
      expect(teacherEvidence(request, { ...observed, checkedAt }, now)).toMatchObject({
        outcome: "insufficient",
        freshness: "stale",
      });
    },
  );

  test("a listed local university uses fixed HTTPS sources with no applicant data or network call", () => {
    const network = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No network"));
    try {
      const result = teacherEvidence(
        {
          ...request,
          role: "professor",
          institution: "University of Nevada, Reno",
          email: "fixture@unr.edu",
        },
        observed,
        now,
      );
      expect(result.outcome).toBe("match");
      expect(result.links.length).toBeGreaterThan(0);
      for (const { url } of result.links) {
        const parsed = new URL(url);
        expect(parsed.protocol).toBe("https:");
        expect(parsed.hostname).toMatch(/^(webapps|www)\.unr\.edu$/);
        expect(parsed.search).toBe("");
        expect(url).not.toContain("fixture");
      }
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });
});
