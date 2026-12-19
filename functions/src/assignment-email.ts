/** Pure helpers for the assignment-created email trigger (K-002). */

import { filterEmailRecipients, selectClassStudents, type StudentDocLike } from "./lib/audience";

export { mapWithConcurrency } from "./lib/utils";
export type StudentDoc = StudentDocLike;

/**
 * Students who should be emailed about an assignment. When the assignment belongs to a course
 * only students enrolled in that course (users.courseId) are kept; assignments without a
 * course keep the previous behaviour of notifying all of the teacher's students. Students who
 * turned emails off in Settings, and imported students who have not
 * signed up yet, are left out. Each result carries the student's id as `uid`.
 */
export function selectRecipients(
  students: StudentDoc[],
  courseId: unknown,
): Array<Record<string, unknown>> {
  return filterEmailRecipients(selectClassStudents(students, courseId));
}
