"use client";

import { useCallback, useEffect, useState } from "react";
import { deleteField, doc, getDoc, writeBatch } from "firebase/firestore";
import { db, type WorkFile } from "@/lib/firebase";
import { getAssignmentPoints } from "@/lib/assignment-points";
import { authenticatedFetch, getTeacherAssignment } from "@/lib/authenticated-fetch";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/lib/error-utils";
import { useUnsavedGuard } from "@/hooks/use-unsaved-guard";
import { invalidateTeacherResults } from "@/lib/teacher-portal-cache";

interface Question {
  id: string;
  text: string;
  type: "numeric" | "text" | "multiple-choice" | "true-false" | "short-answer";
  options?: string[];
  correctAnswer?: string;
  points: number;
}

interface Answer {
  questionId: string;
  questionText: string;
  answer: string;
  score?: number;
  feedback?: string;
  reasoning?: string;
}

/** An AI result waiting for this teacher (submission_drafts/{id}); the student cannot see it. */
interface AiDraft {
  score: number;
  feedback?: string;
  reasoning?: string;
  misconceptions?: string[];
  misconceptionNotes?: string[];
  reviewFlag?: string;
}

interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName?: string;
  submittedAt: Date;
  answers: Answer[];
  score: number | null;
  graded: boolean;
  workFiles?: WorkFile[];
  unfocusCount?: number;
  /** Questions whose score the teacher set by hand (kept when an answer key changes). */
  teacherGraded?: string[];
}

interface Assignment {
  id: string;
  title: string;
  questions: Question[];
}

