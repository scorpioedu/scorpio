import "server-only";

// Fictional, local directory. There is no network transport or credential lookup.
// A unique listing can support an affiliation, never prove the submitter's identity.
export const source = {
  title: "Demo High School staff directory",
  url: "https://demo.example/staff",
};
const directory = [
  { name: "Alex Rivera", role: "high_school_teacher" },
  { name: "Jordan Kim", role: null },
  { name: "Sam Chen", role: "office_staff" },
  { name: "Taylor Lee", role: "high_school_teacher" },
  { name: "Taylor Lee", role: "office_staff" },
];

function key(value: string) {
  return value.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
}

// Search results are discovery only. Resolve exact reviewed URLs against the local
// directory. Never pass search snippets, applicant text or HTML into the findings.
export function directoryRoles(query: { institution: string; name: string }) {
  if (key(query.institution) !== "demo high school") return [];
  return directory.filter((row) => key(row.name) === key(query.name)).map((row) => row.role);
}

export async function mockBraveSearch(query: { institution: string; name: string }) {
  return directoryRoles(query).length ? [source.url] : [];
}

export type Signal = "multiple" | "missingRole" | "teaching" | "nonTeaching";

// Claude's stand-in can select only a supported observation from structured records.
// The application owns all wording, citations and outcome labels.
export async function mockClaudeAssessment(
  roles: (string | null)[],
  requestedRole: string,
): Promise<Signal> {
  if (roles.length > 1) return "multiple";
  if (requestedRole !== "high_school_teacher" || !roles[0]) return "missingRole";
  return roles[0] === "high_school_teacher" ? "teaching" : "nonTeaching";
}
