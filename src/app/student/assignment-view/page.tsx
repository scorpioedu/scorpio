"use client";
import { gradeReleased, questionGrade } from "@/components/student/grade-state";
import { RouteLoading } from "@/components/route-loading";
import { isSubmissionLate, type DueDateLike } from "@/lib/due-date";
import { typesetQuantities } from "@/lib/physics-typography";
import { AnswerReview } from "./answer-review";
import { Diagram } from "@/components/diagram";
import { questionRuns, startQuestion, splitProblemFigure } from "@/lib/question-layout";
import { ProblemFigure, problemFigure, elevatorStem } from "@/components/student/problem-figure";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { topicPracticeHref } from "@/components/student/study-display";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ListChecks, Ellipsis, X, CloudUpload } from "lucide-react";
import { WorkspaceHeader } from "@/components/ui/workspace";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

import { useCallback, useEffect, useMemo, useState, useRef, Suspense } from "react";
import { useModalA11y } from "@/hooks/use-modal-a11y";
import { getTimerExpiryAction, GRACE_PERIOD_SECONDS, resumeTimer } from "@/lib/assignment-timer";
import { isCountedLeave } from "@/lib/leave-detection";
import { useSearchParams, useRouter } from "next/navigation";
import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { db, uploadFilesToStorage, type WorkFile } from "@/lib/firebase";
import { useStudentAi } from "@/contexts/student-ai-context";
import {
  invalidateStudentPortalCache,
  invalidateStudentSubmissions,
} from "@/contexts/student-portal-context";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { useCopy } from "@/hooks/use-copy";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { Clock, Upload, FileText, Image as ImageIcon, AlertCircle, Lock } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { CalculatorIcon as AnimatedCalculator } from "@animateicons/react/lucide/calculator-icon";
import { BookOpenIcon as AnimatedBookOpen } from "@animateicons/react/lucide/book-open-icon";
import { ChartLineIcon as AnimatedChartLine } from "@animateicons/react/lucide/chart-line-icon";
import { RaiseAnimatedIcon } from "@/components/ui/raise-logo";
import { PlayIcon as AnimatedPlay } from "@animateicons/react/lucide/play-icon";
import { SaveIcon as AnimatedSave } from "@animateicons/react/lucide/save-icon";
import { SendIcon as AnimatedSend } from "@animateicons/react/lucide/send-icon";
import { UploadIcon as AnimatedUpload } from "@animateicons/react/lucide/upload-icon";
import { XIcon as AnimatedX } from "@animateicons/react/lucide/x-icon";
import { toast } from "@/lib/toast";
import { MathInputField } from "@/components/math-input";
import { NumericUnitHint } from "@/components/student/numeric-unit-hint";
import "katex/dist/katex.min.css";
import { getAssignmentPoints } from "@/lib/assignment-points";
import {
  ScientificCalculator,
  type CalculatorMode,
} from "@/components/calculator/scientific-calculator";
import { RaiseHelpPanel } from "@/components/student/raise-help-panel";
import { errorMessage } from "@/lib/error-utils";
import type { SolutionsResponse } from "@/app/api/assignments/[id]/solutions/types";
import { solutionsNotice } from "./solution-block";
import { ChoiceList, QuestionStem } from "@/components/student/question-parts";
import { FeedbackCards, WorkedSolution } from "./feedback-cards";
import { QuestionNav } from "./question-nav";
import { guideUnitOf, misconceptionGuideHref, topicGuideHref, useUnitGuides } from "./guide-links";
import { ReadFirst } from "./read-first";
import { LessonDialog, useLessons, type LessonTarget } from "@/components/guide/lesson-dialog";
import { getCurriculum } from "@/data/curricula";
import { lessonCourse, readFirstTopics } from "@/lib/read-first";
import {
  clearLocalDraft,
  localDraftKey,
  pickStartingAnswers,
  readLocalDraft,
  sameAnswers,
  toMillis,
  writeLocalDraft,
  type Answers,
} from "@/lib/answer-draft";

/** How often unsent answers are synced to the server draft while the student is working. */
const AUTOSAVE_INTERVAL_MS = 30_000;

/** What the autosave label says: nothing until the first change. */
type AutosaveStatus = "idle" | "unsaved" | "saving" | "saved" | "local";

interface Question {
  id: string;
  text: string;
  type: "text" | "multiple-choice" | "true-false" | "short-answer" | "numeric";
  options?: string[];
  correctAnswer?: string;
  points?: number;
  /** The AP topic the question practises ("4.2"), on course sets. */
  apTopic?: string;
}

/** One answer inside a stored submission; graded fields are present once a teacher or the AI has graded it. */
interface SubmissionAnswer {
  questionId: string;
  answer?: string;
  score?: number;
  maxPoints?: number;
  feedback?: string;
  [key: string]: unknown;
}

/** A stored submission as returned by Firestore or the submissions API. */
interface ExistingSubmission {
  id: string;
  status?: string;
  graded?: boolean;
  score?: number;
  answers?: SubmissionAnswer[];
  [key: string]: unknown;
}

interface Assignment {
  id: string;
  title: string;
  description: string;
  dueDate: Date | null;
  questions: Question[];
  gradingType?: "ai" | "manual";
  timeLimit?: number;
  requireWorkSubmission?: boolean;
  allowAIHelp?: boolean;
  allowCalculator?: boolean;
  enableTabDetection?: boolean;
  lockdownMode?: boolean;
  type?: string;
  teacherId?: string;
  courseId?: string;
  /** The course the assignment is a set of; its guides are linked from the questions. */
  curriculumId?: string;
  /** "Read the lessons first": the topics to read before the problems open, and their course. */
  readFirst?: { curriculumId: string; topics: string[] };
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  questionIndex?: number | null;
}

/** A quiet word beside the progress bar saying where the answers are. */
function AutosaveLabel({ status, lockdown }: { status: AutosaveStatus; lockdown: boolean }) {
  if (status === "idle") return null;
  const text =
    status === "saving"
      ? "Saving draft…"
      : status === "saved"
        ? "Draft saved to account"
        : lockdown
          ? "Browser draft"
          : status === "local"
            ? "Draft not synced"
            : "Waiting to sync";
  return (
    <span
      role="status"
      aria-live="polite"
      title={
        lockdown
          ? "Drafts stay in this browser if browser storage is available."
          : status === "local"
            ? "Scorpio could not sync your draft. Try Save draft when your connection returns."
            : status === "unsaved"
              ? "Your answers sync to your account every 30 seconds."
              : undefined
      }
      className="text-sm text-muted-foreground"
    >
      {text}
    </span>
  );
}

