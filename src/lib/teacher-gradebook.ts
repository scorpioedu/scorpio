import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { fetchCached, portalKey } from "@/lib/portal-cache";
import { loadTeacherAssignments, type TeacherAssignmentRecord } from "@/lib/teacher-portal-cache";

const GRADEBOOK_STALE_MS = 30_000;
// The rules require one submissions query per assignment. Avoid warming large gradebooks on Home.
const MAX_IDLE_ASSIGNMENTS = 12;

export interface GradebookStudent {
  id: string;
  name: string;
  email: string;
  submissionCount: number;
  averageScore: number;
  gradedCount: number;
}

export function gradebookKey(uid: string, courseId: string, assignmentId: string) {
  return portalKey("teacher", uid, "gradebook", courseId, assignmentId);
}

function assignmentsInClass(assignments: TeacherAssignmentRecord[], courseId: string) {
  return courseId === "all" ? assignments : assignments.filter((a) => a.courseId === courseId);
}

export async function prefetchTeacherGradebook(uid: string, courseId: string) {
  const assignments = await loadTeacherAssignments(uid);
  if (
    auth.currentUser?.uid === uid &&
    assignmentsInClass(assignments, courseId).length <= MAX_IDLE_ASSIGNMENTS
  ) {
    await loadTeacherGradebook(uid, courseId, "all");
  }
}

export function loadTeacherGradebook(uid: string, courseId: string, assignmentId: string) {
  return fetchCached(
    gradebookKey(uid, courseId, assignmentId),
    async (): Promise<GradebookStudent[]> => {
      const assignments = assignmentsInClass(await loadTeacherAssignments(uid), courseId);
      const assignmentIds = assignments
        .filter((assignment) => assignmentId === "all" || assignment.id === assignmentId)
        .map((assignment) => assignment.id);
      if (assignmentIds.length === 0) return [];

      // Each query satisfies the existing Firestore ownership rule for one assignment.
      const [submissions, roster] = await Promise.all([
        Promise.all(
          assignmentIds.map((id) =>
            getDocs(query(collection(db, "submissions"), where("assignmentId", "==", id))),
          ),
        ),
        courseId === "all"
          ? Promise.resolve(null)
          : getDocs(
              query(
                collection(db, "users"),
                where("courseId", "==", courseId),
                where("role", "==", "student"),
              ),
            ),
      ]);
      const rosterIds = roster ? new Set(roster.docs.map((student) => student.id)) : null;
      const students = new Map<
        string,
        Omit<GradebookStudent, "averageScore"> & { total: number }
      >();

      for (const batch of submissions) {
        for (const submission of batch.docs) {
          const data = submission.data();
          const id = data.studentId;
          if (
            typeof id !== "string" ||
            data.status === "draft" ||
            (rosterIds && !rosterIds.has(id))
          ) {
            continue;
          }
          let student = students.get(id);
          if (!student) {
            student = {
              id,
              name: data.studentName || "Unknown Student",
              email: data.studentEmail || "",
              submissionCount: 0,
              gradedCount: 0,
              total: 0,
            };
            students.set(id, student);
          }
          student.submissionCount++;
          if (data.graded && typeof data.score === "number" && Number.isFinite(data.score)) {
            student.gradedCount++;
            student.total += data.score;
          }
        }
      }

      return Promise.all(
        Array.from(students.values(), async ({ total, ...student }) => {
          if (student.name === "Unknown Student") {
            const profile = await getDoc(doc(db, "users", student.id)).catch(() => null);
            const data = profile?.data();
            if (data) {
              student.name = data.displayName || data.name || student.name;
              student.email = data.email || student.email;
            }
          }
          return {
            ...student,
            averageScore: student.gradedCount ? Math.round(total / student.gradedCount) : 0,
          };
        }),
      );
    },
    { staleTimeMs: GRADEBOOK_STALE_MS },
  );
}
