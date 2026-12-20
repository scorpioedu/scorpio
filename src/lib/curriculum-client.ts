// Browser-side reads for course roadmaps. Published sets are global assignments in one curriculum.
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ClassAssignment, PublishedSet } from "@/lib/curriculum-roadmap";
import { fetchCached, portalKey } from "@/lib/portal-cache";

const PUBLISHED_SETS_STALE_MS = 10 * 60_000;

export interface PublishedSetInfo extends PublishedSet {
  title: string;
}

export async function loadPublishedSets(curriculumId: string): Promise<PublishedSetInfo[]> {
  return fetchCached(
    portalKey("published-sets", curriculumId),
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

function toDate(v: unknown): Date | null {
  const t = v as { toDate?: () => Date } | string | number | null | undefined;
  if (!t) return null;
  const d =
    typeof t === "object" && typeof t.toDate === "function"
      ? t.toDate()
      : new Date(t as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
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
  return snap.docs.map((d) => ({
    id: d.id,
    title: String(d.data().title || "Untitled"),
    curriculumId: d.data().curriculumId,
    curriculumSetKey: d.data().curriculumSetKey,
    dueDate: toDate(d.data().dueDate),
    archived: d.data().archivedAt != null,
    ...(Array.isArray(d.data().questions) ? { questionCount: d.data().questions.length } : {}),
  }));
}
