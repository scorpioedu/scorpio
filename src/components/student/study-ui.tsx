"use client";

// The student app's Study progress hook. The display pieces the Study pages share live in the
// Firebase-free `./study-display` and are re-exported here, so pages can import both from one place.
import { useCallback } from "react";
import { useAuth } from "@/contexts/auth-context";
import type { ProgressReply } from "@/lib/study/client";
import { usePortalResource } from "@/hooks/use-portal-resource";
import { setCached } from "@/lib/portal-cache";
import { auth } from "@/lib/firebase";
import {
  invalidateStudentStudyProgress,
  loadStudentStudyProgress,
  studentStudyProgressKey,
} from "@/lib/study/student-progress";

export {
  Eyebrow,
  InReviewMark,
  LEVEL_LABEL,
  LevelMeter,
  ReadMark,
  ReviewTopicLabel,
  TopicStrip,
  plural,
  reviewDay,
  topicIndex,
  topicPracticeHref,
  topicStudyHref,
  unitPracticeHref,
} from "./study-display";

export type StudyProgressState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; progress: ProgressReply };

/** The signed-in student's Study progress, loaded once the account is ready, with a reload. */
export function useStudyProgress(): StudyProgressState & {
  reload: () => Promise<void>;
  setProgress: (p: ProgressReply) => void;
} {
  const { user, role } = useAuth();
  const uid = role === "student" ? user?.uid : undefined;
  const key = uid ? studentStudyProgressKey(uid) : null;
  const load = useCallback(async () => (uid ? loadStudentStudyProgress(uid) : undefined), [uid]);
  const resource = usePortalResource(key, load);

  const reload = useCallback(async () => {
    if (!uid) return;
    invalidateStudentStudyProgress(uid);
    await loadStudentStudyProgress(uid).catch(() => undefined);
  }, [uid]);
  const setProgress = useCallback(
    (progress: ProgressReply) => {
      if (!uid || !key || auth.currentUser?.uid !== uid) return;
      invalidateStudentStudyProgress(uid);
      setCached(key, progress);
    },
    [uid, key],
  );

  const state: StudyProgressState = resource.data
    ? { status: "ready", progress: resource.data }
    : resource.failed
      ? { status: "error", message: "Could not load your progress." }
      : { status: "loading" };
  return { ...state, reload, setProgress };
}
