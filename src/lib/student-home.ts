import type { StudentAssignmentDoc, StudentSubmissionDoc } from "@/contexts/student-portal-context";
import { gradeReleased } from "@/components/student/grade-state";
import { pickStartingAnswers, toMillis, type Answers, type LocalDraft } from "./answer-draft";
import { parseDueDate, type DueDateLike } from "./due-date";
import { DAY, submissionActivity } from "./submission-activity";

function date(input: unknown) {
  return parseDueDate(input as DueDateLike | null);
}

// BeUI keys its columns by UTC day. Preserve the same local dates shown in the list.
function dayKey(d: Date) {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

function draftProgress(
  a: StudentAssignmentDoc,
  draft: StudentSubmissionDoc | undefined,
  local: LocalDraft | null,
) {
  const server: Answers = {};
  for (const value of draft?.answers ?? []) {
    const item = value as { questionId?: string; answer?: string };
    if (item?.questionId && typeof item.answer === "string") server[item.questionId] = item.answer;
  }
  const { answers } = pickStartingAnswers(server, toMillis(draft?.updatedAt), local);
  const answered = (a.questions ?? []).map((q) => {
    const id = (q as { id?: string })?.id;
    return !!id && !!answers[id]?.trim();
  });
  return { answered, started: !!draft || answered.some(Boolean) };
}

export function studentHome(
  assignments: StudentAssignmentDoc[],
  submissions: StudentSubmissionDoc[],
  now: number,
  localDraft: (id: string) => LocalDraft | null,
) {
  const drafts = new Map<string, StudentSubmissionDoc>();
  const submitted = new Map<string, StudentSubmissionDoc>();
  for (const s of submissions) {
    const id = s.assignmentId;
    if (!id) continue;
    const map = s.status === "draft" ? drafts : submitted;
    const current = map.get(id);
    if (
      !current ||
      (toMillis(s.submittedAt ?? s.updatedAt) ?? 0) >=
        (toMillis(current.submittedAt ?? current.updatedAt) ?? 0)
    )
      map.set(id, s);
  }
  const items = assignments.map((a) => ({
    ...a,
    apCourse: a.apCourse,
    title: a.title?.trim() || "Assignment",
    dueDate: date(a.dueDate),
  }));
  const history = items
    .flatMap((a) => {
      const s = submitted.get(a.id);
      if (!s) return [];
      const released = gradeReleased(s);
      return [
        {
          ...a,
          submittedAt: date(s.submittedAt),
          released,
          score:
            released && typeof s.score === "number" && Number.isFinite(s.score) ? s.score : null,
        },
      ];
    })
    .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0));
  const pending = items
    .filter((a) => !submitted.has(a.id))
    .map((a) => ({ ...a, ...draftProgress(a, drafts.get(a.id), localDraft(a.id)) }))
    .sort((a, b) => (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity));
  // Give work due in the next day priority, then an unfinished draft, then the oldest deadline.
  const lead =
    pending.find(
      (a) => a.dueDate && a.dueDate.getTime() >= now && a.dueDate.getTime() <= now + DAY,
    ) ??
    pending.find((a) => a.started) ??
    pending[0];
  const activity = submissionActivity(
    history.flatMap((a) => (a.submittedAt ? [{ submittedAt: dayKey(a.submittedAt) }] : [])),
    dayKey(new Date(now)),
  );
  return {
    items,
    lead,
    remaining: pending.filter((a) => a !== lead).slice(0, 2),
    history,
    activity,
  };
}
export type StudentHomeData = ReturnType<typeof studentHome>;

export function homeDeadline(due: Date | null, now: number) {
  if (!due) return { text: "No due date", late: false };
  const days = (dayKey(due) - dayKey(new Date(now))) / DAY;
  const late = due.getTime() < now;
  if (days < 0) return { text: days === -1 ? "1 day overdue" : `${-days} days overdue`, late };
  if (days === 0) return { text: late ? "Overdue today" : "Due today", late };
  if (days === 1) return { text: "Due tomorrow", late };
  return {
    text: "Due " + due.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    late,
  };
}