function AssignmentDetailContent() {
  const isMobile = useIsMobile();
  const reduced = useReducedMotion();
  const searchParams = useSearchParams();
  const id = searchParams ? (searchParams.get("id") ?? "") : "";
  // Opened from Grades ("Full view") or Home: Back returns there instead of to Assignments.
  const fromParam = searchParams?.get("from");
  const backHref =
    fromParam === "grades"
      ? "/student/grades"
      : fromParam === "home"
        ? "/student"
        : "/student/assignments";
  // Home's "Start your first assignment" adds this: a new student gets the short briefing first.
  const firstAssignment = searchParams?.get("first") === "1";
  const router = useRouter();
  const { user, profile } = useAuth();
  // Hints need Raise on for the class as well as allowed on this assignment.
  const aiOn = useStudentAi() === true;
  const [review, setReview] = useState(false);
  const [worksheet, setWorksheet] = useState(false);
  const [details, setDetails] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const requested = searchParams?.get("question");
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const totalPoints = getAssignmentPoints(assignment?.questions);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  /** Saving a draft: its own state, so the Submit button never looks like it is submitting. */
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [existingSubmission, setExistingSubmission] = useState<ExistingSubmission | null>(null);

  // Autosave: every change is copied to this browser at once, and synced to the server draft
  // every AUTOSAVE_INTERVAL_MS (and when the tab is hidden). Lockdown keeps only the local copy.
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>("idle");
  /** Set once the stored answers are loaded, so the empty answers on mount never overwrite the copy. */
  const draftReadyRef = useRef(false);
  /** The answers the server draft last held, to tell whether there is anything to sync. */
  const lastSyncedRef = useRef<Answers>({});
  /** One server save at a time (manual or automatic): the one in flight, if any. */
  const savingRef = useRef<Promise<boolean> | null>(null);
  /** The latest server save, kept current by an effect after its definition. */
  const syncDraftRef = useRef<() => Promise<void>>(async () => {});
  /** The current answers, for the autosave timer and for answers typed during a save. */
  const answersRef = useRef<Answers>(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Timer State
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  /** Every lesson the teacher asked for is read (always true when none is asked for). */
  const [lessonsRead, setLessonsRead] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [inGracePeriod, setInGracePeriod] = useState(false);

  // File Upload State
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{ [key: number]: number }>({});

  // Tab unfocus tracking
  const [unfocusCount, setUnfocusCount] = useState(0);
  const [showUnfocusPopup, setShowUnfocusPopup] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const ignoreNextBlurRef = useState({ current: false })[0];
  const lastUploadClickTime = useRef<number>(0);
  // When the page lost focus, or null while the student is on it. A leave is only counted once the
  // student is back and was away long enough to have done something else.
  const awaySince = useRef<number | null>(null);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (assignment?.lockdownMode && hasStarted && !submitted) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      if (assignment?.lockdownMode) {
        e.preventDefault();
        // Use toast or alert
        toast.error("Copying is disabled in Lockdown Mode to maintain academic integrity.");
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (assignment?.lockdownMode) {
        e.preventDefault();
      }
    };

    const handleFullscreenChange = () => {
      if (assignment?.lockdownMode && hasStarted && !submitted && !document.fullscreenElement) {
        setUnfocusCount((count) => count + 1);
        setShowUnfocusPopup(true);
      }
    };

    // A notification banner, the keyboard's emoji picker, a permission prompt or a slip of the
    // finger takes focus for a moment, most of all on phones. Those are not leaving the assignment,
    // so only an absence of a few seconds counts.
    const handleBlur = (event?: Event) => {
      if (!assignment?.enableTabDetection || !hasStarted || submitted) return;
      const visible = document.visibilityState !== "hidden";
      // The tab being shown again is a return even if the browser has not handed focus back yet
      // (some phones never fire a focus event after coming back from another app).
      const shownAgain = visible && event?.type === "visibilitychange";
      const away = !visible || (!document.hasFocus() && !shownAgain);

      if (away) {
        if (ignoreNextBlurRef.current) {
          ignoreNextBlurRef.current = false;
          return;
        }
        // The file picker takes focus too: ignore a leave right after an upload button was clicked.
        if (Date.now() - lastUploadClickTime.current < 2000) return;
        if (awaySince.current === null) awaySince.current = Date.now();
        return;
      }

      const since = awaySince.current;
      awaySince.current = null;
      if (since !== null && isCountedLeave(Date.now() - since)) {
        setUnfocusCount((count) => count + 1);
        setShowUnfocusPopup(true);
      }
    };

    // Discourage browser back button in lockdown
    const handlePopState = () => {
      if (assignment?.lockdownMode && hasStarted && !submitted) {
        window.history.pushState(null, "", window.location.href);
        toast.error(
          "Navigation is locked. Please complete and submit your assignment before leaving.",
        );
      }
    };

    if (assignment?.lockdownMode && hasStarted && !submitted) {
      window.history.pushState(null, "", window.location.href);
      window.addEventListener("popstate", handlePopState);
    }

    if (assignment?.enableTabDetection && hasStarted && !submitted) {
      window.addEventListener("blur", handleBlur);
      window.addEventListener("focus", handleBlur);
      document.addEventListener("visibilitychange", handleBlur);
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleBlur);
      document.removeEventListener("visibilitychange", handleBlur);
    };
  }, [ignoreNextBlurRef, assignment, submitted, hasStarted]);

  const uid = user?.uid;
  const profileCourseId = profile?.courseId;
  const profileTeacherId = profile?.teacherId;

  useEffect(() => {
    if (!id || !uid) return;
    let active = true;
    draftReadyRef.current = false;
    lastSyncedRef.current = {};
    timeRanOutAwayRef.current = false;
    setLoading(true);
    setAssignment(null);
    setReview(false);
    setWorksheet(false);
    setLessonsRead(false);
    setActiveIndex(0);
    setDetails(false);
    setAiMessages([]);
    setAiInput("");
    setAiHelperOpen(false);
    setFocusedQuestionIndex(0);
    setAnswers({});
    setSubmitted(false);
    setSubmitError(null);
    setExistingSubmission(null);
    setSolutions(null);
    setUploadedFiles([]);
    setUploadProgress({});
    setUnfocusCount(0);
    setHasStarted(false);
    setTimeLeft(null);
    setTimerActive(false);
    setInGracePeriod(false);
    setAutosaveStatus("idle");

    async function fetchAssignment() {
      if (!uid) return;
      try {
        const submissionsQuery = query(
          collection(db, "submissions"),
          where("assignmentId", "==", id),
          where("studentId", "==", uid),
        );
        const [docSnap, submissionsSnap] = await Promise.all([
          getDoc(doc(db, "assignments", id)),
          getDocs(submissionsQuery),
        ]);
        if (!active) return;

        if (docSnap.exists()) {
          const data = docSnap.data();

          // Check if student belongs to this teacher or course (New Unified Logic)
          let studentCourseId = profileCourseId;
          let studentTeacherId = profileTeacherId;

          // Fallback to legacy if profile is not yet fully populated or missing
          if (!studentCourseId || !studentTeacherId) {
            try {
              const studentDoc = await getDoc(doc(db, "students", uid));
              if (studentDoc.exists()) {
                const sData = studentDoc.data();
                studentCourseId = studentCourseId || sData.courseId;
                studentTeacherId = studentTeacherId || sData.teacherId;
              }
            } catch (e) {
              console.error("Could not fetch legacy student profile", e);
            }
          }

          // --- LEGACY RESOLUTION START ---
          if (studentTeacherId && !studentCourseId) {
            const codeMatch = await getDocs(
              query(collection(db, "courses"), where("code", "==", studentTeacherId.trim())),
            );
            if (!codeMatch.empty) {
              const courseDoc = codeMatch.docs[0];
              const courseData = courseDoc.data();
              studentCourseId = courseDoc.id;
              studentTeacherId = courseData.teacherId;
            }
          }
          // --- LEGACY RESOLUTION END ---
          if (!active) return;

          if (data.courseId) {
            // Strict Course Check
            if (studentCourseId !== data.courseId) {
              console.log("Unauthorized: Student not in this course");
              setLoading(false);
              return;
            }
          } else if (data.teacherId) {
            // Legacy Teacher Check
            if (studentTeacherId !== data.teacherId) {
              console.log("Unauthorized: Student linked to different teacher");
              setLoading(false);
              return;
            }
          }

          const assignmentData = {
            id: docSnap.id,
            title: data.title,
            description: data.description,
            dueDate: data.dueDate?.toDate?.() ?? (data.dueDate ? new Date(data.dueDate) : null),
            questions: data.questions || [],
            gradingType: data.gradingType || "ai",
            timeLimit: data.timeLimit,
            requireWorkSubmission: data.requireWorkSubmission || false,
            allowAIHelp: data.allowAIHelp || false,
            allowCalculator: data.allowCalculator || false,
            // Both are off unless the teacher turned them on. Assignments saved before these fields
            // existed used to open locked and watched; in December 2026 the only such assignments
            // in a class were in classes with no students yet, so nobody was relying on that.
            enableTabDetection: data.enableTabDetection ?? false,
            lockdownMode: data.lockdownMode ?? false,
            type: data.type || "standard",
            teacherId: data.teacherId || studentTeacherId,
            courseId: data.courseId || studentCourseId,
            curriculumId: typeof data.curriculumId === "string" ? data.curriculumId : undefined,
            readFirst: (() => {
              const topics = readFirstTopics(data);
              const course = lessonCourse(data);
              return topics.length && course ? { curriculumId: course, topics } : undefined;
            })(),
          };

          setAssignment(assignmentData);

          const restorePosition = (restored: Answers, final = false) => {
            const index = startQuestion(assignmentData.questions, final ? {} : restored, requested);
            setActiveIndex(index);
            setFocusedQuestionIndex(index);
          };
          if (!submissionsSnap.empty) {
            const existingData = submissionsSnap.docs[0].data();
            setExistingSubmission({ ...existingData, id: submissionsSnap.docs[0].id });

            if (existingData.status === "draft") {
              setSubmitted(false);
              setHasStarted(true);
            } else {
              setSubmitted(true);
              setHasStarted(true); // Already submitted means started
            }

            // Populate answers from existing submission
            const existingAnswers: Record<string, string> = {};
            (existingData.answers as SubmissionAnswer[] | undefined)?.forEach((ans) => {
              existingAnswers[ans.questionId] = String(ans.answer ?? "");
            });
            lastSyncedRef.current = existingAnswers;
            if (existingData.status === "draft") {
              // A copy in this browser newer than the server draft (typed after the last sync).
              const restored = pickStartingAnswers(
                existingAnswers,
                toMillis(existingData.updatedAt),
                readLocalDraft(localDraftKey(id, uid)),
              );
              setAnswers(restored.answers);
              restorePosition(restored.answers);
              if (restored.fromLocal) setAutosaveStatus("unsaved");
            } else {
              clearLocalDraft(localDraftKey(id, uid));
              setAnswers(existingAnswers);
              restorePosition(existingAnswers, true);
            }
          } else if (
            !assignmentData.timeLimit &&
            !assignmentData.lockdownMode &&
            !firstAssignment &&
            !assignmentData.readFirst
          ) {
            // No timer, no lockdown and nothing to read first, so "started" immediately. Lockdown
            // needs the Start button: fullscreen can only be asked for from a click.
            setHasStarted(true);
          }
          if (submissionsSnap.empty) {
            // Nothing on the server yet, but answers typed here before the first sync.
            const local = readLocalDraft(localDraftKey(id, uid));
            restorePosition(local?.answers ?? {});
            if (local && !sameAnswers(local.answers, {})) {
              setAnswers(local.answers);

              setAutosaveStatus("unsaved");
            }
          }
          draftReadyRef.current = true;

          // A timed assignment that is not handed in yet (never saved, or a saved draft) carries
          // on from when it was started on this device. Time that ran out while away hands it in.
          const handedIn =
            !submissionsSnap.empty && submissionsSnap.docs[0].data().status !== "draft";
          if (assignmentData.timeLimit && !handedIn) {
            const startKey = `assignment_start_${id}_${uid}`;
            const limitKey = `assignment_limit_${id}_${uid}`;
            const startedAt = Number(localStorage.getItem(startKey));
            const startedLimit = localStorage.getItem(limitKey);
            // The limit the clock was started under. A start saved before this was recorded counts
            // only when nothing was saved yet (as before); a draft needs the same limit, so a limit
            // the teacher added or changed later never hands work in the moment it opens.
            const sameLimit =
              startedLimit === null
                ? submissionsSnap.empty
                : Number(startedLimit) === Number(assignmentData.timeLimit);
            const resumed = resumeTimer(
              assignmentData.timeLimit,
              startedAt,
              Date.now(),
              Boolean(assignmentData.requireWorkSubmission),
            );
            // A start from before the limit was recorded, already out of time: the page used to
            // show 0:00 and let the student carry on, and that start may predate the time limit
            // itself. It gets a fresh clock below rather than handing in blank work on opening.
            const staleStart = startedLimit === null && resumed.timeLeft <= 0;
            if (Number.isFinite(startedAt) && startedAt > 0 && sameLimit && !staleStart) {
              if (resumed.timeLeft <= 0) timeRanOutAwayRef.current = true;
              setTimeLeft(resumed.timeLeft);
              setInGracePeriod(resumed.inGracePeriod);
              setHasStarted(true);
              setTimerActive(true);
            } else if (startedAt > 0) {
              // Started under another limit: the clock starts over under the current one.
              localStorage.setItem(startKey, Date.now().toString());
              localStorage.setItem(limitKey, String(assignmentData.timeLimit));
              setTimeLeft(Math.round(assignmentData.timeLimit * 60));
              setInGracePeriod(false);
              setHasStarted(true);
              setTimerActive(true);
            }
          }
        }
      } catch (error) {
        console.error("Error fetching assignment:", error);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchAssignment();
    return () => {
      active = false;
    };
  }, [id, uid, profileCourseId, profileTeacherId, firstAssignment, requested]);

  // Correct answers and worked solutions. Only requested once handed in or graded, so opening
  // an unfinished assignment doesn't spend rate-limit budget or Firestore reads.
  const [solutions, setSolutions] = useState<SolutionsResponse | null>(null);
  const assignmentId = assignment?.id;
  const isGraded = gradeReleased(existingSubmission);
  useEffect(() => {
    if (!assignmentId || !uid || (!submitted && !isGraded)) return;
    let active = true;
    authenticatedFetch(`/api/assignments/${encodeURIComponent(assignmentId)}/solutions`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SolutionsResponse | null) => {
        if (active && data && typeof data.solutions === "object") setSolutions(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [assignmentId, uid, submitted, isGraded]);

  const gradedAnswerMap = useMemo(() => {
    const map = new Map<string, SubmissionAnswer>();
    if (!isGraded || !existingSubmission?.answers) return map;
    for (const a of existingSubmission.answers) {
      map.set(a.questionId, a);
    }
    return map;
  }, [isGraded, existingSubmission?.answers]);

  // Guides are loaded only for graded work whose answers carry a misconception tag.
  const taggedUnits = isGraded
    ? (assignment?.questions ?? []).flatMap((q) => {
        const tags = gradedAnswerMap.get(q.id)?.misconceptions;
        const unit = guideUnitOf(q.apTopic);
        return unit !== null && Array.isArray(tags) && tags.length ? [unit] : [];
      })
    : [];
  const unitGuides = useUnitGuides(assignment?.curriculumId, taggedUnits);

  // A question's lesson opens in a dialog over the assignment, so reading it never leaves the page
  // (answers stay put, and a watched assignment does not count it as leaving). The lessons load the
  // first time one is opened; Previous / Next step through this assignment's topics.
  const [lesson, setLesson] = useState<LessonTarget | null>(null);
  const [lessonsWanted, setLessonsWanted] = useState(false);
  const lessonTopics = [
    ...new Set(
      (assignment?.questions ?? [])
        .map((q) => q.apTopic)
        .filter(
          (t): t is string =>
            typeof t === "string" && !!topicGuideHref(assignment?.curriculumId, t),
        ),
    ),
  ];
  const lessons = useLessons(assignment?.curriculumId, lessonsWanted ? lessonTopics : []);
  const lessonApCourse = assignment?.curriculumId
    ? getCurriculum(assignment.curriculumId)?.apCourse
    : undefined;
  const openLesson = (topic: string | undefined, anchor?: string) => {
    if (!topic) return;
    setLessonsWanted(true);
    setLesson({ topic, ...(anchor ? { anchor } : {}) });
  };

  const timeLeftRef = useRef<number | null>(null);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  // Timer: one interval for as long as the timer is active (H-002). Expiry is handled in the next effect.
  useEffect(() => {
    if (!timerActive) return;

    // Counted from the clock, so a sleeping laptop or a slowed background tab can't stretch it.
    const endsAt = Date.now() + Math.max(0, timeLeftRef.current ?? 0) * 1000;
    const interval = setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    }, 1000);

    return () => clearInterval(interval);
  }, [timerActive, inGracePeriod]);

  // Latest handleSubmit (kept current by an effect after its definition), so expiry never submits a stale closure.
  const handleSubmitRef = useRef<() => Promise<void>>(async () => {});
  /** Set when the timer hands the work in: a required upload no longer blocks it. */
  const timeUpRef = useRef(false);
  const [timeUp, setTimeUp] = useState(false);
  /** Set when the time had already run out when the page opened (closed tab, saved draft). */
  const timeRanOutAwayRef = useRef(false);
  /** One hand-in at a time: the timer can fire while a manual submit is still uploading. */
  const submittingRef = useRef(false);

  const hasGraceOption = Boolean(assignment?.requireWorkSubmission && assignment?.timeLimit);
  useEffect(() => {
    if (!timerActive) return;
    const action = getTimerExpiryAction(timeLeft, inGracePeriod, hasGraceOption);
    if (action === "start-grace") {
      // Work submission is required with a time limit: enter the grace period
      setInGracePeriod(true);
      setTimeLeft(GRACE_PERIOD_SECONDS);
    } else if (action === "submit") {
      setTimerActive(false);
      // Time is up: hand in what there is, uploaded work or not. After this render, so the latest
      // handleSubmit (with the answers just loaded) is the one that runs.
      timeUpRef.current = true;
      setTimeUp(true);
      window.setTimeout(() => handleSubmitRef.current(), 0);
    }
  }, [timerActive, timeLeft, inGracePeriod, hasGraceOption]);

  const handleStartAssignment = () => {
    if (!assignment || !user) return;

    if (assignment.timeLimit) {
      localStorage.setItem(`assignment_start_${assignment.id}_${user.uid}`, Date.now().toString());
      localStorage.setItem(
        `assignment_limit_${assignment.id}_${user.uid}`,
        String(assignment.timeLimit),
      );
      setTimeLeft(assignment.timeLimit * 60);
      setTimerActive(true);
    }
    setHasStarted(true);

    // Request fullscreen for Lockdown Mode
    if (assignment.lockdownMode) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
        // If it fails (some browsers or if not user-triggered), we still continue,
        // but tab detection will catch them anyway
      });
    }
  };

  // AI Helper Logic
  const [aiHelperOpen, setAiHelperOpen] = useState(false);
  const canUseHints = aiOn && !!assignment?.allowAIHelp && !submitted;
  const [isDraggingRaise, setIsDraggingRaise] = useState(false);
  const raisePanelRef = useRef<ImperativePanelHandle>(null);
  const closeAiHelper = useCallback(() => setAiHelperOpen(false), []);
  const mobileDrawerRef = useModalA11y<HTMLDivElement>(
    isMobile && canUseHints && aiHelperOpen,
    closeAiHelper,
  );

  useEffect(() => {
    if (isMobile || !aiOn) return;
    const panel = raisePanelRef.current;
    if (!panel) return;
    if (aiHelperOpen) {
      if (panel.isCollapsed()) panel.expand(32);
    } else {
      if (!panel.isCollapsed()) panel.collapse();
    }
  }, [aiHelperOpen, isMobile, aiOn]);
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([]);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [focusedQuestionIndex, setFocusedQuestionIndex] = useState<number | null>(null);
  const { copiedId: copiedMessageId, copy: copyMessage } = useCopy();
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculatorMode, setCalculatorMode] = useState<CalculatorMode>("desmos-sci");
  const [calculatorRestore, setCalculatorRestore] = useState(0);

  const handleCopyMessage = (id: string, text: string) => void copyMessage(text, id);

  const handleResetChat = () => {
    setAiMessages([]);
    setAiInput("");
    toast.info("Conversation cleared");
  };

  const openGraph = () => {
    setCalculatorMode("desmos-graph");
    setCalculatorRestore((n) => n + 1);
    setCalculatorOpen(true);
  };

  const handleAiSendMessage = async (customMessage?: string) => {
    const textToSend = customMessage || aiInput;
    if (!textToSend.trim() || aiLoading || !assignment || !canUseHints) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: textToSend,
    };

    setAiMessages((prev) => [...prev, userMessage]);
    if (!customMessage) setAiInput("");
    setAiLoading(true);

    try {
      // Highlight focused question in the prompt context if one is selected
      const focusedContext =
        focusedQuestionIndex !== null && assignment.questions[focusedQuestionIndex]
          ? `\nCURRENT STUDENT FOCUS: Question ${focusedQuestionIndex + 1} (${assignment.questions[focusedQuestionIndex].points || 10} pts): "${assignment.questions[focusedQuestionIndex].text}"\n\n`
          : "";

      // Construct comprehensive context
      const assignmentContext = `${focusedContext}ASSIGNMENT TITLE: ${assignment.title}
ASSIGNMENT DESCRIPTION: ${assignment.description}

ASSIGNMENT QUESTIONS:
${assignment.questions
  .map((q, i) => {
    const optionsStr =
      q.type === "multiple-choice" && q.options
        ? `\nOptions: ${q.options.map((opt, idx) => `${String.fromCharCode(65 + idx)}) ${opt}`).join(", ")}`
        : "";
    const isFocused = i === focusedQuestionIndex ? " [CURRENTLY FOCUSED BY STUDENT]" : "";
    return `QUESTION ${i + 1}${isFocused}:
Type: ${q.type}
Text: ${q.text || "[This question has no text description. Refer to the assignment title/description.]"}${optionsStr}`;
  })
  .join("\n\n")}`;

      // Include current student answers in context if they exist
      const studentAnswersContext =
        Object.keys(answers).length > 0
          ? `\n\nSTUDENT'S CURRENT ANSWERS (DRAFT):\n${assignment.questions
              .map((q, i) => (answers[q.id] ? `Question ${i + 1} Answer: ${answers[q.id]}` : ""))
              .filter(Boolean)
              .join("\n")}`
          : "";

      const fullContext = assignmentContext + studentAnswersContext;

      // Map local ChatMessage to the format our API expects
      const historyForAi = aiMessages.map((m) => ({ role: m.role, content: m.content }));

      const response = await authenticatedFetch("/api/student/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage.content,
          userId: user?.uid,
          role: "student",
          mode: "tutor",
          chatHistory: historyForAi,
          assignmentContext: fullContext,
          // Lets the server pick the diagram kinds of this assignment's course.
          assignmentId: assignment?.id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        // A plain 500 says only "Internal server error"; the generic text in the catch reads better.
        throw new Error(response.status === 500 ? "" : errorData.error || "");
      }

      const data = await response.json();
      const responseText = data.response || "No response received.";

      const aiResponse: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: responseText,
        questionIndex: focusedQuestionIndex,
      };
      setAiMessages((prev) => [...prev, aiResponse]);
    } catch (error: unknown) {
      console.error("AI Error:", error);
      setAiMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: errorMessage(error) || "Raise couldn't reply just now. Please try again.",
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const validFiles: File[] = [];
    const invalidFiles: string[] = [];

    files.forEach((file) => {
      const isValidType = file.type === "application/pdf" || file.type.startsWith("image/");
      const isValidSize = file.size <= 10 * 1024 * 1024; // 10MB limit (images will be compressed)

      if (!isValidType) {
        invalidFiles.push(`${file.name}: Invalid type (PDF or images only)`);
      } else if (!isValidSize) {
        invalidFiles.push(`${file.name}: Too large (max 10MB)`);
      } else {
        validFiles.push(file);
      }
    });

    if (invalidFiles.length > 0) {
      toast.error("Some files were not added:\n" + invalidFiles.join("\n"));
    }

    setUploadedFiles((prev) => [...prev, ...validFiles]);
    // Reset upload progress for new files and clear input so re-selecting a removed file fires onChange
    setUploadProgress({});
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const answeredCount = (assignment?.questions ?? []).filter((q) =>
    (answers[q.id] ?? "").trim(),
  ).length;
  /**
   * Saves the answers as the server draft. `quiet` is the autosave: no toasts, no button state, and
   * a failure leaves the copy in this browser to be synced next time.
   */
  const saveDraftToServer = async (quiet: boolean): Promise<boolean> => {
    if (!assignment || !user || submittingRef.current || submitted) return false;
    if (savingRef.current) {
      // An autosave is running. The next tick picks up anything newer; a click waits for it and
      // then saves, so "Save draft & leave" never silently stays put.
      if (quiet) return false;
      await savingRef.current.catch(() => false);
    }
    const run = writeDraft(quiet);
    savingRef.current = run;
    try {
      return await run;
    } finally {
      if (savingRef.current === run) savingRef.current = null;
    }
  };

  const writeDraft = async (quiet: boolean): Promise<boolean> => {
    if (!assignment || !user) return false;
    if (quiet) {
      setAutosaveStatus("saving");
    } else {
      ignoreNextBlurRef.current = true;
      setSavingDraft(true);
    }
    const sent = answersRef.current;
    try {
      // Fetch student name from profile or students collection
      let studentName = profile?.displayName || user.displayName || "";
      if (!studentName) {
        try {
          const studentDoc = await getDoc(doc(db, "students", user.uid));
          if (studentDoc.exists()) {
            studentName = studentDoc.data().name || studentName;
          }
        } catch (error) {
          console.error("Error fetching student name:", error);
        }
      }

      const answersArray = assignment.questions.map((q) => ({
        questionId: q.id,
        questionText: q.text,
        answer: sent[q.id] || "",
      }));

      const submissionData = {
        assignmentId: assignment.id,
        studentId: user.uid,
        studentName: studentName,
        studentEmail: user.email,
        answers: answersArray,
        status: "draft",
        teacherId: assignment.teacherId,
        courseId: assignment.courseId,
        updatedAt: new Date(),
      };

      const response = await authenticatedFetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...submissionData, submissionId: existingSubmission?.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      // Autosave runs every 30 s: it must not refetch the shared lists each time. Only the first
      // save (a new draft Home should show) and a deliberate save refresh the submissions list.
      if (!quiet || !existingSubmission?.id) invalidateStudentSubmissions(user.uid);
      setExistingSubmission({ ...submissionData, id: result.id });
      lastSyncedRef.current = sent;
      // Answers typed while the request was out still need a sync.
      setAutosaveStatus(sameAnswers(answersRef.current, sent) ? "saved" : "unsaved");
      if (!quiet) toast.success("Draft saved!");
      return true;
    } catch (error) {
      console.error("Error saving draft:", error);
      // The answers are still in this browser; the label says so instead of a toast every 30 s.
      setAutosaveStatus("local");
      if (!quiet) toast.error("Failed to save draft.");
      return false;
    } finally {
      if (!quiet) setSavingDraft(false);
    }
  };

  const handleSaveDraft = () => saveDraftToServer(false);

  // Debounce localStorage writes so typing doesn't synchronously serialize on every keystroke,
  // and flush on pagehide so closing/refreshing immediately after typing never drops answers.
  useEffect(() => {
    if (!draftReadyRef.current || !assignment || !user || submitted) return;
    const key = localDraftKey(assignment.id, user.uid);
    if (!sameAnswers(answers, lastSyncedRef.current)) setAutosaveStatus("unsaved");
    const flush = () => writeLocalDraft(key, answersRef.current);
    const timer = window.setTimeout(flush, 350);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
    };
  }, [answers, assignment, user, submitted]);

  useEffect(() => {
    syncDraftRef.current = async () => {
      if (assignment?.lockdownMode) {
        // Lockdown never saves a server draft (reopening one would skip the fullscreen start).
        if (!sameAnswers(answersRef.current, lastSyncedRef.current)) setAutosaveStatus("local");
        return;
      }
      if (sameAnswers(answersRef.current, lastSyncedRef.current)) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setAutosaveStatus("local");
        return;
      }
      await saveDraftToServer(true);
    };
  });

  // Sync the server draft every so often, and when the tab is hidden (a phone switching apps, a
  // closed laptop), while the student is working.
  const autosaveOn = Boolean(assignment && user && hasStarted && !submitted);
  useEffect(() => {
    if (!autosaveOn) return;
    const interval = window.setInterval(() => void syncDraftRef.current(), AUTOSAVE_INTERVAL_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") void syncDraftRef.current();
    };
    const onOnline = () => void syncDraftRef.current();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
    };
  }, [autosaveOn]);

  const handleBackClick = () => {
    const hasUnsavedWork =
      !sameAnswers(answersRef.current, lastSyncedRef.current) || uploadedFiles.length > 0;
    if (submitted || !hasStarted || (!assignment?.lockdownMode && !hasUnsavedWork)) {
      router.push(backHref);
      return;
    }
    setShowLeaveDialog(true);
  };

  const handleSaveAndLeave = async () => {
    if (await handleSaveDraft()) {
      router.push(backHref);
    }
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    if (!assignment || !user || submittingRef.current) return;
    // Validate work submission
    if (assignment.requireWorkSubmission && uploadedFiles.length === 0 && !timeUpRef.current) {
      toast.error("Please upload your work (PDF or images) before submitting.");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setUploadProgress({}); // Reset progress

    try {
      // Wait for any in-flight autosave so a draft POST can't overwrite the submitted status.
      if (savingRef.current) {
        await savingRef.current.catch(() => false);
      }

      // Upload files to Firebase Storage (Blaze plan compatible)
      let workFilesData: WorkFile[] = [];
      if (uploadedFiles.length > 0) {
        workFilesData = await uploadFilesToStorage(
          uploadedFiles,
          user.uid,
          (fileIndex, progress) => {
            setUploadProgress((prev) => ({ ...prev, [fileIndex]: progress }));
          },
        );
      }

      const currentAnswers = answersRef.current;
      const answersArray = assignment.questions.map((q) => ({
        questionId: q.id,
        questionText: q.text,
        answer: currentAnswers[q.id] || "",
      }));

      // Fetch student name from profile or students collection
      let studentName = profile?.displayName || user.displayName || "";
      if (!studentName) {
        try {
          const studentDoc = await getDoc(doc(db, "students", user.uid));
          if (studentDoc.exists()) {
            studentName = studentDoc.data().name || studentName;
          }
        } catch (error) {
          console.error("Error fetching student name:", error);
        }
      }

      // Check due date enforcement
      const isLate = isSubmissionLate(
        assignment.dueDate as DueDateLike | null | undefined,
        new Date(),
      );

      // Remove forbidden fields for student update
      const submissionData: Record<string, unknown> = {
        assignmentId: assignment.id,
        studentId: user.uid,
        studentName: studentName,
        studentEmail: user.email,
        answers: answersArray,
        submittedAt: new Date(),
        isLate,
        graded: false,
        totalPoints,
        earnedPoints: null,
        workFiles: workFilesData,
        // A leave is counted when the student comes back. If the timer turns the work in while
        // they are still away, that last leave is counted here.
        unfocusCount:
          unfocusCount +
          (awaySince.current !== null && isCountedLeave(Date.now() - awaySince.current) ? 1 : 0),
        status: "submitted",
        teacherId: assignment.teacherId,
        courseId: assignment.courseId,
      };

      // Do not include score, feedback, gradedAnswers if present
      delete submissionData.score;
      delete submissionData.feedback;
      delete submissionData.gradedAnswers;

      const response = await authenticatedFetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...submissionData, submissionId: existingSubmission?.id }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "Submission failed");

      invalidateStudentPortalCache(user.uid);
      setSubmitted(true);
      clearLocalDraft(localDraftKey(assignment.id, user.uid));
      // Only a successfully acknowledged hand-in can produce a receipt.
      try {
        sessionStorage.setItem("scorpio:receipt:" + user.uid, assignment.id);
      } catch {
        /* Storage may be unavailable. */
      }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      // Done: say so and go back to the list. Grading takes a minute; the grade shows on Grades.
      toast.success(timeRanOutAwayRef.current ? "Time ran out, so it was handed in" : "Handed in", {
        description: timeRanOutAwayRef.current
          ? "The timer kept running while you were away. Your saved answers were handed in."
          : assignment.gradingType === "manual"
            ? "Your teacher grades this one. The grade shows under Grades when it's ready."
            : "Multiple choice and numeric answers are checked automatically; written answers go to your teacher. Your grade shows under Grades.",
      });
      router.push("/student/assignments");
    } catch (error) {
      console.error("Error submitting:", error);
      setSubmitError(error instanceof Error ? error.message : String(error));
      submittingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  });

  const runs = useMemo(
    () => (assignment ? questionRuns(assignment.questions, assignment.description || "") : []),
    [assignment],
  );
  // Restoring a draft or opening a feedback link inside a linked run also needs to
  // reveal that part. Subsequent changes of focus must never snap the student back.
  const positionRestored = useRef(false);
  useEffect(() => {
    if (loading || !hasStarted) {
      positionRestored.current = false;
      return;
    }
    if (positionRestored.current || !assignment) return;
    positionRestored.current = true;
    const run = runs.find((indices) => indices.includes(activeIndex));
    if (run && run[0] !== activeIndex) {
      document
        .getElementById(`question-${assignment.questions[activeIndex].id}`)
        ?.scrollIntoView({ block: "start" });
    }
  }, [loading, hasStarted, assignment, activeIndex, runs]);
  if (loading) {
    return (
      <RouteLoading layout="editor" label="Loading assignment…" heading className="p-4 sm:p-6" />
    );
  }

  if (!assignment) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] w-full text-destructive font-bold">
        Assignment not found
      </div>
    );
  }

  if (!hasStarted && !submitted) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
          <Button variant="ghost" size="sm" onClick={handleBackClick}>
            <ClickIcon icon={AnimatedArrowLeft} /> Assignments
          </Button>
          <WorkspaceHeader title={assignment.title} description={assignment.description} />
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">
              {assignment.questions.length}{" "}
              {assignment.questions.length === 1 ? "question" : "questions"} · {totalPoints} points
            </Badge>
            <Badge variant="outline">
              {assignment.timeLimit ? `${assignment.timeLimit} minute limit` : "No time limit"}
            </Badge>
            {assignment.requireWorkSubmission && (
              <Badge variant="outline">Work upload required</Badge>
            )}
          </div>
          {assignment.readFirst && (
            <ReadFirst
              assignmentId={assignment.id}
              curriculumId={assignment.readFirst.curriculumId}
              topics={assignment.readFirst.topics}
              onAllRead={setLessonsRead}
            />
          )}
          <section
            aria-labelledby="before-start"
            className="space-y-2 rounded-xl border border-border bg-card p-4 sm:p-5"
          >
            <h2 id="before-start" className="text-base font-semibold">
              Before you start
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              {assignment.timeLimit && <li>The timer starts immediately and cannot be paused.</li>}
              {assignment.requireWorkSubmission && (
                <li>Upload a PDF or images of your work before submitting.</li>
              )}
              {assignment.requireWorkSubmission && assignment.timeLimit && (
                <li>After time expires, you have five minutes to upload your work.</li>
              )}
              {assignment.lockdownMode && (
                <li>
                  Lockdown starts in fullscreen. Switching tabs, exiting fullscreen, or attempting
                  to copy or paste may be logged. Right-click is disabled.
                </li>
              )}
              {!assignment.lockdownMode &&
                (assignment.timeLimit ? (
                  <li>
                    Save Draft keeps your answers, but the timer keeps running while you’re away.
                  </li>
                ) : (
                  <li>
                    You don’t have to finish in one go. Save Draft keeps your answers so you can
                    come back.
                  </li>
                ))}
              {aiOn && (
                <li>
                  {assignment.allowAIHelp
                    ? "Stuck? Raise hand, at the top, gives you a hint on the question you’re on. It won’t give the answer."
                    : "Your teacher has turned hints off for this one, so Raise won’t open here."}
                </li>
              )}
              <li>
                {assignment.gradingType === "manual"
                  ? "Your teacher grades this one, so your score shows up on Grades once they have."
                  : assignment.questions.some((q) => q.type === "text")
                    ? "Multiple-choice and numeric answers are checked when you submit. Your teacher looks over written answers, so your score shows up on Grades once they have."
                    : "When you submit, it is graded straight away and you see feedback on each question."}
              </li>
              <li>Use a stable connection and keep this page open.</li>
            </ul>
          </section>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={handleStartAssignment}
              disabled={!!assignment.readFirst && !lessonsRead}
            >
              <ClickIcon icon={AnimatedPlay} /> Start Assignment
            </Button>
            {assignment.readFirst && !lessonsRead && (
              <p className="text-sm text-muted-foreground">
                Read the lesson{assignment.readFirst.topics.length === 1 ? "" : "s"} above to start.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const blankCount = assignment.questions.filter((q) => !(answers[q.id] ?? "").trim()).length;

  const runIndex = runs.findIndex((run) => run.includes(activeIndex));
  const visible = worksheet ? assignment.questions.map((_, i) => i) : (runs[runIndex] ?? []);
  const sheet = worksheet || visible.length > 1;
  const due = assignment.dueDate?.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const next = worksheet ? undefined : runs[runIndex + 1]?.[0];
  const previous = worksheet ? undefined : runs[runIndex - 1]?.[0];
  const latest = aiMessages.at(-1);
  function navigate(index: number, overview = false, moveFocus = true) {
    setDetails(false);
    setReview(overview);
    setActiveIndex(index);
    setFocusedQuestionIndex(index);
    requestAnimationFrame(() => {
      const el = document.getElementById(
        overview ? "answer-review" : `question-${assignment?.questions[index]?.id}`,
      );
      if (moveFocus) el?.focus({ preventScroll: true });
      if (!overview && el && el.parentElement?.children.length !== 1)
        el.scrollIntoView({ block: "start" });
      else if (scrollRef.current) scrollRef.current.scrollTop = 0;
    });
  }
  const { questions, allowAIHelp, curriculumId } = assignment;
  // Keep watched assignments free of links that could count as leaving.
  const watched = !submitted && (assignment.lockdownMode || assignment.enableTabDetection);
  function toggleDetails() {
    setDetails(!details);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }
  function questionLabel(index: number) {
    const question = questions[index];
    const graded = gradedAnswerMap.get(question.id);
    const { points, earned, result } = questionGrade(graded, question.points);
    return (
      <h2 className="flex flex-wrap items-baseline gap-x-2 font-semibold tracking-tight tabular-nums">
        Question {index + 1}
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          {result
            ? `${earned} of ${points} points`
            : graded
              ? earned === null
                ? "No individual score"
                : `${earned} points`
              : `${points ?? 10} points`}
        </span>
      </h2>
    );
  }

  // Keep part-specific actions beside their own prompt when several parts are visible.
  function questionTools(index: number) {
    const question = questions[index];
    const canOpenLesson = !watched && topicGuideHref(curriculumId, question.apTopic);
    if (!(aiOn && allowAIHelp && !submitted) && !canOpenLesson) return null;
    return (
      <div className="flex items-center gap-1">
        {aiOn && allowAIHelp && !submitted && (
          <Button
            variant="outline"
            size="sm"
            className="order-last h-10 rounded-full"
            onClick={() => {
              setFocusedQuestionIndex(index);
              setAiHelperOpen(true);
            }}
            aria-label={`Raise hand for Question ${index + 1}`}
          >
            <ClickIcon icon={RaiseAnimatedIcon} size={16} />
            Hint
          </Button>
        )}
        {canOpenLesson && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openLesson(question.apTopic)}
            className="h-10 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground"
            aria-label={`Lesson for Question ${index + 1}`}
            title="Read the lesson on this topic"
          >
            <ClickIcon icon={AnimatedBookOpen} className="size-3.5" />
            <span className="hidden @4xl:inline">Lesson</span>
          </Button>
        )}
      </div>
    );
  }

  const raisePanel = (
    <RaiseHelpPanel
      questions={assignment.questions}
      messages={aiMessages}
      loading={aiLoading}
      input={aiInput}
      onInputChange={setAiInput}
      onSend={handleAiSendMessage}
      focusedQuestionIndex={focusedQuestionIndex}
      onFocusChange={(index) =>
        index === null ? setFocusedQuestionIndex(null) : navigate(index, false, false)
      }
      onReset={handleResetChat}
      onClose={closeAiHelper}
      copiedMessageId={copiedMessageId}
      onCopy={handleCopyMessage}
    />
  );

  return (
    <div className="relative flex min-h-0 flex-1 w-full overflow-hidden bg-background">
      <Dialog open={showUnfocusPopup}>
        <DialogContent
          className="sm:max-w-md"
          showCloseButton={false}
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <AlertCircle className="h-5 w-5 text-yellow-600" aria-hidden="true" />
              You left the assignment
            </DialogTitle>
            {/* Nothing is sent when the page loses focus; the count goes with the submission.
                Say exactly that, and leave what it means to the teacher. */}
            <DialogDescription className="space-y-2 pt-2 text-sm leading-relaxed">
              <span className="block">
                Your teacher asked for this assignment to be done without leaving the page.
              </span>
              <span className="block font-medium text-foreground">
                {unfocusCount === 1
                  ? "You have left once. Your teacher will see that when you turn it in."
                  : `You have left ${unfocusCount} times. Your teacher will see that when you turn it in.`}
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-center">
            <Button
              size="lg"
              onClick={() => setShowUnfocusPopup(false)}
              className="w-full sm:w-auto px-10 cursor-pointer"
            >
              Back to the assignment
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {assignment.lockdownMode ? "Leave this assignment?" : "Save your progress?"}
            </DialogTitle>
            <DialogDescription>
              {assignment.lockdownMode
                ? "This assignment is in lockdown mode, so drafts aren't saved to the server. Your answers stay on this device until you submit."
                : uploadedFiles.length > 0
                  ? "Save your answers as a draft before leaving? Attached work files will need to be re-selected when you return."
                  : "Save a draft before leaving?"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => router.push(backHref)}>
              {assignment.lockdownMode ? "Leave assignment" : "Leave without saving"}
            </Button>
            {assignment.lockdownMode ? (
              <Button onClick={() => setShowLeaveDialog(false)}>Keep working</Button>
            ) : (
              <Button onClick={handleSaveAndLeave} disabled={savingDraft || submitting}>
                <ClickIcon icon={AnimatedSave} className="mr-2 h-4 w-4" />
                Save draft & leave
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ResizablePanelGroup direction="horizontal" className="h-full w-full">
        <ResizablePanel
          id="main-content"
          order={1}
          defaultSize={aiHelperOpen && !isMobile ? 68 : 100}
          minSize={50}
          className={cn(
            "h-full flex flex-col min-w-0",
            !isDraggingRaise &&
              "motion-safe:transition-[flex-grow] motion-safe:duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
        >
          <header className="@container shrink-0 border-b bg-background">
            <div className="flex flex-wrap items-center gap-1 px-2 py-2 @2xl:gap-2 @2xl:px-5 @2xl:py-3">
              <Button variant="ghost" size="icon" onClick={handleBackClick} aria-label="Back">
                <ClickIcon icon={AnimatedArrowLeft} />
              </Button>
              <div className="min-w-16 flex-1">
                <div className="flex min-w-0 flex-col @2xl:flex-row @2xl:items-baseline @2xl:gap-3">
                  <h1
                    className="truncate font-semibold tracking-tight text-sm sm:text-base"
                    title={assignment.title}
                  >
                    {assignment.title}
                  </h1>
                  <p className="truncate text-xs text-muted-foreground @2xl:shrink-0">
                    {submitted
                      ? isGraded
                        ? `Graded${existingSubmission?.score != null ? " · " + existingSubmission.score + "%" : ""}`
                        : "Submitted, waiting for a grade"
                      : due
                        ? `Due ${due}`
                        : "No due date"}
                  </p>
                </div>
              </div>
              {!submitted && autosaveStatus !== "idle" && (
                <div
                  className={cn(
                    "text-xs [&>span]:text-xs",
                    autosaveStatus === "local"
                      ? "order-last w-full text-center @3xl:order-none @3xl:w-auto"
                      : "sr-only @3xl:not-sr-only",
                  )}
                >
                  <AutosaveLabel status={autosaveStatus} lockdown={!!assignment.lockdownMode} />
                </div>
              )}
              {assignment.lockdownMode && !submitted && (
                <Lock className="size-4 text-destructive" aria-label="Lockdown" />
              )}
              {!submitted && !assignment.lockdownMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  aria-label="Save draft"
                  title="Save draft"
                  onClick={handleSaveDraft}
                  disabled={savingDraft || submitting}
                >
                  <CloudUpload className="size-4" />
                  <span className="hidden @2xl:inline">
                    {savingDraft ? "Saving…" : "Save draft"}
                  </span>
                </Button>
              )}
              {timeLeft !== null && !submitted && (
                <div
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${inGracePeriod ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : timeLeft < 60 ? "bg-destructive/10 text-destructive" : "bg-secondary"}`}
                  title={inGracePeriod ? "Grace period: upload your work" : "Time left"}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {inGracePeriod && <span className="font-sans text-xs">Grace</span>}
                  {formatTime(timeLeft)}
                </div>
              )}
              {assignment?.allowCalculator && !submitted && (
                <Button
                  variant={calculatorOpen ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setCalculatorOpen(!calculatorOpen)}
                  aria-label="Calculator"
                  aria-pressed={calculatorOpen}
                >
                  <ClickIcon icon={AnimatedCalculator} className="h-4 w-4" />
                  <span className="hidden @3xl:inline">Calculator</span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                aria-label="Assignment details"
                aria-expanded={details}
                onClick={toggleDetails}
              >
                <Ellipsis />
              </Button>
              {assignment.description && (
                <button
                  type="button"
                  className="order-last -mt-1 block w-full min-w-0 pr-2 pl-10 text-left text-xs text-muted-foreground hover:text-foreground @2xl:pl-11 @2xl:text-sm"
                  onClick={toggleDetails}
                  aria-expanded={details}
                  title="Show assignment details"
                >
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">
                    {assignment.description}
                  </span>
                </button>
              )}
            </div>
            {!review && questions[activeIndex] && (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-t px-2 py-1 @2xl:grid-cols-[1fr_minmax(0,1.2fr)_1fr] @2xl:gap-3 @2xl:px-5 @4xl:px-8">
                <div
                  className={cn(
                    "text-sm @2xl:text-base",
                    questions.length > 1 && "hidden @2xl:block",
                  )}
                >
                  {sheet ? (
                    <span className="font-semibold tracking-tight">
                      {worksheet
                        ? "Worksheet"
                        : `Questions ${visible[0] + 1}–${visible[visible.length - 1] + 1}`}
                    </span>
                  ) : (
                    questionLabel(activeIndex)
                  )}
                </div>
                <div className={cn("min-w-0", questions.length < 2 && "hidden @2xl:block")}>
                  <QuestionNav
                    current={activeIndex}
                    onJump={navigate}
                    items={assignment.questions.map((q, i) => {
                      const graded = gradedAnswerMap.get(q.id);
                      return {
                        id: q.id,
                        number: i + 1,
                        answered: !!(answers[q.id] ?? "").trim(),
                        result: questionGrade(graded, q.points).result,
                      };
                    })}
                  />
                </div>
                <div className="flex items-center justify-end gap-1">
                  {assignment.allowCalculator && !submitted && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={openGraph}
                      className="h-10 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground"
                      aria-label={`Graph for Question ${activeIndex + 1}`}
                      title="Open the graphing calculator"
                    >
                      <ClickIcon icon={AnimatedChartLine} className="size-3.5" />
                      <span className="hidden @4xl:inline">Graph</span>
                    </Button>
                  )}

                  {!sheet && questionTools(activeIndex)}
                </div>
              </div>
            )}
          </header>
          <div
            ref={scrollRef}
            className="relative flex min-h-0 flex-1 flex-col overflow-y-auto @container"
          >
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-8">
              {details && (
                <section className="mt-4 space-y-2 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
                  <h2 className="font-semibold">{assignment.title}</h2>
                  {assignment.description && (
                    <p className="whitespace-pre-line">{assignment.description}</p>
                  )}
                  <p>
                    {assignment.questions.length} questions · {totalPoints} points{" "}
                    {assignment.timeLimit ? ` · ${assignment.timeLimit} minute limit` : ""}
                  </p>
                  {!submitted && (
                    <p>
                      {assignment.lockdownMode
                        ? "Draft answers stay in this browser when storage is available. Submit to hand in your work."
                        : "Drafts are saved in this browser when available and synced every 30 seconds. Re-select any attachments when you return."}
                    </p>
                  )}
                  {assignment.questions.length > 1 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setWorksheet(!worksheet);
                        setDetails(false);
                        navigate(activeIndex);
                      }}
                    >
                      {worksheet ? "Focus on current problem" : "Show whole worksheet"}
                    </Button>
                  )}
                </section>
              )}
              {solutionsNotice(solutions) && (
                <p className="mt-3 text-center text-sm text-muted-foreground">
                  {solutionsNotice(solutions)}
                </p>
              )}
            </div>
            <div
              className={cn(
                "mx-auto w-full space-y-5 px-4 py-5 @2xl:px-8 @2xl:py-8 @4xl:py-10",
                sheet || review ? "max-w-4xl" : "max-w-6xl",
              )}
            >
              {review ? (
                <div id="answer-review" tabIndex={-1} className="outline-none">
                  <AnswerReview
                    questions={assignment.questions}
                    answers={answers}
                    submitted={submitted}
                    onJump={navigate}
                  />
                </div>
              ) : (
                <>
                  <ol className="space-y-5">
                    {visible.map((index) => {
                      const question = assignment.questions[index];
                      const { stem, diagram } = splitProblemFigure(question.text);
                      const illustration = problemFigure(question.text);
                      const figure = diagram ? (
                        <div className="min-w-0 motion-reduce:[&_figure]:animate-none">
                          <Diagram source={diagram} />
                        </div>
                      ) : illustration ? (
                        <ProblemFigure kind={illustration} />
                      ) : null;
                      const gradedAnswer = gradedAnswerMap.get(question.id);
                      const { points, result } = questionGrade(gradedAnswer, question.points);
                      const guideHref = watched
                        ? null
                        : topicGuideHref(assignment.curriculumId, question.apTopic);
                      const mistakeHref = gradedAnswer
                        ? misconceptionGuideHref(
                            assignment.curriculumId,
                            question.apTopic,
                            gradedAnswer.misconceptions,
                            unitGuides.get(guideUnitOf(question.apTopic) ?? -1),
                          )
                        : null;
                      const solution = solutions?.solutions[question.id];
                      const keyAnswer = solution?.answer ?? question.correctAnswer;
                      const verdict = result ? { correct: result === "right" } : null;
                      const setAnswer = (value: string) =>
                        setAnswers((prev) => ({ ...prev, [question.id]: value }));
                      const isChoice =
                        (question.type === "multiple-choice" && !!question.options?.length) ||
                        question.type === "true-false";
                      const isFocusedForRaise =
                        aiOn &&
                        assignment?.allowAIHelp &&
                        !submitted &&
                        aiHelperOpen &&
                        focusedQuestionIndex === index;
                      return (
                        <li
                          key={question.id}
                          id={`question-${question.id}`}
                          tabIndex={-1}
                          className={cn(
                            "scroll-mt-5 outline-none [overflow-wrap:anywhere]",
                            sheet && "rounded-2xl border bg-card p-4 sm:p-6",
                            isFocusedForRaise && sheet && "border-primary/40",
                          )}
                          onFocusCapture={() => {
                            setFocusedQuestionIndex(index);
                            setActiveIndex(index);
                          }}
                        >
                          {!sheet && questions.length > 1 && (
                            <div className="mb-3 text-sm @2xl:hidden">{questionLabel(index)}</div>
                          )}
                          {sheet && (
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
                              {questionLabel(index)}
                              {questionTools(index)}
                            </div>
                          )}
                          <div
                            className={cn(
                              "grid items-start gap-5",
                              !sheet && (gradedAnswer ? solution?.solution : figure)
                                ? "@3xl:grid-cols-2 @3xl:gap-12"
                                : "mx-auto max-w-3xl",
                            )}
                          >
                            {!gradedAnswer && figure}
                            <div className="min-w-0 space-y-4 sm:space-y-6 [&>.prose]:text-[17px] [&>.prose]:leading-relaxed sm:[&>.prose]:text-lg">
                              {gradedAnswer && figure}
                              <QuestionStem>{typesetQuantities(stem)}</QuestionStem>

                              {gradedAnswer && !isChoice ? (
                                <div
                                  className={cn(
                                    "grid gap-5 border-y py-4",
                                    question.type === "numeric" && keyAnswer && "@sm:grid-cols-2",
                                  )}
                                >
                                  <div className="min-w-0">
                                    <p className="mb-1 text-sm text-muted-foreground">
                                      Your answer
                                    </p>
                                    <MarkdownRenderer noProse className="text-lg font-medium">
                                      {answers[question.id] || "Left blank"}
                                    </MarkdownRenderer>
                                  </div>
                                  {keyAnswer && (
                                    <div className="min-w-0">
                                      <p className="mb-1 text-sm text-muted-foreground">
                                        Correct answer
                                      </p>
                                      <MarkdownRenderer noProse className="text-lg font-medium">
                                        {keyAnswer}
                                      </MarkdownRenderer>
                                    </div>
                                  )}
                                </div>
                              ) : isChoice ? (
                                <ChoiceList
                                  name={`q-${question.id}`}
                                  label={`Choices for question ${index + 1}`}
                                  options={
                                    question.type === "true-false"
                                      ? ["True", "False"]
                                      : (question.options ?? [])
                                  }
                                  value={answers[question.id] || ""}
                                  onChange={setAnswer}
                                  disabled={submitted || submitting}
                                  graded={verdict}
                                  keyAnswer={keyAnswer}
                                />
                              ) : (
                                <div className="space-y-2">
                                  <div className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                                    {question.type === "numeric" ? "Your answer" : "Your response"}
                                    {question.type === "numeric" && !submitted && (
                                      <span className="text-xs font-normal text-muted-foreground">
                                        Include units if needed
                                      </span>
                                    )}
                                  </div>
                                  <MathInputField
                                    value={answers[question.id] || ""}
                                    onChange={setAnswer}
                                    placeholder={
                                      question.type === "numeric"
                                        ? "Your answer with its unit, like 12.5 m/s"
                                        : "Type your answer here…"
                                    }
                                    ariaLabel={`Answer to question ${index + 1}`}
                                    disabled={submitted || submitting}
                                    rows={
                                      question.type === "numeric"
                                        ? 1
                                        : question.type === "short-answer"
                                          ? 2
                                          : 4
                                    }
                                    defaultPreviewOpen={false}
                                    docked
                                    numeric={question.type === "numeric"}
                                  />
                                  {!submitted && question.type === "numeric" && (
                                    <NumericUnitHint value={answers[question.id] || ""} />
                                  )}
                                </div>
                              )}

                              {aiOn &&
                                assignment.allowAIHelp &&
                                !submitted &&
                                !aiHelperOpen &&
                                latest?.role === "assistant" &&
                                latest.questionIndex === index &&
                                latest.id !== dismissed && (
                                  <aside className="space-y-2 rounded-2xl bg-primary/10 p-4 text-sm">
                                    <div className="flex items-center justify-between text-primary">
                                      <button
                                        className="flex min-h-11 items-center gap-2"
                                        onClick={() => setAiHelperOpen(true)}
                                      >
                                        <ClickIcon icon={RaiseAnimatedIcon} size={16} />
                                        Hint
                                      </button>
                                      <button
                                        className="grid size-11 place-items-center rounded-full hover:bg-primary/10"
                                        aria-label="Dismiss hint"
                                        onClick={() => setDismissed(latest.id)}
                                      >
                                        <X className="size-4" />
                                      </button>
                                    </div>
                                    <MarkdownRenderer>{latest.content}</MarkdownRenderer>
                                  </aside>
                                )}
                              {gradedAnswer && (
                                <div className="min-w-0 space-y-4">
                                  <FeedbackCards
                                    score={gradedAnswer.score}
                                    points={points}
                                    answer={String(
                                      gradedAnswer.answer ?? answers[question.id] ?? "",
                                    )}
                                    note={gradedAnswer.feedback}
                                    misconceptions={gradedAnswer.misconceptions}
                                    keyAnswer={keyAnswer}
                                    keyShownAbove={
                                      !isChoice ||
                                      (!!verdict &&
                                        (question.type === "true-false"
                                          ? keyAnswer === "True" || keyAnswer === "False"
                                          : !!question.options?.includes(keyAnswer ?? "")))
                                    }
                                    pending={solutionsNotice(solutions)}
                                    mistakeHref={mistakeHref}
                                    lessonHref={topicGuideHref(
                                      assignment.curriculumId,
                                      question.apTopic,
                                    )}
                                    onOpenLesson={(anchor) => openLesson(question.apTopic, anchor)}
                                  />
                                  {guideHref && assignment.curriculumId && question.apTopic && (
                                    <Button variant="outline" asChild>
                                      <Link
                                        href={topicPracticeHref(
                                          assignment.curriculumId,
                                          question.apTopic,
                                        )}
                                      >
                                        Related practice <ChevronRight />
                                      </Link>
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>
                            {gradedAnswer && solution?.solution && (
                              <WorkedSolution
                                solution={solution}
                                expanded={!verdict?.correct}
                                showForceDiagram={question.text === elevatorStem}
                              />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}

              {!submitted && assignment.requireWorkSubmission && (
                <section
                  id="work-upload"
                  tabIndex={-1}
                  className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6"
                >
                  <div className="space-y-1">
                    <h2 className="flex items-center gap-2 text-sm font-medium">
                      <Upload className="h-4 w-4" aria-hidden />
                      Upload your work <span className="text-destructive">*</span>
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {inGracePeriod
                        ? "Time's up! You have 5 minutes to upload your work before automatic submission."
                        : "Upload PDFs or images of your work. Required to submit this assignment."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="file"
                      id="workFiles"
                      accept="application/pdf,image/*"
                      multiple
                      onChange={handleFileChange}
                      className="hidden"
                      disabled={submitted || submitting}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        lastUploadClickTime.current = Date.now();
                        document.getElementById("workFiles")?.click();
                      }}
                      disabled={submitted || submitting}
                    >
                      <ClickIcon icon={AnimatedUpload} className="h-4 w-4 mr-2" />
                      Choose files
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      PDF or images, up to 10 MB each
                    </span>
                  </div>

                  {uploadedFiles.length > 0 && (
                    <ul className="space-y-2">
                      {uploadedFiles.map((file, index) => (
                        <li
                          key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-secondary p-2"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {file.type === "application/pdf" ? (
                              <FileText className="h-4 w-4 shrink-0" />
                            ) : (
                              <ImageIcon className="h-4 w-4 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-sm">{file.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {(file.size / 1024).toFixed(1)} KB
                              </span>
                              {submitting && uploadProgress[index] !== undefined && (
                                <div className="mt-1">
                                  <div className="h-1.5 w-full rounded-full bg-muted">
                                    <div
                                      className="h-1.5 rounded-full bg-primary transition-all duration-300"
                                      style={{ width: `${uploadProgress[index]}%` }}
                                    />
                                  </div>
                                  <span className="mt-1 text-xs text-muted-foreground">
                                    {uploadProgress[index] < 100 ? "Uploading..." : "Complete"}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeFile(index)}
                            disabled={submitted || submitting}
                            aria-label={`Remove ${file.name}`}
                          >
                            <ClickIcon icon={AnimatedX} className="h-4 w-4" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          </div>
          <footer className="shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-1 px-3 py-3 sm:gap-3 sm:px-8">
              {!submitted && assignment.requireWorkSubmission && (
                <button
                  className="flex w-full items-center justify-center gap-2 py-1 text-xs text-primary"
                  onClick={() => document.getElementById("work-upload")?.focus()}
                >
                  <Upload className="size-4" />
                  {uploadedFiles.length
                    ? `${uploadedFiles.length} attached · Manage files`
                    : "Upload required work"}
                </button>
              )}
              {submitError && (
                <div
                  role="alert"
                  className="w-full rounded-md border border-destructive/30 bg-destructive/10 p-2 text-center text-sm text-destructive"
                >
                  Submission failed: {submitError}
                </div>
              )}
              {review ? (
                <Button variant="outline" onClick={() => navigate(activeIndex)}>
                  <ChevronLeft />
                  Back
                </Button>
              ) : (
                <>
                  {previous !== undefined ? (
                    <Button
                      variant="outline"
                      aria-label="Previous"
                      onClick={() => navigate(previous)}
                    >
                      <ChevronLeft />
                      <span className="hidden sm:inline">Previous</span>
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    className="mr-auto px-1 text-xs text-muted-foreground sm:ml-auto sm:mr-0 sm:text-sm max-[375px]:[&_svg]:hidden"
                    onClick={() => navigate(activeIndex, true)}
                  >
                    <ListChecks />
                    {submitted
                      ? "All questions"
                      : `${answeredCount} of ${assignment.questions.length} answered`}
                  </Button>
                </>
              )}
              {review && submitted ? (
                <Button onClick={handleBackClick}>Done</Button>
              ) : !review && next !== undefined ? (
                <Button onClick={() => navigate(next)}>
                  Next <ChevronRight />
                </Button>
              ) : submitted ? (
                <Button onClick={handleBackClick}>Done</Button>
              ) : review || (assignment.questions.length === 1 && !blankCount) ? (
                <StatefulButton
                  onClick={() => void handleSubmit()}
                  disabled={
                    submitting ||
                    savingDraft ||
                    (assignment.requireWorkSubmission && uploadedFiles.length === 0 && !timeUp)
                  }
                  state={busyState(submitting)}
                  loadingText={
                    Object.keys(uploadProgress).length > 0
                      ? `Uploading… (${Math.round(Object.values(uploadProgress).reduce((a, b) => a + b, 0) / Object.keys(uploadProgress).length)}%)`
                      : "Submitting…"
                  }
                  icon={<ClickIcon icon={AnimatedSend} className="size-4" />}
                >
                  {blankCount
                    ? `Submit with ${blankCount} blank${blankCount === 1 ? "" : "s"}`
                    : "Submit"}
                </StatefulButton>
              ) : (
                <Button
                  aria-label="Review answers"
                  className="px-3 sm:px-4"
                  onClick={() => navigate(activeIndex, true)}
                >
                  Review<span className="hidden sm:inline"> answers</span> <ChevronRight />
                </Button>
              )}
            </div>
          </footer>
        </ResizablePanel>

        {!isMobile && canUseHints && (
          <>
            <ResizableHandle
              withHandle={aiHelperOpen}
              onDragging={setIsDraggingRaise}
              className={cn(
                "transition-[width,opacity,background-color] duration-300 hover:bg-primary/30",
                !aiHelperOpen && "pointer-events-none w-0 opacity-0",
              )}
            />
            <ResizablePanel
              ref={raisePanelRef}
              id="ai-tutor-panel"
              order={2}
              collapsible
              collapsedSize={0}
              defaultSize={aiHelperOpen ? 32 : 0}
              minSize={22}
              maxSize={45}
              onCollapse={() => setAiHelperOpen(false)}
              onExpand={() => setAiHelperOpen(true)}
              className={cn(
                "flex h-full flex-col overflow-hidden",
                !isDraggingRaise &&
                  "motion-safe:transition-[flex-grow] motion-safe:duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
              )}
            >
              <div
                aria-hidden={!aiHelperOpen}
                inert={!aiHelperOpen || undefined}
                className={cn(
                  "flex h-full min-h-0 flex-1 flex-col transition-opacity duration-200",
                  aiHelperOpen ? "opacity-100" : "pointer-events-none opacity-0",
                )}
              >
                {raisePanel}
              </div>
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobile && canUseHints && aiHelperOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAiHelperOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-black/40 z-[100]"
            />
            <motion.div
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Raise"
              tabIndex={-1}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={
                reduced ? { duration: 0 } : { type: "spring", damping: 25, stiffness: 200 }
              }
              className="fixed inset-y-0 right-0 z-[101] flex w-[88%] max-w-[420px] flex-col bg-background shadow-2xl border-l border-border outline-none"
            >
              {raisePanel}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {lessonApCourse && (
        <LessonDialog
          course={lessonApCourse}
          guide={lessons.guide}
          topics={lessonTopics}
          target={lesson}
          onTarget={setLesson}
          failed={lessons.failed}
        />
      )}

      {/* Scientific Calculator Floating Widget */}
      {assignment?.allowCalculator && (
        <ScientificCalculator
          isOpen={calculatorOpen}
          onClose={() => setCalculatorOpen(false)}
          mode={calculatorMode}
          onModeChange={setCalculatorMode}
          restoreSignal={calculatorRestore}
        />
      )}
    </div>
  );
}

export default function AssignmentDetailPage() {
  return (
    <Suspense
      fallback={
        <RouteLoading layout="editor" label="Loading assignment…" heading className="p-4 sm:p-6" />
      }
    >
      <AssignmentDetailContent />
    </Suspense>
  );
}