/** Shared by the full submission route and the Gradebook side panel. */
export function useSubmissionGrades(id: string) {
  const { user } = useAuth();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const uid = user?.uid;
  const [loadResult, setLoadResult] = useState<{
    id: string;
    uid: string;
    attempt: number;
    error?: string;
  }>();
  const currentResult =
    loadResult?.id === id && loadResult.uid === uid && loadResult.attempt === loadAttempt
      ? loadResult
      : undefined;
  const loading = !currentResult;
  const [saving, setSaving] = useState(false);
  const [gradingQuestion, setGradingQuestion] = useState<string | null>(null);
  const [grades, setGrades] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [aiReasoning, setAiReasoning] = useState<Record<string, string>>({});
  // What is saved, to tell unsaved edits apart (save bar, leave warning, re-grade confirm).
  const [baseline, setBaseline] = useState<{
    grades: Record<string, number>;
    feedback: Record<string, string>;
  }>({
    grades: {},
    feedback: {},
  });
  const [confirmRegrade, setConfirmRegrade] = useState(false);
  // A held draft is already persisted privately. Only edits made after opening it are
  // unsaved. Reset must restore the suggestion, never an empty score that saves as zero.
  const [drafts, setDrafts] = useState<Record<string, AiDraft>>({});
  const draftCount = Object.keys(drafts).length;

  const loadAnswers = useCallback((answers: Answer[], held: Record<string, AiDraft>) => {
    const grades: Record<string, number> = {};
    const feedback: Record<string, string> = {};
    const reasoning: Record<string, string> = {};
    for (const answer of answers) {
      const id = answer.questionId;
      const draft = held[id];
      const score = draft?.score ?? answer.score;
      if (typeof score === "number") grades[id] = score;
      feedback[id] = draft?.feedback ?? answer.feedback ?? "";
      reasoning[id] = draft?.reasoning ?? answer.reasoning ?? "";
    }
    setGrades(grades);
    setFeedback(feedback);
    setAiReasoning(reasoning);
    setDrafts(held);
    setBaseline({ grades, feedback });
  }, []);

  useEffect(() => {
    if (!id || !uid) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function fetchSubmission() {
      const docSnap = await getDoc(doc(db, "submissions", id));
      if (!docSnap.exists()) throw new Error("This submission could not be found.");
      const data = docSnap.data();
      const sub = {
        ...data,
        id: docSnap.id,
        submittedAt: data.submittedAt?.toDate?.() || new Date(data.submittedAt),
      } as Submission;

      // The question metadata and held AI drafts are independent reads.
      const [assignmentDoc, draftSnap] = await Promise.all([
        getTeacherAssignment(data.assignmentId),
        // A failed read is different from a missing draft. Offer Retry instead of
        // letting a save overwrite responses the teacher has not been able to review.
        getDoc(doc(db, "submission_drafts", id)),
      ]);
      if (!assignmentDoc.exists())
        throw new Error("This submission's assignment could not be found.");
      const held = draftSnap?.exists() ? draftSnap.data().answers : null;
      return {
        sub,
        detail: { id: assignmentDoc.id, ...assignmentDoc.data() } as Assignment,
        held: held && typeof held === "object" ? (held as Record<string, AiDraft>) : {},
      };
    }

    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("The submission is taking too long to load. Please try again.")),
        8000,
      );
    });

    void Promise.race([fetchSubmission(), timeout])
      .then(({ sub, detail, held }) => {
        if (!active) return;
        setSubmission(sub);
        setAssignment(detail);
        loadAnswers(sub.answers, held);
        setLoadResult({ id, uid, attempt: loadAttempt });
      })
      .catch((error: unknown) => {
        console.error("Error fetching submission:", error);
        if (active)
          setLoadResult({
            id,
            uid,
            attempt: loadAttempt,
            error: errorMessage(error) || "Could not load the submission. Please try again.",
          });
      })
      .finally(() => clearTimeout(timer));

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, uid, loadAttempt, loadAnswers]);

  const handleAiGrade = async (questionId: string) => {
    if (!submission || !assignment || saving || gradingQuestion) return;
    setGradingQuestion(questionId);

    try {
      const response = await authenticatedFetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: submission.id }),
      });

      if (response.ok) {
        if (user) invalidateTeacherResults(user.uid);
        const result = (await response.json().catch(() => ({}))) as {
          drafts?: Record<string, AiDraft>;
          pendingReview?: boolean;
        };
        // Refresh the submission data
        const docSnap = await getDoc(doc(db, "submissions", submission.id));
        if (docSnap.exists()) {
          const updatedSub = docSnap.data() as Submission;
          loadAnswers(updatedSub.answers, result.drafts ?? {});
          // The stored date is a Firestore timestamp; keep the Date this page already made from it.
          setSubmission({
            ...submission,
            ...updatedSub,
            submittedAt: submission.submittedAt,
            answers: updatedSub.answers,
          });
          const drafted = Object.keys(result.drafts ?? {}).length;
          if (drafted > 0) {
            toast.success(
              `Raise drafted ${drafted} answer${drafted === 1 ? "" : "s"}. Check ${drafted === 1 ? "it" : "them"}, then save to release.`,
            );
          } else if (result.pendingReview) {
            toast.warning("Raise needs your review. Check the answers before saving.");
          } else {
            toast.success("Grading complete");
          }
        } else {
          throw new Error("This submission could not be found.");
        }
      } else {
        let errMsg = "AI grading failed.";
        try {
          const errData = await response.json();
          errMsg = errData.error || errMsg;
        } catch {
          errMsg = `AI grading API error (${response.status})`;
        }
        throw new Error(errMsg);
      }
    } catch (error: unknown) {
      console.error("AI Grading failed:", error);
      toast.error(errorMessage(error) || "AI grading failed. Please check your account budget.");
    } finally {
      setGradingQuestion(null);
    }
  };

  const totalPossiblePoints = getAssignmentPoints(assignment?.questions);
  const totalEarnedPoints =
    assignment?.questions?.reduce((earned, question) => earned + (grades[question.id] || 0), 0) ??
    0;
  const percentageScore =
    totalPossiblePoints > 0 ? Math.round((totalEarnedPoints / totalPossiblePoints) * 100) : 0;

  const sameRecord = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Object.keys({ ...a, ...b }).every((k) => (a[k] ?? "") === (b[k] ?? ""));
  const dirty = !sameRecord(grades, baseline.grades) || !sameRecord(feedback, baseline.feedback);
  const { guardDialog, runGuarded } = useUnsavedGuard(!loading && !currentResult?.error && dirty);
  // Questions whose score was set by hand: kept when the teacher later changes the answer key.
  const handGraded = [
    ...new Set([
      ...(submission?.teacherGraded ?? []),
      ...(submission?.answers ?? [])
        .filter(
          (ans) => grades[ans.questionId] !== undefined && grades[ans.questionId] !== ans.score,
        )
        .map((ans) => ans.questionId),
    ]),
  ];

  const handleSave = async (onSaved: () => void) => {
    if (!submission || submission.id !== id || !id || !assignment || saving || gradingQuestion)
      return;
    setSaving(true);

    try {
      // Update answers with new grades/feedback
      const questionPoints = new Map(
        (assignment.questions ?? []).map((q) => [
          q.id,
          typeof q.points === "number" ? q.points : 10,
        ]),
      );
      const updatedAnswers = submission.answers.map((ans) => {
        // A held answer carries a "waiting for your teacher" flag; saving is the teacher's decision.
        const answer: Answer & { reviewFlag?: string; maxPoints?: number; method?: string } = {
          ...ans,
        };
        delete answer.reviewFlag;
        const draft = drafts[ans.questionId];
        return {
          ...answer,
          maxPoints:
            typeof answer.maxPoints === "number"
              ? answer.maxPoints
              : (questionPoints.get(ans.questionId) ?? 10),
          method: answer.method ?? "manual",
          score: grades[ans.questionId] || 0,
          feedback: feedback[ans.questionId] || "",
          reasoning: aiReasoning[ans.questionId] || "",
          // The misconception tags the AI chose travel with the draft the teacher is releasing.
          ...(draft?.misconceptions ? { misconceptions: draft.misconceptions } : {}),
          ...(draft?.misconceptionNotes?.length
            ? { misconceptionNotes: draft.misconceptionNotes }
            : {}),
        };
      });

      // Release and remove the private draft together so reopening never shows a
      // stale suggestion over a grade that was already saved.
      const batch = writeBatch(db);
      batch.update(doc(db, "submissions", id), {
        answers: updatedAnswers,
        score: percentageScore,
        earnedPoints: totalEarnedPoints,
        totalPoints: totalPossiblePoints,
        totalEarnedPoints,
        totalPossiblePoints,
        graded: true,
        status: "graded",
        gradingError: deleteField(),
        gradedAt: new Date(),
        teacherGraded: handGraded,
        // The teacher has looked at the whole submission, so nothing is waiting for review.
        reviewQuestions: [],
      });
      if (draftCount > 0) batch.delete(doc(db, "submission_drafts", id));
      await batch.commit();
      if (user) invalidateTeacherResults(user.uid);
      setDrafts({});
      setBaseline({ grades, feedback });
      setSubmission({
        ...submission,
        answers: updatedAnswers,
        graded: true,
        teacherGraded: handGraded,
      });
      toast.success("Grades saved");
      onSaved();
    } catch (error) {
      console.error("Error saving grades:", error);
      toast.error("Could not save the grades. Your changes are still here; try again.");
    } finally {
      setSaving(false);
    }
  };

  return {
    assignment,
    submission,
    currentResult,
    loading,
    setLoadAttempt,
    saving,
    gradingQuestion,
    grades,
    setGrades,
    feedback,
    setFeedback,
    aiReasoning,
    baseline,
    dirty,
    guardDialog,
    runGuarded,
    drafts,
    draftCount,
    handGraded,
    confirmRegrade,
    setConfirmRegrade,
    handleAiGrade,
    handleSave,
    totalEarnedPoints,
    totalPossiblePoints,
    percentageScore,
  };
}
