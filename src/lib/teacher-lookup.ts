import "server-only";
import {
  mockBraveSearch,
  mockClaudeAssessment,
  directoryRoles,
  source,
  type Signal,
} from "./teacher-lookup-mocks";

type Applicant = { name: string; institution: string; role: string };
export type LookupResult = {
  outcome: "strong" | "partial" | "inconclusive" | "conflicting";
  summary: string;
  findings: { text: string; sourceUrl: string }[];
  sources: { title: string; url: string }[];
};

const assessments: Record<Signal, Pick<LookupResult, "outcome" | "summary"> & { text: string }> = {
  multiple: {
    outcome: "inconclusive",
    summary: "The name is ambiguous. Check independently.",
    text: "More than one demo staff member has this name.",
  },
  missingRole: {
    outcome: "partial",
    summary: "The requested role needs a separate check.",
    text: "The name appears in the demo staff directory at the requested school.",
  },
  teaching: {
    outcome: "strong",
    summary: "The listing matches the request. The applicant’s identity still needs review.",
    text: "The demo school lists a teacher with this name and role.",
  },
  nonTeaching: {
    outcome: "conflicting",
    summary: "Clarify the role with the applicant. The listing may be incomplete.",
    text: "The demo school lists this name under office staff.",
  },
};

export async function runTeacherLookup({
  name,
  institution,
  role,
}: Applicant): Promise<LookupResult> {
  const hits = await mockBraveSearch({ name, institution });
  const roles = directoryRoles({ name, institution });
  if (!hits.includes(source.url) || !roles.length) {
    return {
      outcome: "inconclusive",
      summary: "No matching entry was found in the demo directory.",
      findings: [],
      sources: [],
    };
  }

  const signal = await mockClaudeAssessment(roles, role);
  // Reject even a known label if the underlying listing cannot support it.
  const teacherRequest = role === "high_school_teacher";
  const supported: Record<Signal, boolean> = {
    multiple: roles.length > 1,
    missingRole: roles.length === 1 && (!teacherRequest || roles[0] === null),
    teaching: roles.length === 1 && teacherRequest && roles[0] === "high_school_teacher",
    nonTeaching: roles.length === 1 && teacherRequest && roles[0] === "office_staff",
  };
  if (typeof signal !== "string" || supported[signal] !== true)
    throw new Error("Invalid assessment");
  const { outcome, summary, text } = assessments[signal];
  return {
    outcome,
    summary,
    findings: [{ text, sourceUrl: source.url }],
    sources: [{ ...source }],
  };
}
