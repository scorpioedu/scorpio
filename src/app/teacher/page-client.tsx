"use client";

import { RouteLoading } from "@/components/route-loading";
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from "react";
import {
  collection,
  getCountFromServer,
  getDocs,
  query,
  where,
  limit,
  startAfter,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db, updateUserProfile } from "@/lib/firebase";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/contexts/auth-context";
import {
  useSelectedClass,
  type TeacherClass as SelectedTeacherClass,
} from "@/contexts/selected-class-context";
import {
  loadTeacherAssignments,
  loadTeacherDashboardCounts,
  loadTeacherNetwork,
} from "@/lib/teacher-portal-cache";
import { Button } from "@/components/ui/button";
import {
  PlusCircle,
  Upload,
  PackageCheck,
  ShieldCheck,
  FileText,
  ChevronRight,
  CheckCircle2,
  X,
  ArrowUpRight,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import { CirclePlusIcon as AnimatedCirclePlus } from "@animateicons/react/lucide/circle-plus-icon";
import Link from "next/link";
import { homeRowLink } from "@/components/dashboard/home-row";
import { NAV_ICONS } from "@/components/nav-icons";
import { useRouter } from "next/navigation";
import { isCurrentAssignment, timeOf } from "@/lib/assignment-listing";
import { parseDueDate } from "@/lib/due-date";
import { WELCOME_SKIPPED_KEY } from "@/lib/first-run";
import { RundownDialog } from "@/components/ui/rundown-dialog";
import {
  SetupChecklist,
  setupSteps,
  type SetupProgress,
} from "@/components/teacher/setup-checklist";
import { TeacherPageHeader } from "@/components/teacher/workspace";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  chunk,
  summarizeSubmissionCounts,
  unionCount,
  type SubmissionCountParts,
} from "@/lib/count-math";
import {
  TeacherDashboardContent,
  SubmissionAvatar,
  type TeacherDashboardStats,
} from "@/components/teacher/dashboard-content";
import {
  copyClassInvite,
  useClassManager,
  type TeacherClass,
} from "@/components/teacher/class-manager";

interface Submission {
  id: string;
  graded?: boolean;
  status?: string;
  studentName?: string;
  assignmentId?: string;
  assignmentTitle?: string;
}

type PendingSubmission = Submission & { assignmentTitle: string };

type Course = TeacherClass;

interface RecentAssignment {
  id: string;
  title?: string;
  dueDate?: string | number | Date | { seconds: number };
}

const emptySnapshot = { docs: [], size: 0 };

// firestore.rules (RT-14) authorises submission reads with ownsAssignment(resource.data.assignmentId), which
// Firestore can only evaluate for queries constrained to ONE assignment: an `in` over several ids is denied
// (verified on the emulator). So submissions are counted per assignment, not per 30-id chunk. Raise this
// only after the rules allow multi-assignment queries (e.g. a teacherId on submissions).
const SUBMISSION_QUERY_CHUNK = 1;

const zeroParts: SubmissionCountParts = { total: 0, drafts: 0, graded: 0, gradedDrafts: 0 };

async function countOf(q: Query): Promise<number> {
  return (await getCountFromServer(q)).data().count;
}

/** Aggregate counts for one `assignmentId in [...]` chunk (equality filters only, so no composite index). */
async function countSubmissionParts(assignmentIds: string[]): Promise<SubmissionCountParts> {
  const inChunk = where("assignmentId", "in", assignmentIds);
  const submissions = collection(db, "submissions");
  const [total, drafts, graded, gradedDrafts] = await Promise.all([
    countOf(query(submissions, inChunk)),
    countOf(query(submissions, inChunk, where("status", "==", "draft"))),
    countOf(query(submissions, inChunk, where("graded", "==", true))),
    countOf(
      query(submissions, inChunk, where("graded", "==", true), where("status", "==", "draft")),
    ),
  ]);
  return { total, drafts, graded, gradedDrafts };
}

