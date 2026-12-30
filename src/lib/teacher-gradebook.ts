import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { fetchCached, portalKey } from "@/lib/portal-cache";
import { loadTeacherAssignments, type TeacherAssignmentRecord } from "@/lib/teacher-portal-cache";
import { isCurrentAssignment, timeOf } from "@/lib/assignment-listing";

const GRADEBOOK_STALE_MS = 30_000;
// The rules require one submissions query per assignment. Avoid warming large gradebooks on Home.
const MAX_IDLE_ASSIGNMENTS = 12;

export interface GradebookStudent {
  id: string;
  name: string;
  email: string;
  submissionCount: number;
  /** Only a single assignment has a meaningful submission date. */
  submittedAt?: number;
  averageScore: number;
  gradedCount: number;
  pendingSubmissions: GradebookPendingSubmission[];
  /** Sparse, per-assignment display data. Do not retain answers or grading drafts. */
  cells: Map<string, GradebookCell>;
}

export interface GradebookCell {
  id: string;
  /** The same percentage used by the summary. Ungraded marks never become zero. */
  score: number | null;
  graded: boolean;
  submittedAt: number;
}

export interface GradebookPendingSubmission {
  id: string;
  assignmentTitle: string;
  courseId: string | null;
  submittedAt: number;
}

const noArchivedClasses = new Set<string>();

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

async function readTeacherGradebook(
  uid: string,
  courseId: string,
  assignmentId: string,
): Promise<GradebookStudent[]> {
  const assignments = assignmentsInClass(await loadTeacherAssignments(uid), courseId);
  const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment]));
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
  const students = new Map<string, Omit<GradebookStudent, "averageScore"> & { total: number }>();
  function addStudent(id: string, name: string, email: string) {
    const student = {
      id,
      name: name || "Unknown Student",
      email: email || "",
      submissionCount: 0,
      gradedCount: 0,
      pendingSubmissions: [],
      cells: new Map<string, GradebookCell>(),
      total: 0,
    };
    students.set(id, student);
    return student;
  }

  // A class sheet includes roster members who have not submitted yet. All classes
  // has no shared roster and continues to use only the teacher's submissions.
  for (const member of roster?.docs ?? []) {
    const profile = member.data();
    addStudent(member.id, profile.displayName || profile.name, profile.email);
  }

  for (const batch of submissions) {
    for (const submission of batch.docs) {
      const data = submission.data();
      const id = data.studentId;
      if (typeof id !== "string" || data.status === "draft" || (roster && !students.has(id))) {
        continue;
      }
      let student = students.get(id);
      if (!student) {
        student = addStudent(id, data.studentName, data.studentEmail);
      } else if (!student.submissionCount) {
        if (student.name === "Unknown Student" && data.studentName) student.name = data.studentName;
        if (!student.email) student.email = data.studentEmail || "";
      }
      student.submissionCount++;
      const submittedAt = timeOf(data.submittedAt);
      if (assignmentId !== "all") student.submittedAt = submittedAt;
      const graded = data.graded === true || data.status === "graded";
      const score =
        graded && typeof data.score === "number" && Number.isFinite(data.score) ? data.score : null;
      if (score !== null) {
        student.gradedCount++;
        student.total += score;
      }
      // Stable submission IDs normally give one cell. Use the latest submission
      // for legacy duplicates without changing the summary or grading queue.
      const existing = student.cells.get(data.assignmentId);
      if (!existing || existing.submittedAt <= submittedAt) {
        student.cells.set(data.assignmentId, { id: submission.id, score, graded, submittedAt });
      }
      const assignment = assignmentById.get(data.assignmentId);
      if (!graded && assignment && isCurrentAssignment(assignment, noArchivedClasses)) {
        student.pendingSubmissions.push({
          id: submission.id,
          assignmentTitle: assignment.title || "Untitled assignment",
          courseId: assignment.courseId ?? null,
          submittedAt,
        });
      }
    }
  }

  return Promise.all(
    Array.from(students.values(), async ({ total, ...student }) => {
      if (!roster && student.name === "Unknown Student") {
        const profile = await getDoc(doc(db, "users", student.id)).catch(() => null);
        const data = profile?.data();
        if (data) {
          student.name = data.displayName || data.name || student.name;
          student.email = data.email || student.email;
        }
      }
      return {
        ...student,
        pendingSubmissions: student.pendingSubmissions.sort(
          (a, b) => (a.submittedAt || Infinity) - (b.submittedAt || Infinity),
        ),
        averageScore: student.gradedCount ? Math.round(total / student.gradedCount) : 0,
      };
    }),
  );
}

export function loadTeacherGradebook(uid: string, courseId: string, assignmentId: string) {
  return fetchCached(
    gradebookKey(uid, courseId, assignmentId),
    async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Gradebook is taking too long to load.")), 15000);
      });
      try {
        return await Promise.race([readTeacherGradebook(uid, courseId, assignmentId), timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
    { staleTimeMs: GRADEBOOK_STALE_MS },
  );
}
