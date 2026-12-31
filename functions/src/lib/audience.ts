/**
 * Audience resolution: decouples active class members (who receive in-app notifications) from
 * email recipients (who have a valid address and have not opted out of emails).
 */

import type * as firestore from "firebase-admin/firestore";
import { studentWantsEmails } from "../student-email-rules";

export interface StudentDocLike {
  id?: string;
  data(): Record<string, unknown> | undefined;
}

export type StudentRecord = Record<string, unknown> & { uid?: string };

/**
 * Pure filter for active enrolled students (excludes `pending_invite` placeholders).
 * When `courseId` is given, keeps only students in that course; otherwise keeps all of the
 * teacher's students.
 */
export function selectClassStudents(docs: StudentDocLike[], courseId: unknown): StudentRecord[] {
  return docs
    .map((doc): StudentRecord => ({ ...(doc.data() ?? {}), uid: doc.id }))
    .filter((student) => student.status !== "pending_invite")
    .filter((student) => !courseId || student.courseId === courseId);
}

/** Query all active (non-`pending_invite`) students for a teacher/course. */
export async function getClassStudents(
  db: firestore.Firestore,
  teacherId: string,
  courseId: unknown,
): Promise<StudentRecord[]> {
  const snap = await db
    .collection("users")
    .where("teacherId", "==", teacherId)
    .where("role", "==", "student")
    .get();
  return selectClassStudents(snap.docs, courseId);
}

/** Filter students down to those with a non-empty email who have not opted out of emails. */
export function filterEmailRecipients(students: StudentRecord[]): StudentRecord[] {
  return students
    .filter((student) => typeof student.email === "string" && student.email.trim() !== "")
    .filter((student) => studentWantsEmails(student));
}