/** First `wanted` submitted (non-draft) ungraded submissions, reading only what is needed. */
async function firstPendingSubmissions(chunks: string[][], wanted: number): Promise<Submission[]> {
  const found: Submission[] = [];
  const pageSize = 10;
  for (const ids of chunks) {
    let cursor: QueryDocumentSnapshot | undefined;
    while (found.length < wanted) {
      const base = [collection(db, "submissions"), where("assignmentId", "in", ids)] as const;
      const snap = await getDocs(
        cursor
          ? query(...base, startAfter(cursor), limit(pageSize))
          : query(...base, limit(pageSize)),
      ).catch(() => emptySnapshot);
      for (const d of snap.docs) {
        const sub = { id: d.id, ...d.data() } as Submission;
        if (sub.graded !== true && sub.status !== "draft" && found.length < wanted) found.push(sub);
      }
      if (snap.docs.length < pageSize) break;
      cursor = snap.docs[snap.docs.length - 1] as QueryDocumentSnapshot;
    }
    if (found.length >= wanted) break;
  }
  return found;
}

/**
 * Distinct students linked to this teacher directly or through one of their classes, via inclusion-exclusion
 * on count queries: |A| + |B| - |A and B|. Falls back to reading the documents if counting is unavailable.
 */
async function countMyStudents(teacherId: string, courseIds: string[]): Promise<number> {
  const users = collection(db, "users");
  const student = where("role", "==", "student");
  const byTeacher = query(users, where("teacherId", "==", teacherId), student);
  // Per class, not `in`: the users rule looks up each class (ownsCourse), and an `in` over more than
  // 10 classes is refused. A student has one courseId, so per-class counts add up exactly.
  const sum = (ns: number[]) => ns.reduce((n, x) => n + x, 0);
  try {
    if (courseIds.length === 0) return await countOf(byTeacher);
    const [a, b, both] = await Promise.all([
      countOf(byTeacher),
      Promise.all(
        courseIds.map((c) => countOf(query(users, where("courseId", "==", c), student))),
      ).then(sum),
      Promise.all(
        courseIds.map((c) =>
          countOf(
            query(users, where("teacherId", "==", teacherId), where("courseId", "==", c), student),
          ),
        ),
      ).then(sum),
    ]);
    return unionCount(a, b, both);
  } catch {
    const [unifiedSnap, ...byCourse] = await Promise.all([
      getDocs(byTeacher).catch(() => emptySnapshot),
      ...courseIds.map((c) =>
        getDocs(query(users, where("courseId", "==", c), student)).catch(() => emptySnapshot),
      ),
    ]);
    return new Set([...unifiedSnap.docs, ...byCourse.flatMap((snap) => snap.docs)].map((d) => d.id))
      .size;
  }
}

function assignmentDueLabel(dueDate: RecentAssignment["dueDate"]) {
  const date = parseDueDate(dueDate as never);
  return date ? `Due ${date.toLocaleDateString()}` : "No due date";
}

function toManagerClass(c: SelectedTeacherClass, teacherId: string): Course {
  return {
    id: c.id,
    name: c.name,
    code: c.code,
    teacherId,
    period: c.period || undefined,
    description: c.description || undefined,
    archivedAt: c.archived ? "archived" : null,
    curriculumId: c.curriculumId,
    assignmentDefaults: c.assignmentDefaults,
    studentAi: c.studentAi,
    gradeDraftProvider: c.gradeDraftProvider,
    onPaper: c.onPaper,
  };
}

