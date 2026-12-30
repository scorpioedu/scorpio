import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { mergeAnswerKey } from "@/lib/assignment-security";
import {
  filterEvents,
  type InsightEvent,
  type InsightFilters,
  type QuestionEvidence,
} from "@/lib/insights";
import { MISCONCEPTION_EVENTS } from "../../../../../functions/src/misconception-events";

// One assignment per expansion. Never send the class's answer sheets, raw events,
// grading notes or written answers to the report. Teachers open individual work in Gradebook.
export async function questionEvidence(uid: string, filters: InsightFilters, tag: string) {
  const assignmentId = filters.assignmentId!;
  const unavailable = () => NextResponse.json({ error: "Example unavailable" }, { status: 404 });
  const [assignmentDoc] = await adminDb.getAll(adminDb.collection("assignments").doc(assignmentId));
  const assignment = assignmentDoc.data();
  if (!assignment || assignment.teacherId !== uid) return unavailable();
  const courseId = assignment.courseId || null;
  if (filters.courseId && filters.courseId !== courseId) return unavailable();
  if (courseId) {
    const [course] = await adminDb.getAll(adminDb.collection("courses").doc(courseId));
    if (course.data()?.teacherId !== uid) return unavailable();
  }

  const [snapshot, submissions, roster, [keyDoc]] = await Promise.all([
    adminDb
      .collection(MISCONCEPTION_EVENTS)
      .where("teacherId", "==", uid)
      .where("assignmentId", "==", assignmentId)
      .where("tag", "==", tag)
      .get(),
    adminDb
      .collection("submissions")
      .where("assignmentId", "==", assignmentId)
      .select("teacherId", "courseId", "studentId", "status", "answers")
      .get(),
    adminDb
      .collection("users")
      .where(courseId ? "courseId" : "teacherId", "==", courseId || uid)
      .where("role", "==", "student")
      .select("displayName", "name", "teacherId")
      .get(),
    adminDb.getAll(adminDb.collection("assignment_keys").doc(assignmentId)),
  ]);
  const key = keyDoc.data();
  if (key?.teacherId && key.teacherId !== uid) return unavailable();
  const names = new Map<string, string>();
  for (const student of roster.docs) {
    const profile = student.data();
    if (profile.teacherId && profile.teacherId !== uid) continue;
    names.set(student.id, String(profile.displayName || profile.name || "Student").slice(0, 80));
  }
  const events = filterEvents(
    snapshot.docs.map((d) => d.data() as InsightEvent),
    filters,
  );
  const flagged = new Map<string, Map<string, string>>();
  for (const event of events) {
    if (event.courseId !== courseId || !names.has(event.studentId)) continue;
    const group = flagged.get(event.questionId) ?? new Map<string, string>();
    group.set(event.submissionId, event.studentId);
    flagged.set(event.questionId, group);
  }

  const examples: QuestionEvidence[] = [];
  const { questions } = mergeAnswerKey(assignment, key);
  for (const [index, question] of questions.entries()) {
    const group = flagged.get(question.id);
    if (!group) continue;
    const respondents = new Map<string, string>();
    const affected = new Map<string, QuestionEvidence["students"][number]>();
    for (const doc of submissions.docs) {
      const sub = doc.data();
      const student = sub.studentId;
      const name = names.get(student);
      if (!name || sub.teacherId !== uid || (sub.courseId || null) !== courseId) continue;
      if (sub.status !== "graded" && !(filters.includePending && sub.status === "pending_review"))
        continue;
      if (!Array.isArray(sub.answers)) continue;
      const answer = sub.answers.find((a) => a?.questionId === question.id);
      if (!answer || (answer.questionText && answer.questionText !== question.text)) continue;
      const value = typeof answer.answer === "string" ? answer.answer.trim() : "";
      if (!value) continue;
      respondents.set(student, value);
      if (group.get(doc.id) !== student) continue;
      affected.set(student, {
        name,
        submissionId: doc.id,
        pending: sub.status === "pending_review",
      });
    }
    if (!affected.size) continue;

    // Only show a shared choice if it is authored content and all flagged respondents chose it.
    // Count everyone who chose it, independently of whether the grader tagged them.
    const authored = new Set([
      ...("options" in question && Array.isArray(question.options) ? question.options : []),
      ...(question.distractors ?? []).map((d) => d.answer),
    ]);
    const choices = new Set([...affected.keys()].map((id) => respondents.get(id)!));
    const [choice] = choices;
    const shared = choices.size === 1 && authored.has(choice);
    examples.push({
      questionId: question.id,
      number: index + 1,
      text: question.text,
      respondents: respondents.size,
      choice: shared ? choice : null,
      choiceCount: shared ? [...respondents.values()].filter((v) => v === choice).length : 0,
      correct: ["multiple-choice", "numeric", "true-false"].includes(question.type ?? "")
        ? question.correctAnswer || null
        : null,
      students: [...affected.values()].sort((a, b) => a.name.localeCompare(b.name)),
    });
  }
  return NextResponse.json({ examples }, { headers: { "Cache-Control": "private, no-store" } });
}
