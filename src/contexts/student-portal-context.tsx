"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { collection, doc, getDoc, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/auth-context";
import type { VaultSettings } from "@/lib/formula-vault";
import { classStudentAiOn } from "@/lib/student-ai";
import {
  fetchCached,
  invalidateCache,
  invalidateCachePrefix,
  onPortalCacheClear,
  portalKey,
  subscribeCache,
} from "@/lib/portal-cache";

const LIST_STALE_TIME_MS = 60_000;
const TEACHER_INFO_STALE_TIME_MS = 5 * 60_000;

export interface StudentCourseData extends VaultSettings {
  id: string;
  name: string | null;
  code: string | null;
  teacherId: string | null;
  curriculumId: string | null;
  curriculumPlan: unknown;
  studentAi: boolean;
}

export interface StudentAssignmentDoc {
  id: string;
  title?: string;
  description?: string;
  questions?: unknown[];
  dueDate?: unknown;
  courseId?: string;
  teacherId?: string;
  curriculumSetKey?: unknown;
  curriculumId?: unknown;
  curriculumSequence?: number;
  [key: string]: unknown;
}

export interface StudentSubmissionDoc {
  id: string;
  assignmentId?: string;
  status?: string;
  graded?: boolean;
  score?: number | null;
  submittedAt?: unknown;
  feedback?: string;
  answers?: unknown[];
  [key: string]: unknown;
}

export interface StudentTeacherInfo {
  name: string | null;
  avatar: string | null;
}

export interface StudentPortalValue {
  courseId: string | null;
  teacherId: string | null;
  enrollmentReady: boolean;
  enrollmentError: boolean;
  notInClass: boolean;
  courseData: StudentCourseData | null;
  courseReady: boolean;
  studentAi: boolean | null;
  assignments: StudentAssignmentDoc[];
  submissions: StudentSubmissionDoc[];
  teacherInfo: StudentTeacherInfo | null;
  dataReady: boolean;
  dataError: boolean;
  warmLists: () => void;
  refresh: (options?: { force?: boolean }) => Promise<void>;
}

interface LegacyEnrollmentState {
  uid: string | null;
  courseId: string | null;
  teacherId: string | null;
  ready: boolean;
  error: boolean;
}

interface CourseState {
  courseId: string | null;
  ready: boolean;
  error: boolean;
  data: StudentCourseData | null;
}

interface DataState {
  scopeKey: string;
  assignments: StudentAssignmentDoc[];
  submissions: StudentSubmissionDoc[];
  teacherInfo: StudentTeacherInfo | null;
  teacherInfoId: string | null;
  ready: boolean;
  error: boolean;
}

const INITIAL_LEGACY_ENROLLMENT: LegacyEnrollmentState = {
  uid: null,
  courseId: null,
  teacherId: null,
  ready: false,
  error: false,
};

const INITIAL_COURSE: CourseState = {
  courseId: null,
  ready: false,
  error: false,
  data: null,
};

const INITIAL_DATA: DataState = {
  scopeKey: "",
  assignments: [],
  submissions: [],
  teacherInfo: null,
  teacherInfoId: null,
  ready: false,
  error: false,
};

const StudentPortalContext = createContext<StudentPortalValue | null>(null);

/**
 * Invalidates all cached student portal queries for `uid` so active subscribers
 * (and subsequent reads) fetch fresh data immediately.
 */
export function invalidateStudentPortalCache(uid: string): void {
  if (!uid) return;
  invalidateCachePrefix(`${portalKey("student", uid)}:`);
}

/**
 * Invalidates only the student's submissions list (not assignments or teacher info), for changes
 * that cannot affect those, such as saving a draft.
 */
export function invalidateStudentSubmissions(uid: string): void {
  if (!uid) return;
  invalidateCache(portalKey("student", uid, "submissions"));
}

/**
 * Routes where the shared lists are needed for the assignment history or class roadmap.
 */
export function routeNeedsPortalData(pathname: string | null): boolean {
  if (pathname === null) return true;
  return (
    pathname === "/student" ||
    pathname.startsWith("/student/assignments") ||
    pathname.startsWith("/student/grades") ||
    pathname.startsWith("/student/assignment-view") ||
    pathname === "/student/study" ||
    pathname === "/student/study/progress" ||
    pathname.startsWith("/student/courses/")
  );
}

