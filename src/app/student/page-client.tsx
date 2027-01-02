"use client";
import { gradeReleased } from "@/components/student/grade-state";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

import { useIsMobile } from "@/hooks/use-mobile";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useStudentAi } from "@/contexts/student-ai-context";
import {
  invalidateStudentPortalCache,
  useRefreshStudentPortalOnOpen,
  useStudentPortal,
} from "@/contexts/student-portal-context";
import { copyText } from "@/hooks/use-copy";
import { UserAvatar } from "@/components/user-avatar";
import { useAuth } from "@/contexts/auth-context";
import { WorkspaceHeader } from "@/components/ui/workspace";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/lib/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HomeWork } from "@/components/student/home-work";
import { StudentHomeSkeleton, homeWidth } from "@/components/student/home-skeleton";
import { studentHome, type StudentHomeData } from "@/lib/student-home";
import { HomeRoadmap } from "@/components/student/home-roadmap";
import { LogOut, BookOpen, Copy, ChevronDown, ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { NAV_ICONS } from "@/components/nav-icons";
import { RundownDialog } from "@/components/ui/rundown-dialog";
import { errorMessage } from "@/lib/error-utils";
import { localDraftKey, readLocalDraft } from "@/lib/answer-draft";
import { buildStudentRoadmap } from "@/lib/student-roadmap";
import { getCurriculum } from "@/data/curricula";
import { apCourseName, isApCourseId } from "@/data/ap";
import { JoinClassForm } from "@/components/student/join-class-form";
import { CelebrationDialog } from "@/components/invite-celebration";

export default function StudentDashboard({ onLoaded }: { onLoaded?: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  // Raise is mentioned only where the teacher has turned it on for the class.
  const aiOn = useStudentAi() === true;
  const {
    courseId,
    teacherId,
    enrollmentReady: portalEnrollmentReady,
    enrollmentError,
    courseData,
    courseReady,
    assignments,
    submissions,
    teacherInfo,
    dataReady,
    dataError: dashboardError,
    refresh,
  } = useStudentPortal();
  useRefreshStudentPortalOnOpen();
  const [leaving, setLeaving] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const enrollmentReady = portalEnrollmentReady && (!courseId || courseReady);
  const courseName = courseData?.name ?? null;
  const courseCode = courseData?.code ?? null;
  const teacherName = teacherInfo?.name ?? null;
  const teacherAvatar = teacherInfo?.avatar ?? null;

  useEffect(() => {
    if ((dataReady || enrollmentError) && onLoaded) {
      onLoaded();
    }
  }, [dataReady, enrollmentError, onLoaded]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const data = useMemo(
    () =>
      studentHome(assignments, submissions, now, (id) =>
        uid ? readLocalDraft(localDraftKey(id, uid)) : null,
      ),
    [assignments, submissions, uid, now],
  );
  const roadmap = useMemo(
    () =>
      courseId && courseData?.curriculumId
        ? buildStudentRoadmap(
            courseData.curriculumId,
            courseData.curriculumPlan,
            data.items,
            submissions.flatMap((s) =>
              s.assignmentId
                ? [
                    {
                      assignmentId: s.assignmentId,
                      status: s.status,
                      graded: gradeReleased(s),
                      score: s.score,
                    },
                  ]
                : [],
            ),
          )
        : null,
    [courseData, courseId, data.items, submissions],
  );
  const classCurriculum = getCurriculum(courseData?.curriculumId);
  function sourceName(item: StudentHomeData["items"][number]) {
    const source = getCurriculum(item.curriculumId)?.apCourse ?? item.apCourse;
    return classCurriculum && isApCourseId(source) && source !== classCurriculum.apCourse
      ? apCourseName(source)
      : undefined;
  }
  const nextAssignment = data.lead;
  const firstSubmissionDone = submissions.some((s) => s.assignmentId && s.status !== "draft");

  function retryDashboard() {
    void refresh({ force: true });
  }

  const handleLeaveClass = async () => {
    if (!user || !courseId || leaving) return;
    setLeaving(true);
    try {
      const response = await authenticatedFetch("/api/student/enrollment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave" }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      invalidateStudentPortalCache(user.uid);
      await refresh({ force: true });
      toast.success("Successfully left class.");
      router.refresh(); // Refresh to clear context without full reload
    } catch (error: unknown) {
      console.error("Error leaving class:", error);
      toast.error(`Failed to leave class: ${errorMessage(error)}`);
    } finally {
      setLeaving(false);
    }
  };

  // Once per class per browser, and never for a student who has already turned work in: the
  // invite popup before signup promised a class, and this is where they see they are in it.
  const welcomeKey = courseId ? `scorpio-class-welcomed:${courseId}` : null;
  const [welcomed, setWelcomed] = useState<string | null>(null);
  const showWelcome =
    !!welcomeKey &&
    !!courseData &&
    enrollmentReady &&
    dataReady &&
    !dashboardError &&
    !firstSubmissionDone &&
    welcomed !== welcomeKey &&
    !alreadyWelcomed(welcomeKey);
  function dismissWelcome() {
    if (!welcomeKey) return;
    try {
      localStorage.setItem(welcomeKey, "1");
    } catch {
      /* storage unavailable: it stays closed for this visit */
    }
    setWelcomed(welcomeKey);
  }

  const failed = enrollmentError || dashboardError || (courseId && enrollmentReady && !courseData);
  const pending = !enrollmentReady || !dataReady;
  const mobile = useIsMobile();
  const help = (
    <RundownDialog
      triggerLabel="Help"
      title="How Scorpio is laid out"
      steps={[
        {
          title: "1. Home",
          description:
            "Open an assignment under To do, check recent submissions, or select your class name to copy the class code or leave the class.",
          icon: NAV_ICONS.home,
        },
        {
          title: "2. Assignments",
          description:
            "Everything your teacher has set, with what is due soon at the top. Open one to work through its problems.",
          icon: NAV_ICONS.assignments,
        },
        {
          title: "3. Grades",
          description:
            "Everything you turned in. Work waiting for your teacher says Awaiting grade; graded work shows your score, and Details opens the feedback on each answer.",
          icon: NAV_ICONS.grading,
        },
        {
          title: "4. Study",
          description:
            "Review lessons and practice missed topics in Study. Use Notebook for your notes, Formula vault for equations, and Resources for files your teacher shared.",
          icon: NAV_ICONS.study,
        },
        ...(aiOn
          ? [
              {
                title: "5. Raise (optional)",
                description:
                  "Our core uses no AI, so nothing in your coursework requires Raise. Raise is constrained specifically to protect human reasoning — it is there if you want an idea talked through.",
                icon: NAV_ICONS.raise,
              },
              {
                title: "6. If you use Raise",
                description:
                  "Even when your teacher turns Raise on, it refuses to think for you. Share what you've tried or a partial derivation for a hint toward the next step. Each message uses energy and water, so ask when it actually helps.",
                icon: ShieldCheck,
              },
            ]
          : []),
      ]}
    />
  );
  return (
    <div data-student-home className={homeWidth}>
      {!mobile && <WorkspaceHeader title="Home">{help}</WorkspaceHeader>}

      {failed ? (
        <div role="alert" className="space-y-4 py-20 text-center">
          <h2 className="text-lg font-semibold">
            {enrollmentError
              ? "Couldn’t load your enrollment"
              : !courseData
                ? "Couldn’t load your class"
                : "Couldn’t load your assignments"}
          </h2>
          <Button variant="outline" onClick={retryDashboard}>
            Try again
          </Button>
          {courseId && !enrollmentError && (
            <Button variant="ghost" onClick={() => setShowLeaveConfirm(true)} disabled={leaving}>
              <LogOut aria-hidden />
              {leaving ? "Leaving…" : "Leave class"}
            </Button>
          )}
        </div>
      ) : pending ? (
        <StudentHomeSkeleton />
      ) : !courseId ? (
        <section className="mx-auto max-w-md space-y-5 py-16 text-center md:py-28">
          <h2 className="text-2xl font-semibold tracking-tight">Join your class</h2>
          <JoinClassForm onJoined={retryDashboard} />
          <Button asChild variant="ghost">
            <Link href="/student/study">
              Study on your own <ArrowUpRight />
            </Link>
          </Button>
        </section>
      ) : (
        <>
          <div className="mt-4 mb-6 flex min-w-0 flex-col items-start gap-x-5 gap-y-2 md:mt-1 lg:flex-row lg:items-center">
            <DropdownMenu>
              <h2 className="min-w-0 max-w-full text-[25px] leading-tight font-semibold tracking-tight sm:text-[28px]">
                <DropdownMenuTrigger className="group flex w-full cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {courseName || "Your class"}
                  </span>
                  <ChevronDown
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:text-foreground group-data-[state=open]:rotate-180"
                  />
                </DropdownMenuTrigger>
              </h2>
              <DropdownMenuContent
                align="start"
                sideOffset={8}
                className="w-52 rounded-[14px] p-1.5"
              >
                <DropdownMenuItem asChild className="gap-2.5 rounded-[9px] px-3 py-2">
                  <Link href="/student/study">
                    <BookOpen aria-hidden />
                    Open Study
                  </Link>
                </DropdownMenuItem>
                {courseCode && (
                  <DropdownMenuItem
                    className="gap-2.5 rounded-[9px] px-3 py-2"
                    onSelect={async () => {
                      if (await copyText(courseCode)) toast.success("Class code copied");
                      else
                        toast.error(
                          "Couldn’t copy. Select the class code in the header to copy it manually.",
                        );
                    }}
                  >
                    <Copy aria-hidden />
                    Copy class code
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className="mx-1 my-1" />
                <DropdownMenuItem
                  className="gap-2.5 rounded-[9px] px-3 py-2"
                  variant="destructive"
                  disabled={leaving}
                  onSelect={() => setShowLeaveConfirm(true)}
                >
                  <LogOut aria-hidden />
                  {leaving ? "Leaving…" : "Leave class"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {(teacherName || courseCode) && (
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground lg:border-l lg:pl-5">
                {teacherName && (
                  <span className="flex min-w-0 items-center gap-2">
                    <UserAvatar
                      avatar={teacherAvatar}
                      uid={teacherId ?? undefined}
                      name={teacherName}
                      className="size-6 shrink-0 text-[10px]"
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{teacherName}</span>
                  </span>
                )}
                {courseCode && (
                  <span
                    className="min-w-0 select-all break-all text-xs tracking-wide"
                    title="Class code"
                  >
                    <span className="sr-only">Class code </span>
                    {courseCode}
                  </span>
                )}
              </div>
            )}
          </div>
          {roadmap && <HomeRoadmap key={courseId} roadmap={roadmap} />}
          <HomeWork data={data} first={!firstSubmissionDone} now={now} sourceName={sourceName} />
        </>
      )}

      {mobile && !pending && <div className="mt-6 flex justify-center">{help}</div>}
      <CelebrationDialog
        open={showWelcome}
        onOpenChange={(open) => !open && dismissWelcome()}
        eyebrow="You’re in"
        title={`Welcome to ${courseName || "your class"}`}
        body={
          <>
            {teacherName ? `${teacherName} is your teacher. ` : ""}
            {nextAssignment
              ? `Your first assignment, ${nextAssignment.title}, is on Home under To do. You can save a draft and come back to it.`
              : "Nothing is assigned yet. When your teacher posts work, it shows up on Home under To do."}
          </>
        }
        action={nextAssignment ? "Show me" : "Got it"}
      />

      <ConfirmDialog
        open={showLeaveConfirm}
        onOpenChange={setShowLeaveConfirm}
        title={`Leave ${courseName || "your class"}?`}
        description="You’ll lose access to this class’s assignments and resources. You’ll need a class code or invite link to rejoin."
        onConfirm={handleLeaveClass}
        confirmText="Leave Class"
        cancelText="Stay"
      />
    </div>
  );
}

function alreadyWelcomed(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
