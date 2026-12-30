import { misconceptionTag } from "@/data/ap";
import type { StudentAssignmentDoc } from "@/contexts/student-portal-context";

type Response = {
  questionId?: string;
  maxPoints?: number;
  score?: number;
  misconceptions?: unknown;
};

/** Call only on a student's own graded work. Match IDs even when submission order differs.
 * Missing points are unknown, never a zero or an assumed ten. */
export function reviewQuestions(assignment: StudentAssignmentDoc | undefined, answers: Response[]) {
  const byId = new Map(answers.filter((a) => a?.questionId).map((a) => [a.questionId, a]));
  const questions = assignment?.questions as { id?: string; points?: number }[] | undefined;
  return (questions ?? []).flatMap((question, index) => {
    if (!question?.id) return [];
    const a = byId.get(question.id);
    const points = a?.maxPoints ?? question.points;
    const result =
      typeof points === "number" && points > 0 && typeof a?.score === "number"
        ? a.score >= points
          ? "correct"
          : "missed"
        : null;
    const tags = Array.isArray(a?.misconceptions) ? a.misconceptions : [];
    const tag =
      result === "correct"
        ? undefined
        : tags
            .flatMap((id) => (typeof id === "string" ? [misconceptionTag(id)] : []))
            .find(Boolean);
    return [{ id: question.id, number: index + 1, result, tag }];
  });
}

export function responseHref(assignmentId: string, question?: string) {
  const p = new URLSearchParams({ id: assignmentId, from: "grades" });
  if (question) p.set("question", question);
  return "/student/assignment-view?" + p;
}
