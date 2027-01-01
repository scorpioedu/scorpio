import { isPersonalMail } from "./personal-mail";

type Comparison = "match" | "conflict" | "unknown";

/** A reviewer compares a current official listing to the request. No roster or excerpt is needed. */
export interface ListingObservation {
  checkedAt: string;
  name: "match" | "ambiguous" | "unknown";
  email: Comparison;
  role: Comparison;
  institution: Comparison;
  unavailable?: boolean;
}

interface RequestDetails {
  name: string;
  email: string;
  institution: string;
  role: string;
}

type DirectoryLink = { label: string; url: string };

export interface TeacherEvidence {
  outcome: "match" | "insufficient" | "conflict" | "unavailable";
  label: string;
  reasons: string[];
  domain: string | null;
  domainKind: "staff" | "student" | "shared" | "unknown";
  links: DirectoryLink[];
  checkedAt: string;
  directoryReviewedAt: string | null;
  freshness: "current" | "stale" | "unchecked";
}

interface Directory {
  names: string[];
  domains: Record<string, Exclude<TeacherEvidence["domainKind"], "unknown">>;
  reviewedAt: string;
  links: DirectoryLink[];
}

// Independently reviewed institutional sources only. Never build a URL from the request.
// Email conventions are clues, not proof of a position or ownership of a mailbox.
const washoe = {
  // https://wooster.washoeschools.net/our-school
  // https://mendive.washoeschools.net/mendive/spartans/using-microsoft-teams
  domains: { "washoeschools.net": "staff", "washoeschools.org": "student" },
  reviewedAt: "2027-01-01",
  links: [
    {
      label: "Washoe County School District directory",
      url: "https://www.washoeschools.net/our-schools/staff-directory",
    },
  ],
} as const;

const directories: Directory[] = [
  {
    names: ["Washoe County School District"],
    ...washoe,
    links: [...washoe.links],
  },
  {
    names: ["Damonte Ranch High School", "Damonte Ranch HS"],
    ...washoe,
    links: [
      {
        label: "Damonte Ranch High School staff",
        url: "https://damonteranch.washoeschools.net/our-school/staff-directory",
      },
      ...washoe.links,
    ],
  },
  {
    names: ["Reno High School", "Reno HS"],
    ...washoe,
    links: [
      {
        label: "Reno High School staff",
        url: "https://reno.washoeschools.net/our-school/staff-directory",
      },
      ...washoe.links,
    ],
  },
  {
    // https://www.unr.edu/administrative-manual/2000-2999-personnel/2005-university-email-requirement-for-employees
    names: ["University of Nevada, Reno", "University of Nevada Reno", "UNR"],
    domains: { "unr.edu": "staff" },
    reviewedAt: "2027-01-01",
    links: [
      { label: "UNR campus directory", url: "https://webapps.unr.edu/CampusDirectory/" },
      { label: "UNR physics department", url: "https://www.unr.edu/physics/people" },
    ],
  },
  {
    // https://uit.stanford.edu/emailcalendar
    names: ["Stanford University"],
    domains: { "stanford.edu": "shared" },
    reviewedAt: "2027-01-01",
    links: [{ label: "Stanford Profiles", url: "https://profiles.stanford.edu/" }],
  },
];

/** Parse only the domain, without treating the submitted address as a URL or guessing aliases. */
export function submittedDomain(email: string): string | null {
  if (typeof email !== "string") return null;
  const parts = email.trim().split("@");
  if (parts.length !== 2 || !parts[0] || /\s/.test(parts[0])) return null;
  const raw = parts[1].toLowerCase().normalize("NFC");
  if (!/^[\p{L}\p{M}\p{N}.-]+$/u.test(raw)) return null;
  try {
    // WHATWG URL handles international domains in the browser and Node, with no network access.
    const domain = new URL("https://" + raw).hostname;
    const labels = domain.split(".");
    if (
      domain.length > 253 ||
      labels.length < 2 ||
      /^\d+$/.test(labels.at(-1)!) ||
      labels.some((part) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(part)) ||
      // Reject compatibility spellings like fullwidth text folding onto reviewed ASCII domains.
      (domain !== raw && !labels.some((part) => part.startsWith("xn--")))
    )
      return null;
    return domain;
  } catch {
    return null;
  }
}

