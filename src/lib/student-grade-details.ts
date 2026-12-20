import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { fetchCached, portalKey } from "@/lib/portal-cache";
import { loadAssignments, type AssignmentInfo } from "@/lib/student-submissions";

export function missingStudentGradeAssignments(
  assignments: readonly { id: string }[],
  submissions: readonly { assignmentId?: string; status?: string }[],
): string[] {
  const present = new Set(assignments.map(({ id }) => id));
  return [
    ...new Set(
      submissions.flatMap(({ assignmentId, status }) =>
        assignmentId && status !== "draft" && !present.has(assignmentId) ? [assignmentId] : [],
      ),
    ),
  ].sort();
}

export function studentGradeDetailsKey(
  uid: string,
  courseId: string | null,
  teacherId: string | null,
  missingIds: readonly string[],
) {
  return portalKey(
    "student",
    uid,
    "grade-details",
    JSON.stringify([courseId, teacherId, missingIds]),
  );
}

/** Grades can include archived work or work from a legacy enrollment. */
export function loadStudentGradeDetails(
  uid: string,
  courseId: string | null,
  teacherId: string | null,
  missingIds: readonly string[],
) {
  return fetchCached(
    studentGradeDetailsKey(uid, courseId, teacherId, missingIds),
    async () => {
      let scope: { courseId: string; teacherId: string } | null = null;
      const assignments = new Map<string, AssignmentInfo | null>();

      if (teacherId && !courseId) {
        const match = await getDocs(
          query(collection(db, "courses"), where("code", "==", teacherId.trim())),
        );
        if (!match.empty) {
          const course = match.docs[0];
          const owner = course.data().teacherId;
          scope = { courseId: course.id, teacherId: typeof owner === "string" ? owner : teacherId };
          const result = await getDocs(
            query(
              collection(db, "assignments"),
              where("courseId", "==", course.id),
              where("answerKeySeparated", "==", true),
            ),
          ).catch(() => null);
          for (const entry of result?.docs ?? []) {
            assignments.set(entry.id, entry.data() as AssignmentInfo);
          }
        }
      }

      const remaining = missingIds.filter((id) => !assignments.has(id));
      const loaded = await loadAssignments(remaining, async (id) => {
        const assignment = await getDoc(doc(db, "assignments", id));
        return assignment.exists() ? (assignment.data() as AssignmentInfo) : null;
      });
      for (const [id, assignment] of loaded) assignments.set(id, assignment);
      return { assignments, scope };
    },
    { staleTimeMs: 5 * 60_000 },
  );
}
