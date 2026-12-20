"use client";

// Loads what the Courses screens need for one course: the teacher's classes, the published sets, the
// chosen class's own assignments and its progress. Shared by /teacher/courses and the unit guide.
import { useCallback } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import {
  loadPublishedSets,
  loadTeacherCourseData,
  publishedSetsKey,
  teacherCourseDataKey,
} from "@/lib/curriculum-client";
import { invalidateCache } from "@/lib/portal-cache";
import { usePortalResource } from "@/hooks/use-portal-resource";

export type { ClassProgress } from "@/lib/curriculum-client";

/** A teacher's class as the Courses screens use it (the shared selected-class record). */
export type ClassOption = import("@/contexts/selected-class-context").TeacherClass;

export function useCourseData(curriculumId: string) {
  const { user } = useAuth();
  const uid = user?.uid;
  const { classes, classId, selected, patchClass, setClassId } = useSelectedClass();
  const classKey = uid && classId ? teacherCourseDataKey(uid, classId, curriculumId) : null;

  const loadSets = useCallback(() => loadPublishedSets(curriculumId), [curriculumId]);
  const loadClass = useCallback(
    async () => (uid && classId ? loadTeacherCourseData(uid, classId, curriculumId) : undefined),
    [uid, classId, curriculumId],
  );

  const published = usePortalResource(uid ? publishedSetsKey(curriculumId) : null, loadSets);
  const course = usePortalResource(classKey, loadClass);
  const refreshClass = useCallback(async () => {
    if (!classKey) return;
    invalidateCache(classKey);
    await loadClass().catch(() => undefined);
  }, [classKey, loadClass]);

  return {
    user,
    classes,
    classId,
    setClassId,
    selected,
    published: published.data ?? null,
    loadError: (published.failed && !published.data) || (course.failed && !course.data),
    classAssignments: course.data?.assignments ?? [],
    progress: course.data?.progress ?? null,
    classLoaded: course.data !== undefined,
    refreshClass,
    patchClass,
  };
}

export type CourseData = ReturnType<typeof useCourseData>;

export const shortDate = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