const institutionKey = (name: string) =>
  name.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
const supportedRoles = new Set([
  "high_school_teacher",
  "department_head",
  "other_teacher",
  "dean",
  "professor",
  "instructor",
  "ta",
]);

export const EVIDENCE_LABELS: Record<TeacherEvidence["outcome"], string> = {
  match: "Official staff listing matches",
  insufficient: "Insufficient evidence",
  conflict: "Conflicting evidence",
  unavailable: "Check unavailable",
};

const maxAge = 30 * 24 * 60 * 60 * 1000;

/** Advisory only. No network, persistent state, identity inference or access decisions. */
export function teacherEvidence(
  request: RequestDetails,
  observation?: ListingObservation,
  now: Date = new Date(),
): TeacherEvidence {
  const domain = submittedDomain(request.email);
  const institution =
    typeof request.institution === "string" ? institutionKey(request.institution) : "";
  const byName = directories.find((entry) =>
    entry.names.some((alias) => institutionKey(alias) === institution),
  );
  const byDomain = domain
    ? directories.find((entry) => Object.hasOwn(entry.domains, domain))
    : undefined;
  const domainKind = domain && byDomain ? byDomain.domains[domain] : "unknown";
  const directory = byName ?? byDomain;
  const reasons: string[] = [];

  if (domainKind === "staff") reasons.push("This domain is used for staff email.");
  else if (domainKind === "shared") reasons.push("Staff and students share this domain.");
  else if (domainKind === "student") reasons.push("This domain is used for student accounts.");
  else if (domain && isPersonalMail(request.email))
    reasons.push("A personal address needs manual review.");
  else reasons.push("No reviewed mapping for this email domain.");

  const consistent = !!(byName && domain && Object.hasOwn(byName.domains, domain));
  if (!byName) reasons.push("The institution name has no exact directory match.");
  else if (!consistent) reasons.push("Check the institution separately from this address.");
  if (!supportedRoles.has(request.role)) reasons.push("Clarify the current professional role.");

  const seen = observation && directory ? observation : undefined;
  const age = seen ? now.getTime() - Date.parse(seen.checkedAt) : NaN;
  const freshness = !seen ? "unchecked" : age >= 0 && age <= maxAge ? "current" : "stale";

  let outcome: TeacherEvidence["outcome"] = "insufficient";
  if (!seen) {
    reasons.push(
      "A reviewer must compare the current role and institution with an official source.",
    );
  } else if (freshness === "stale") {
    reasons.push("Recheck the source. The observation is over 30 days old or has an invalid date.");
  } else if (seen.unavailable) {
    outcome = "unavailable";
    reasons.push("The listing could not be checked. Continue with manual review.");
  } else if (seen.name !== "match" || typeof request.name !== "string" || !request.name.trim()) {
    reasons.push("A name variant, missing name or multiple possible matches needs manual review.");
  } else {
    if (seen.institution === "conflict")
      reasons.push("The reviewer found a different institution.");
    if (seen.role === "conflict") reasons.push("The reviewer found a different current role.");
    if (seen.email === "conflict") reasons.push("The reviewer found a different staff address.");
    if ([seen.institution, seen.role, seen.email].includes("conflict")) {
      outcome = "conflict";
    } else if (
      seen.institution === "match" &&
      seen.role === "match" &&
      seen.email === "match" &&
      consistent &&
      domainKind === "staff" &&
      supportedRoles.has(request.role)
    ) {
      outcome = "match";
      reasons.push(
        "The reviewer confirmed the name, current role, institution and exact listed email.",
      );
    } else {
      reasons.push("The available listing does not establish every detail. Review manually.");
    }
  }
  return {
    outcome,
    label: EVIDENCE_LABELS[outcome],
    reasons,
    domain,
    domainKind,
    links: directory?.links.map((link) => ({ ...link })) ?? [],
    checkedAt: now.toISOString(),
    directoryReviewedAt: directory?.reviewedAt ?? null,
    freshness,
  };
}
