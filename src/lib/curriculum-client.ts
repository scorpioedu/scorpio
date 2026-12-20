// Browser-side reads for course roadmaps. Published sets are global assignments in one curriculum.
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ClassAssignment, PublishedSet } from "@/lib/curriculum-roadmap";
import type { SetProgress, UnitInsight } from "@/lib/course-progress";
import { fetchCached, portalKey } from "@/lib/portal-cache";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { loadTeacherAssignments, type TeacherAssignmentRecord } from "@/lib/teacher-portal-cache";

const PUBLISHED_SETS_STALE_MS = 10 * 60_000;
const CLASS_DATA_STALE_MS = 30_000;

export interface PublishedSetInfo extends PublishedSet {
  title: string;
}

export function publishedSetsKey(curriculumId: string) {
  return portalKey("published-sets", curriculumId);
}

export async function loadPublishedSets(curriculumId: string): Promise<PublishedSetInfo[]> {
  return fetchCached(
    publishedSetsKey(curriculumId),
    async () => {
      const snap = await getDocs(
        query(
          collection(db, "assignments"),
          where("visibility", "==", "global"),
          where("curriculumId", "==", curriculumId),
        ),
      );
      const out: PublishedSetInfo[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        if (typeof data.curriculumSetKey !== "string") continue;
        out.push({
          id: d.id,
          curriculumSetKey: data.curriculumSetKey,
          title: String(data.title || "Untitled"),
          questionCount: Array.isArray(data.questions) ? data.questions.length : 0,
        });
      }
      return out;
    },
    { staleTimeMs: PUBLISHED_SETS_STALE_MS },
  );
}

export interface ClassProgress {
  students: number;
  sets: Record<string, SetProgress>;
  units: UnitInsight[];
}

export function teacherCourseDataKey(uid: string, classId: string, curriculumId: string) {
  return portalKey("teacher", uid, "course-data", classId, curriculumId);
}

export function loadTeacherCourseData(uid: string, classId: string, curriculumId: string) {
  return fetchCached(
    teacherCourseDataKey(uid, classId, curriculumId),
    async () => {
      const params = new URLSearchParams({ courseId: classId, curriculumId });
      const [assignments, progress] = await Promise.all([
        loadTeacherAssignments(uid).then((records) =>
          records.filter((assignment) => assignment.courseId === classId).map(toClassAssignment),
        ),
        authenticatedFetch(`/api/teacher/courses/progress?${params}`)
          .then(async (response) =>
            response.ok ? ((await response.json()) as ClassProgress) : null,
          )
          .catch(() => null),
      ]);
      return { assignments, progress };
    },
    { staleTimeMs: CLASS_DATA_STALE_MS },
  );
}

function toDate(v: unknown): Date | null {
  const t = v as { toDate?: () => Date } | string | number | null | undefined;
  if (!t) return null;
  const d =
    typeof t === "object" && typeof t.toDate === "function"
      ? t.toDate()
      : new Date(t as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toClassAssignment(assignment: TeacherAssignmentRecord): ClassAssignment {
  return {
    id: assignment.id,
    title: String(assignment.title || "Untitled"),
    curriculumId: assignment.curriculumId,
    curriculumSetKey: assignment.curriculumSetKey,
    dueDate: toDate(assignment.dueDate),
    archived: assignment.archivedAt != null,
    ...(Array.isArray(assignment.questions) ? { questionCount: assignment.questions.length } : {}),
  };
}

/** The teacher's own assignments in one class (those that came from a course set carry curriculumSetKey). */
export async function loadClassAssignments(
  teacherId: string,
  courseId: string,
): Promise<ClassAssignment[]> {
  const snap = await getDocs(
    query(
      collection(db, "assignments"),
      where("teacherId", "==", teacherId),
      where("courseId", "==", courseId),
    ),
  );
  return snap.docs.map((d) => toClassAssignment({ ...d.data(), id: d.id }));
}