export default function TeacherDashboard({ onLoaded }: { onLoaded?: () => void }) {
  const { user, profile } = useAuth();
  const { classes, archivedClasses, classesError, refreshClasses } = useSelectedClass({
    allowAll: true,
    mirror: false,
  });
  const router = useRouter();
  const networkId = profile?.organizationId;
  const [network, setNetwork] = useState<{ id: string; name: string } | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [setupError, setSetupError] = useState(false);
  const [retry, setRetry] = useState(0);
  const lastNetworkRetryRef = useRef(0);
  const lastStatsRetryRef = useRef(0);
  const [classAssignmentIds, setClassAssignmentIds] = useState<string[]>([]);
  const [stats, setStats] = useState<TeacherDashboardStats>({
    totalAssignments: 0,
    totalStudents: 0,
    completedSubmissions: 0,
    pendingSubmissions: 0,
  });
  const [recentAssignments, setRecentAssignments] = useState<RecentAssignment[]>([]);
  const [pendingGrading, setPendingGrading] = useState<PendingSubmission[]>([]);
  const baseCourses = useMemo(
    () =>
      classes && user
        ? [...classes, ...archivedClasses].map((c) => toManagerClass(c, user.uid))
        : [],
    [classes, archivedClasses, user],
  );
  const [optimisticCourses, setOptimisticCourses] = useState<{
    base: Course[];
    list: Course[];
  } | null>(null);
  const courses =
    optimisticCourses && optimisticCourses.base === baseCourses
      ? optimisticCourses.list
      : baseCourses;
  const setCourses = useCallback(
    (updater: SetStateAction<Course[]>) => {
      setOptimisticCourses((prev) => {
        const current = prev && prev.base === baseCourses ? prev.list : baseCourses;
        const next = typeof updater === "function" ? updater(current) : updater;
        return { base: baseCourses, list: next };
      });
    },
    [baseCourses],
  );
  const [baseReady, setBaseReady] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [setupOverride, setSetupOverride] = useState<"started" | "done" | null>(null);
  const classManager = useClassManager({
    classes: courses,
    setClasses: setCourses,
    canCreate: !!networkId && baseReady && !setupError && !classesError,
  });

  const activeCourses = useMemo(() => courses.filter((c) => !c.archivedAt), [courses]);

  useEffect(() => {
    if (dataReady && onLoaded) {
      onLoaded();
    }
  }, [dataReady, onLoaded]);

  useEffect(() => {
    if (!networkId) return;
    let active = true;
    const force = retry > lastNetworkRetryRef.current;
    loadTeacherNetwork(networkId, { force })
      .then((loaded) => {
        if (!active) return;
        lastNetworkRetryRef.current = retry;
        setNetwork(loaded);
      })
      .catch(() => {
        if (!active) return;
        lastNetworkRetryRef.current = retry;
        setNetworkError(true);
      });
    return () => {
      active = false;
    };
  }, [networkId, retry]);

  useEffect(() => {
    let active = true;
    async function fetchStats() {
      if (!user || classes === null) return;
      const force = retry > lastStatsRetryRef.current;
      try {
        const assignmentsList = await loadTeacherAssignments(user.uid, { force });
        if (!active) return;

        const archivedClassIds = new Set(archivedClasses.map((c) => c.id));
        // Same rule as My Assignments: no archived assignments, none in archived classes, and not the
        // published course library.
        const current = assignmentsList.filter((a) => isCurrentAssignment(a, archivedClassIds));

        // Progressive rendering: publish classes, assignment count, and recent assignments right away
        // while the heavier countMyStudents + submission counts resolve in the background.
        setClassAssignmentIds(
          current
            .map((a) => a.courseId)
            .filter((id): id is string => typeof id === "string" && id.length > 0),
        );
        setRecentAssignments(
          [...current]
            .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))
            .slice(0, 3)
            .map((a) => ({
              id: a.id,
              title: a.title,
              dueDate: a.dueDate as RecentAssignment["dueDate"],
            })),
        );
        setStats((prev) => ({ ...prev, totalAssignments: current.length }));
        setBaseReady(true);

        const myCourseIdsArr = classes.slice(0, 30).map((c) => c.id);
        // Submissions can't be queried by teacher, so count per chunk of the teacher's current assignments.
        const myAssignmentIdsArr = current.map((a) => a.id);
        const signature = `${[...myCourseIdsArr].sort().join(",")}|${[...myAssignmentIdsArr].sort().join(",")}`;

        const counts = await loadTeacherDashboardCounts(
          user.uid,
          signature,
          async () => {
            const subChunks = chunk(myAssignmentIdsArr, SUBMISSION_QUERY_CHUNK);
            // RT-29 / I-012: totals come from aggregate count queries (1 billed read per 1000 index entries)
            // instead of downloading every student and submission document.
            const [totalStudents, countParts] = await Promise.all([
              countMyStudents(user.uid, myCourseIdsArr),
              Promise.all(subChunks.map((ids) => countSubmissionParts(ids).catch(() => zeroParts))),
            ]);

            // Only look inside chunks the counts say contain something waiting to be graded.
            const chunksWithPending = subChunks.filter(
              (_, i) => summarizeSubmissionCounts([countParts[i]]).pendingSubmissions > 0,
            );
            const pendingSubmissionDocs = await firstPendingSubmissions(chunksWithPending, 3);

            // Get assignment titles
            const assignmentsMap = new Map(assignmentsList.map((a) => [a.id, a]));

            // Only include pending submissions whose assignmentId exists in assignmentsMap
            const pendingGrading = pendingSubmissionDocs
              .map((sub) => {
                const assignmentId = sub.assignmentId;
                if (!assignmentId) return null;

                const assignment = assignmentsMap.get(assignmentId);
                if (!assignment) return null;

                return {
                  ...sub,
                  assignmentTitle: assignment.title || "Untitled",
                } satisfies PendingSubmission;
              })
              .filter((sub): sub is PendingSubmission => sub !== null);

            return {
              totalStudents,
              ...summarizeSubmissionCounts(countParts),
              pendingGrading,
            };
          },
          { force },
        );

        if (!active) return;
        setStats({
          totalAssignments: current.length,
          totalStudents: counts.totalStudents,
          completedSubmissions: counts.completedSubmissions,
          pendingSubmissions: counts.pendingSubmissions,
        });
        setPendingGrading(counts.pendingGrading);
      } catch (error) {
        console.error("Error fetching stats:", error);
        if (active) setSetupError(true);
      } finally {
        if (active) {
          lastStatsRetryRef.current = retry;
          setBaseReady(true);
          setDataReady(true);
        }
      }
    }

    fetchStats();
    return () => {
      active = false;
    };
  }, [user, classes, archivedClasses, retry]);

  // A teacher with no classes (not even archived ones) goes to the guided first-run page.
  useEffect(() => {
    if (
      !baseReady ||
      setupError ||
      classesError ||
      classes === null ||
      !networkId ||
      !profile ||
      classes.length > 0 ||
      archivedClasses.length > 0 ||
      activeCourses.length > 0
    )
      return;
    let skipped = profile.preferences?.welcomeSkipped === true;
    try {
      skipped ||= localStorage.getItem(WELCOME_SKIPPED_KEY) === "1";
    } catch {
      /* storage unavailable */
    }
    if (!skipped) router.replace("/teacher/welcome");
  }, [
    baseReady,
    setupError,
    classesError,
    classes,
    networkId,
    profile,
    archivedClasses.length,
    activeCourses.length,
    router,
  ]);

  function retrySetup() {
    setNetworkError(false);
    setSetupError(false);
    setBaseReady(false);
    setDataReady(false);
    void refreshClasses().catch(() => undefined);
    setRetry((value) => value + 1);
  }

  const firstClass =
    activeCourses.find((c) => !c.onPaper && classAssignmentIds.includes(c.id)) ??
    activeCourses.find((c) => !c.onPaper) ??
    activeCourses[0];
  const hasClassAssignment = activeCourses.some((course) => classAssignmentIds.includes(course.id));
  const networkName = network?.id === networkId ? network?.name : null;

  // The setup card stays until students have turned work in. A teacher who was already past that
  // before the card existed never sees it; one who watched it fill in gets the finished state once.
  const setupProgress: SetupProgress = {
    hasClass: activeCourses.length > 0,
    hasAssignment: hasClassAssignment,
    students: stats.totalStudents,
    submissions: stats.completedSubmissions + stats.pendingSubmissions,
  };
  const setupState = setupOverride ?? profile?.preferences?.setupChecklist;
  const setupUnfinished = setupSteps(setupProgress).next !== null;
  const showCompletion = !setupUnfinished && setupState === "started" && !firstClass?.onPaper;

  // Remember that this teacher saw the card unfinished, so they get its finished state later.
  const uid = user?.uid;
  const preferences = profile?.preferences;
  const markStarted =
    dataReady && !setupError && !!networkId && !!profile && setupUnfinished && !setupState;
  useEffect(() => {
    if (!markStarted || !uid) return;
    updateUserProfile(uid, { preferences: { ...preferences, setupChecklist: "started" } }).catch(
      () => {},
    );
    // preferences is read once, when the flag flips; it must not re-run this write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markStarted, uid]);

  function saveSetupState(value: "started" | "done") {
    if (!user) return;
    setSetupOverride(value);
    updateUserProfile(user.uid, {
      preferences: { ...profile?.preferences, setupChecklist: value },
    }).catch(() => {
      /* The card still works; it just won't remember across devices. */
    });
  }

  const mobile = useIsMobile();
  const greeting =
    "Welcome, " +
    ((profile?.displayName || user?.displayName || "").trim().split(/\s+/)[0] || "teacher");
  const summary = dataReady
    ? `${activeCourses.length} ${activeCourses.length === 1 ? "class" : "classes"} · ${stats.totalStudents} ${stats.totalStudents === 1 ? "student" : "students"} · ${stats.totalAssignments} ${stats.totalAssignments === 1 ? "assignment" : "assignments"}`
    : undefined;
  const error = setupError || networkError || classesError;
  if (!error && (!profile || !dataReady || (networkId && !networkName))) {
    return <RouteLoading layout="dashboard" heading label="Loading teacher home…" />;
  }
  const setupPanel = error ? (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Couldn’t load your setup</CardTitle>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={retrySetup}>
          Try again
        </Button>
      </CardContent>
    </Card>
  ) : !networkId ? (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Set up your Network</CardTitle>
        <CardDescription>
          Create or join a Network to start teaching and share resources with colleagues.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link href="/teacher/network">Set up your Network</Link>
        </Button>
      </CardContent>
    </Card>
  ) : setupUnfinished && !firstClass?.onPaper ? (
    <SetupChecklist
      progress={setupProgress}
      className={firstClass?.name}
      classId={firstClass?.id}
      onCreateClass={classManager.openCreate}
      onCopyLink={async () => !!firstClass && copyClassInvite(firstClass, true)}
      onCopyCode={async () => !!firstClass && copyClassInvite(firstClass, false)}
    />
  ) : null;
  const completionNotice = !error && networkId && showCompletion && (
    <button
      type="button"
      onClick={() => saveSetupState("done")}
      aria-label="Dismiss setup complete"
      className="inline-flex items-center gap-1.5 text-xs transition-colors hover:text-foreground"
    >
      <CheckCircle2 className="size-4 text-accent-foreground" /> Setup complete{" "}
      <X className="size-3.5" />
    </button>
  );
  return (
    <div className="space-y-6">
      <TeacherPageHeader
        title={mobile ? greeting : "Home"}
        description={mobile ? summary : undefined}
      >
        <RundownDialog
          triggerLabel="Guide"
          title="Teacher guide"
          steps={[
            {
              title: "1. Home",
              description:
                "Grade submissions, open recent assignments, or choose My classes to copy a join code and manage class settings.",
              icon: NAV_ICONS.home,
            },
            {
              title: "2. Course",
              description:
                "The roadmap your class follows through the year, unit by unit. Assign a set, move due dates on the Calendar, skip or reorder sets, and see what students got wrong in each unit.",
              icon: NAV_ICONS.course,
            },
            {
              title: "3. Assignments",
              description:
                "Everything you have assigned, wherever it came from. The Library tab has ready-made Waypoint sets from Scorpio and your department that you can copy and edit.",
              icon: NAV_ICONS.assignments,
            },
            {
              title: "4. New assignment",
              description:
                "Build your own assignment, or paste text or upload a file and let AI turn it into questions you can edit before assigning.",
              icon: PlusCircle,
            },
            {
              title: "5. Grading",
              description:
                "The Gradebook shows every student and assignment; open a submission to check the automatic grade, change it and leave feedback. Misconceptions ranks the wrong ideas showing up across your classes.",
              icon: NAV_ICONS.grading,
            },
            {
              title: "6. Classes",
              description:
                "Make classes, share join codes and invite links, change class settings, and manage each roster. If you turn Raise on for a class, Learning insights shows how students use it.",
              icon: NAV_ICONS.classes,
            },
            {
              title: "7. Formula vault",
              description:
                "Choose which equations students can see in each class, or add your own.",
              icon: PackageCheck,
            },
            {
              title: "8. Uploads",
              description: "Share PDFs, images and notes with a class.",
              icon: Upload,
            },
            {
              title: "9. Department",
              description: "Your department: colleagues, invites, Raise usage limits and billing.",
              icon: NAV_ICONS.department,
            },
            {
              title: "10. AI in Scorpio",
              description:
                "Scorpio checks multiple-choice answers and numbers it can read against the key without AI. Raise is off until you enable it for the class. If you also enable AI grade drafts, you review suggestions for written answers and numbers Scorpio cannot interpret before releasing grades.",
              icon: ShieldCheck,
              isSpecial: true,
            },
          ]}
        />
        <Button asChild>
          <Link href="/teacher/create">
            <ClickIcon icon={AnimatedCirclePlus} />
            New assignment
          </Link>
        </Button>
      </TeacherPageHeader>
      {!mobile && (
        <div className="flex flex-wrap items-center justify-between gap-3 sm:px-1">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-3xl font-semibold tracking-tight">{greeting}</h2>
            {summary && <p className="mt-1 text-sm text-muted-foreground">{summary}</p>}
          </div>
          {networkName && dataReady && !setupError && (
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              {completionNotice}
              <Link
                href="/teacher/network"
                className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere] hover:text-foreground"
                aria-label={`Open Department: ${networkName}`}
              >
                {networkName}
                <ArrowUpRight className="size-4 shrink-0" />
              </Link>
            </div>
          )}
        </div>
      )}
      {mobile && completionNotice}
      {setupPanel}
      {!setupError &&
        !classesError &&
        (activeCourses.length > 0 || stats.totalAssignments > 0 || archivedClasses.length > 0) && (
          <TeacherDashboardContent
            uid={user?.uid}
            stats={stats}
            dataReady={dataReady}
            pending={{
              action: (
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    asChild
                    className="h-8 !px-1 text-[13px] max-md:h-10 text-muted-foreground"
                  >
                    <Link href="/teacher/grades?class=all&pending=1">
                      View all <ClickIcon icon={AnimatedArrowRight} className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              ),
              rows: pendingGrading.map((submission) => (
                <li key={submission.id}>
                  <Link
                    href={`/teacher/submission/grade?id=${submission.id}`}
                    aria-label={`Grade ${submission.assignmentTitle} for ${submission.studentName || "student"}`}
                    className={`${homeRowLink} min-h-[72px] gap-3.5 py-3`}
                  >
                    <SubmissionAvatar name={submission.studentName || "Student"} />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 [overflow-wrap:anywhere] text-[15px] font-semibold">
                        {submission.studentName || "Student submission"}
                      </p>
                      <p className="mt-0.5 line-clamp-2 [overflow-wrap:anywhere] text-[13px] text-muted-foreground">
                        {submission.assignmentTitle}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-accent-foreground">
                      Grade <ClickIcon icon={AnimatedArrowRight} className="size-3.5" />
                    </span>
                  </Link>
                </li>
              )),
            }}
            assignments={{
              action: (
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 !px-1 text-[13px] max-md:h-10 text-muted-foreground hover:text-foreground"
                >
                  <Link href="/teacher/assignments">
                    View all <ClickIcon icon={AnimatedArrowRight} className="size-3.5" />
                  </Link>
                </Button>
              ),
              rows: recentAssignments.map((assignment) => (
                <li key={assignment.id}>
                  <Link
                    href={`/teacher/assignment-view?id=${assignment.id}`}
                    className={`${homeRowLink} min-h-[72px] gap-3.5 py-3`}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-colors group-hover:text-accent-foreground">
                      <FileText aria-hidden className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="line-clamp-2 [overflow-wrap:anywhere] text-[15px] font-medium">
                        {assignment.title || "Untitled"}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">
                        {assignmentDueLabel(assignment.dueDate)}
                      </span>
                    </div>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                    />
                  </Link>
                </li>
              )),
            }}
            classes={{
              action: (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    asChild
                    className="h-8 !px-1 text-[13px] max-md:h-10 text-muted-foreground hover:text-foreground"
                  >
                    <Link href="/teacher/students">
                      Manage <ClickIcon icon={AnimatedArrowRight} className="size-3.5" />
                    </Link>
                  </Button>
                  {classManager.createButton}
                </div>
              ),
              rows: classManager.rows,
            }}
          />
        )}

      {classManager.dialogs}
    </div>
  );
}
