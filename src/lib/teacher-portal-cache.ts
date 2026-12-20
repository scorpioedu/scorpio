import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import type { DueDateLike } from "@/lib/due-date";
import { fetchCached, invalidateCache, invalidateCachePrefix, portalKey } from "@/lib/portal-cache";

const TEACHER_ASSIGNMENTS_STALE_MS = 60_000;
const TEACHER_NETWORK_STALE_MS = 5 * 60_000;
const TEACHER_DASHBOARD_COUNTS_STALE_MS = 90_000;

export function teacherAssignmentsKey(uid: string) {
  return portalKey("teacher", uid, "assignments");
}

export interface TeacherAssignmentRecord {
  id: string;
  title?: string;
  courseId?: string | null;
  visibility?: string;
  curriculumId?: unknown;
  curriculumSetKey?: string;
  archivedAt?: unknown;
  dueDate?: DueDateLike | null;
  createdAt?: DueDateLike | null;
  questions?: { points?: number }[];
  lockdownMode?: boolean;
}

/**
 * Loads all assignments owned by `uid`, cached for 60s under
 * `teacher:<uid>:assignments` and deduplicated across Home, My Assignments, and Grades.
 */
export async function loadTeacherAssignments(
  uid: string,
  options?: { force?: boolean },
): Promise<TeacherAssignmentRecord[]> {
  return fetchCached(
    teacherAssignmentsKey(uid),
    async () => {
      const { db } = await import("@/lib/firebase");
      const snap = await getDocs(
        query(collection(db, "assignments"), where("teacherId", "==", uid)),
      );
      return snap.docs.map((d) => ({
        ...(d.data() as Omit<TeacherAssignmentRecord, "id">),
        id: d.id,
      }));
    },
    { staleTimeMs: TEACHER_ASSIGNMENTS_STALE_MS, force: options?.force },
  );
}

/**
 * Loads a teacher's organization/network name, cached for 5 minutes under `org:<networkId>`.
 */
export async function loadTeacherNetwork(
  networkId: string,
  options?: { force?: boolean },
): Promise<{ id: string; name: string }> {
  return fetchCached(
    portalKey("org", networkId),
    async () => {
      const { db } = await import("@/lib/firebase");
      const snapshot = await getDoc(doc(db, "organizations", networkId));
      if (!snapshot.exists()) throw new Error("Network unavailable");
      return { id: networkId, name: snapshot.data().name || "Your Network" };
    },
    { staleTimeMs: TEACHER_NETWORK_STALE_MS, force: options?.force },
  );
}

/**
 * Caches the expensive RT-14 dashboard aggregate counts and pending submissions under
 * `teacher:<uid>:dashboard-counts:<signature>` for 90s.
 */
export async function loadTeacherDashboardCounts<T>(
  uid: string,
  signature: string,
  fetcher: () => Promise<T>,
  options?: { force?: boolean },
): Promise<T> {
  return fetchCached(portalKey("teacher", uid, "dashboard-counts", signature), fetcher, {
    staleTimeMs: TEACHER_DASHBOARD_COUNTS_STALE_MS,
    force: options?.force,
  });
}

/**
 * Invalidates cached teacher assignments and dashboard counts for `uid`,
 * or all `teacher:*` cache entries when `uid` is omitted.
 */
export function invalidateTeacherAssignments(uid?: string): void {
  if (!uid) {
    invalidateCachePrefix("teacher:");
    return;
  }
  invalidateCache(teacherAssignmentsKey(uid));
  invalidateTeacherResults(uid);
}

/** Invalidate views derived from submissions after a teacher writes or deletes grades. */
export function invalidateTeacherResults(uid: string): void {
  invalidateCachePrefix(`${portalKey("teacher", uid, "gradebook")}:`);
  invalidateCachePrefix(`${portalKey("teacher", uid, "course-data")}:`);
  invalidateCachePrefix(portalKey("teacher", uid, "dashboard-counts"));
}

/**
 * Invalidates cached teacher courses for `uid`,
 * or all `teacher:*` cache entries when `uid` is omitted.
 */
export function invalidateTeacherCourses(uid?: string): void {
  if (!uid) {
    invalidateCachePrefix("teacher:");
    return;
  }
  invalidateCache(portalKey("teacher", uid, "courses"));
}