async function fetchTeacherInfo(teacherId: string): Promise<StudentTeacherInfo> {
  const [teacherDoc, teacherUser] = await Promise.all([
    getDoc(doc(db, "teachers", teacherId)).catch(() => null),
    getDoc(doc(db, "users", teacherId)).catch(() => null),
  ]);
  const teacherName = [
    teacherDoc?.data()?.name,
    teacherUser?.data()?.displayName,
    teacherUser?.data()?.name,
  ].find((value) => typeof value === "string" && value.trim());
  const teacherAvatar = teacherUser?.data()?.avatar;
  return {
    name: typeof teacherName === "string" && teacherName ? teacherName : null,
    avatar: typeof teacherAvatar === "string" && teacherAvatar ? teacherAvatar : null,
  };
}

export function StudentPortalProvider({ children }: { children: ReactNode }) {
  const { user, profile, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const profileCourseId = profile?.courseId || null;
  const profileTeacherId = profile?.teacherId || null;
  const pathname = usePathname();

  const [legacyEnrollment, setLegacyEnrollment] =
    useState<LegacyEnrollmentState>(INITIAL_LEGACY_ENROLLMENT);
  const [courseState, setCourseState] = useState<CourseState>(INITIAL_COURSE);
  const [dataState, setDataState] = useState<DataState>(INITIAL_DATA);
  const [warmScope, setWarmScope] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [invalidateTick, setInvalidateTick] = useState(0);
  const [courseRetryTick, setCourseRetryTick] = useState(0);

  const forceRequestSeqRef = useRef(0);
  const enrollmentForceSeqRef = useRef(0);
  const dataForceSeqRef = useRef(0);
  const teacherForceSeqRef = useRef(0);
  const refreshWaitersRef = useRef<Array<() => void>>([]);

  const flushRefreshWaiters = useCallback(() => {
    if (refreshWaitersRef.current.length === 0) return;
    const waiters = refreshWaitersRef.current.splice(0, refreshWaitersRef.current.length);
    for (const resolve of waiters) {
      resolve();
    }
  }, []);

  // Wipe local React state when the global portal cache is cleared (e.g. sign-out).
  useEffect(() => {
    return onPortalCacheClear(() => {
      setLegacyEnrollment(INITIAL_LEGACY_ENROLLMENT);
      setCourseState(INITIAL_COURSE);
      setDataState(INITIAL_DATA);
      setWarmScope("");
      flushRefreshWaiters();
    });
  }, [flushRefreshWaiters]);

  // 1. Resolve legacy students/{uid} enrollment ONLY when auth is ready and !profile.courseId.
  // Never fires Firestore queries while !user.
  useEffect(() => {
    if (!uid || authLoading) {
      flushRefreshWaiters();
      return;
    }

    if (profileCourseId) {
      return;
    }

    let active = true;
    const force = enrollmentForceSeqRef.current !== forceRequestSeqRef.current;
    enrollmentForceSeqRef.current = forceRequestSeqRef.current;
    const legacyKey = portalKey("student", uid, "legacyEnrollment");

    fetchCached(
      legacyKey,
      async () => {
        const snap = await getDoc(doc(db, "students", uid));
        const data = snap.exists() ? snap.data() : null;
        return {
          courseId: typeof data?.courseId === "string" && data.courseId ? data.courseId : null,
          teacherId: typeof data?.teacherId === "string" && data.teacherId ? data.teacherId : null,
        };
      },
      { staleTimeMs: LIST_STALE_TIME_MS, force },
    )
      .then((legacy) => {
        if (!active) return;
        setLegacyEnrollment({
          uid,
          courseId: legacy.courseId,
          teacherId: legacy.teacherId,
          ready: true,
          error: false,
        });
      })
      .catch((error) => {
        console.error("Error syncing student enrollment:", error);
        if (!active) return;
        setLegacyEnrollment({
          uid,
          courseId: null,
          teacherId: null,
          ready: false,
          error: true,
        });
        flushRefreshWaiters();
      });

    return () => {
      active = false;
    };
  }, [uid, authLoading, profileCourseId, refreshTick, invalidateTick, flushRefreshWaiters]);

  const hasDirectCourse = Boolean(uid && !authLoading && profileCourseId);
  const enrollmentReady = Boolean(
    uid &&
    !authLoading &&
    (hasDirectCourse || (legacyEnrollment.uid === uid && legacyEnrollment.ready)),
  );
  const enrollmentError = Boolean(
    uid &&
    !authLoading &&
    !hasDirectCourse &&
    legacyEnrollment.uid === uid &&
    legacyEnrollment.error,
  );
  const resolvedCourseId = !enrollmentReady
    ? null
    : hasDirectCourse
      ? profileCourseId
      : legacyEnrollment.courseId;
  const resolvedTeacherId = !enrollmentReady
    ? null
    : hasDirectCourse
      ? profileTeacherId
      : profileTeacherId || legacyEnrollment.teacherId;
  const notInClass = enrollmentReady && !resolvedCourseId && !resolvedTeacherId;

  // 2. Maintain ONE live onSnapshot(doc(db, "courses", courseId)) when enrolled in a course.
  useEffect(() => {
    if (!uid || !enrollmentReady || !resolvedCourseId) {
      return;
    }

    let active = true;
    const unsubscribe = onSnapshot(
      doc(db, "courses", resolvedCourseId),
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setCourseState({ courseId: resolvedCourseId, ready: true, error: false, data: null });
          return;
        }
        const d = snap.data();
        setCourseState({
          courseId: resolvedCourseId,
          ready: true,
          error: false,
          data: {
            id: snap.id,
            name: typeof d.name === "string" ? d.name : null,
            code: typeof d.code === "string" ? d.code : null,
            teacherId: typeof d.teacherId === "string" ? d.teacherId : null,
            curriculumId: typeof d.curriculumId === "string" ? d.curriculumId : null,
            curriculumPlan: d.curriculumPlan ?? null,
            studentAi: classStudentAiOn(d),
            restrictedFormulaIds: d.restrictedFormulaIds,
            customFormulas: d.customFormulas,
          },
        });
      },
      () => {
        if (!active) return;
        setCourseState({ courseId: resolvedCourseId, ready: true, error: true, data: null });
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid, enrollmentReady, resolvedCourseId, courseRetryTick]);

  const courseReady = !enrollmentReady
    ? false
    : !resolvedCourseId
      ? true
      : courseState.courseId === resolvedCourseId && courseState.ready;
  const activeCourseData =
    enrollmentReady && resolvedCourseId && courseState.courseId === resolvedCourseId
      ? courseState.data
      : null;

  // 3. Subscribe to cache invalidation for this student so mutations immediately refresh.
  useEffect(() => {
    if (!uid) return;
    return subscribeCache(`${portalKey("student", uid)}:`, (change) => {
      if (change === "invalidate") {
        setInvalidateTick((t) => t + 1);
      }
    });
  }, [uid]);

  const scopeKey =
    uid && enrollmentReady && !notInClass
      ? `${uid}:${resolvedCourseId ?? ""}:${resolvedTeacherId ?? ""}`
      : "";
  const wantsData = routeNeedsPortalData(pathname) || (!!scopeKey && warmScope === scopeKey);
  const warmLists = useCallback(() => {
    if (scopeKey) setWarmScope(scopeKey);
  }, [scopeKey]);

  // 4. Frontload assignments, submissions, and teacherInfo via fetchCached when enrolled.
  // Fast-path: when notInClass is true, skip all queries completely.
  useEffect(() => {
    if (!uid || !enrollmentReady) return;

    if (notInClass || !scopeKey) {
      flushRefreshWaiters();
      return;
    }
    // Not a page that shows this data: leave what is loaded as it is and read nothing.
    if (!wantsData) {
      flushRefreshWaiters();
      return;
    }

    let active = true;
    const force = dataForceSeqRef.current !== forceRequestSeqRef.current;
    dataForceSeqRef.current = forceRequestSeqRef.current;

    const assignmentsKey = resolvedCourseId
      ? portalKey("student", uid, "assignments", resolvedCourseId)
      : resolvedTeacherId
        ? portalKey("student", uid, "assignments", "legacy", resolvedTeacherId)
        : null;
    const submissionsKey = portalKey("student", uid, "submissions");
    const teacherKey = resolvedTeacherId
      ? portalKey("student", uid, "teacherInfo", resolvedTeacherId)
      : null;

    async function loadPortalData() {
      if (!uid) return;
      try {
        const assignmentsPromise = assignmentsKey
          ? fetchCached(
              assignmentsKey,
              async () => {
                const snap = resolvedCourseId
                  ? await getDocs(
                      query(
                        collection(db, "assignments"),
                        where("answerKeySeparated", "==", true),
                        where("courseId", "==", resolvedCourseId),
                      ),
                    )
                  : await getDocs(
                      query(
                        collection(db, "assignments"),
                        where("answerKeySeparated", "==", true),
                        where("teacherId", "==", resolvedTeacherId),
                        where("courseId", "==", null),
                      ),
                    );
                return snap.docs
                  .filter((d) => d.data().archivedAt == null)
                  .map((d) => ({ id: d.id, ...d.data() }) as StudentAssignmentDoc);
              },
              { staleTimeMs: LIST_STALE_TIME_MS, force },
            )
          : Promise.resolve([] as StudentAssignmentDoc[]);

        const submissionsPromise = fetchCached(
          submissionsKey,
          async () => {
            const snap = await getDocs(
              query(collection(db, "submissions"), where("studentId", "==", uid)),
            );
            return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StudentSubmissionDoc);
          },
          { staleTimeMs: LIST_STALE_TIME_MS, force },
        );

        const teacherPromise =
          teacherKey && resolvedTeacherId
            ? fetchCached(teacherKey, () => fetchTeacherInfo(resolvedTeacherId), {
                staleTimeMs: TEACHER_INFO_STALE_TIME_MS,
                force,
              }).catch(() => null)
            : Promise.resolve(null);

        const [assignments, submissions, teacherInfo] = await Promise.all([
          assignmentsPromise,
          submissionsPromise,
          teacherPromise,
        ]);
        if (!active) return;

        setDataState({
          scopeKey,
          assignments,
          submissions,
          teacherInfo,
          teacherInfoId: resolvedTeacherId,
          ready: true,
          error: false,
        });
      } catch (error) {
        console.error("Error loading student portal data:", error);
        if (!active) return;
        setDataState((prev) => ({
          scopeKey,
          assignments: prev.scopeKey === scopeKey ? prev.assignments : [],
          submissions: prev.scopeKey === scopeKey ? prev.submissions : [],
          teacherInfo: prev.scopeKey === scopeKey ? prev.teacherInfo : null,
          teacherInfoId: prev.scopeKey === scopeKey ? prev.teacherInfoId : null,
          ready: true,
          error: true,
        }));
      } finally {
        if (active) {
          flushRefreshWaiters();
        }
      }
    }

    void loadPortalData();

    return () => {
      active = false;
    };
  }, [
    uid,
    enrollmentReady,
    notInClass,
    scopeKey,
    resolvedCourseId,
    resolvedTeacherId,
    wantsData,
    refreshTick,
    invalidateTick,
    flushRefreshWaiters,
  ]);

  // 5. Fallback teacherInfo fetch if teacherId was absent on profile and arrived on courseData.
  const courseTeacherId = activeCourseData?.teacherId ?? null;
  const effectiveTeacherId = resolvedTeacherId || courseTeacherId;
  useEffect(() => {
    if (!uid || !enrollmentReady || notInClass || !scopeKey || !effectiveTeacherId || !wantsData)
      return;
    if (dataState.scopeKey === scopeKey && dataState.teacherInfoId === effectiveTeacherId) return;

    let active = true;
    const force = teacherForceSeqRef.current !== forceRequestSeqRef.current;
    teacherForceSeqRef.current = forceRequestSeqRef.current;
    const teacherKey = portalKey("student", uid, "teacherInfo", effectiveTeacherId);

    fetchCached(teacherKey, () => fetchTeacherInfo(effectiveTeacherId), {
      staleTimeMs: TEACHER_INFO_STALE_TIME_MS,
      force,
    })
      .then((teacherInfo) => {
        if (!active) return;
        setDataState((prev) =>
          prev.scopeKey === scopeKey
            ? { ...prev, teacherInfo, teacherInfoId: effectiveTeacherId }
            : prev,
        );
      })
      .catch(() => {
        // Teacher profile is optional display metadata; ignore failures gracefully.
      });

    return () => {
      active = false;
    };
  }, [
    uid,
    enrollmentReady,
    notInClass,
    scopeKey,
    effectiveTeacherId,
    wantsData,
    dataState.scopeKey,
    dataState.teacherInfoId,
    refreshTick,
    invalidateTick,
  ]);

  const refresh = useCallback(
    (options?: { force?: boolean }): Promise<void> => {
      if (!uid || authLoading) {
        return Promise.resolve();
      }
      if (options?.force) {
        forceRequestSeqRef.current += 1;
        setLegacyEnrollment((prev) =>
          prev.error || !profileCourseId ? { ...prev, ready: false, error: false } : prev,
        );
        setDataState((prev) => ({ ...prev, ready: false, error: false }));
        if (courseState.error) {
          setCourseRetryTick((t) => t + 1);
        }
      }
      return new Promise<void>((resolve) => {
        refreshWaitersRef.current.push(resolve);
        setRefreshTick((t) => t + 1);
      });
    },
    [uid, authLoading, profileCourseId, courseState.error],
  );

  const studentAi: boolean | null = useMemo(() => {
    if (authLoading || !enrollmentReady) return null;
    if (!resolvedCourseId) return false;
    if (!courseReady) return null;
    return activeCourseData?.studentAi ?? false;
  }, [authLoading, enrollmentReady, resolvedCourseId, courseReady, activeCourseData]);

  const hasCurrentData = Boolean(scopeKey && dataState.scopeKey === scopeKey && dataState.ready);
  const dataReady = Boolean(enrollmentReady && (notInClass || (courseReady && hasCurrentData)));
  const dataError = Boolean(enrollmentReady && !notInClass && hasCurrentData && dataState.error);

  const value = useMemo<StudentPortalValue>(
    () => ({
      courseId: resolvedCourseId,
      teacherId: effectiveTeacherId,
      enrollmentReady,
      enrollmentError,
      notInClass,
      courseData: activeCourseData,
      courseReady,
      studentAi,
      assignments: !notInClass && hasCurrentData ? dataState.assignments : [],
      submissions: !notInClass && hasCurrentData ? dataState.submissions : [],
      teacherInfo: !notInClass && hasCurrentData ? dataState.teacherInfo : null,
      dataReady,
      dataError,
      warmLists,
      refresh,
    }),
    [
      resolvedCourseId,
      effectiveTeacherId,
      enrollmentReady,
      enrollmentError,
      notInClass,
      activeCourseData,
      courseReady,
      studentAi,
      hasCurrentData,
      dataState,
      dataReady,
      dataError,
      warmLists,
      refresh,
    ],
  );

  return <StudentPortalContext.Provider value={value}>{children}</StudentPortalContext.Provider>;
}

/** Returns the shared student portal state; throws if used outside `StudentPortalProvider`. */
export function useStudentPortal(): StudentPortalValue {
  const ctx = useContext(StudentPortalContext);
  if (!ctx) {
    throw new Error("useStudentPortal must be used inside StudentPortalProvider");
  }
  return ctx;
}

/**
 * Call from a page that shows the shared data. When the page opens on data that is already
 * loaded, it re-checks once: a non-forced refresh reads the 60 s cache and only goes to Firestore
 * once the data is stale, so a grade given while the app was open shows up on the next visit.
 * When the page opens before the data has loaded, the first load is already fresh.
 */
export function useRefreshStudentPortalOnOpen(): void {
  const { dataReady, notInClass, refresh } = useStudentPortal();
  const checkedRef = useRef(false);
  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    if (dataReady && !notInClass) void refresh();
  }, [dataReady, notInClass, refresh]);
}

/** Returns the shared student portal state, or `null` when rendered outside `StudentPortalProvider`. */
export function useOptionalStudentPortal(): StudentPortalValue | null {
  return useContext(StudentPortalContext);
}
