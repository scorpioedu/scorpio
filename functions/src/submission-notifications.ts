/**
 * In-app teacher notification triggers that do not send emails:
 * - `onSubmissionNotification`: keeps `pending_review_{assignmentId}` in sync with the exact count
 *   of submissions waiting for teacher review (resolving it to read when the count drops to 0).
 * - `onAssignmentShared`: notifies other teachers in the same network when an assignment's
 *   visibility transitions to `"network"`.
 */

import type * as firestore from "firebase-admin/firestore";
import { getFirestore } from "./lib/admin";
import * as logger from "firebase-functions/logger";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import {
  resolveGroupedNotification,
  upsertGroupedNotification,
  writeNotificationBatch,
} from "./lib/notifications";
import { text } from "./lib/utils";

type Doc = Record<string, unknown> | undefined;

const REVIEW_RELEVANT = new Set(["pending_review", "submitted"]);

function isValidId(value: string | null): value is string {
  return Boolean(value) && !value!.includes("/");
}

/**
 * Pure check for whether a submission write could affect the pending-review count of its
 * assignment. When `isManual` is false, only `pending_review` transitions matter.
 */
export function mayAffectPendingReview(before: Doc, after: Doc, isManual: boolean): boolean {
  const bStatus = text(before?.status);
  const aStatus = text(after?.status);
  const bGraded = before?.graded === true;
  const aGraded = after?.graded === true;
  if (bStatus === aStatus && bGraded === aGraded) return false;
  if (bStatus === "pending_review" || aStatus === "pending_review") return true;
  if (isManual) {
    const wasManualPending = bStatus === "submitted" && !bGraded;
    const isManualPending = aStatus === "submitted" && !aGraded;
    return wasManualPending !== isManualPending;
  }
  return false;
}

/** Count submissions currently waiting for teacher review on an assignment. */
export function countPendingSubmissions(
  docs: Array<Record<string, unknown>>,
  isManual: boolean,
): number {
  let count = 0;
  for (const s of docs) {
    if (s.status === "pending_review") {
      count += 1;
    } else if (isManual && s.status === "submitted" && s.graded !== true) {
      count += 1;
    }
  }
  return count;
}

/** Synchronize `users/{teacherId}/notifications/pending_review_{assignmentId}` with Firestore. */
export async function syncPendingReviewNotification(
  db: firestore.Firestore,
  before: Doc,
  after: Doc,
): Promise<void> {
  const bStatus = text(before?.status);
  const aStatus = text(after?.status);
  if (bStatus === aStatus && before?.graded === after?.graded) return;
  if ((!bStatus || !REVIEW_RELEVANT.has(bStatus)) && (!aStatus || !REVIEW_RELEVANT.has(aStatus))) {
    return;
  }

  const assignmentId = text(after?.assignmentId ?? before?.assignmentId);
  if (!isValidId(assignmentId)) return;

  const assignment = (await db.collection("assignments").doc(assignmentId).get()).data();
  const teacherId = text(assignment?.teacherId ?? after?.teacherId ?? before?.teacherId);
  if (!isValidId(teacherId)) return;

  const notifId = `pending_review_${assignmentId}`;
  if (!assignment) {
    if (bStatus === "pending_review") {
      await resolveGroupedNotification(db, teacherId, notifId);
    }
    return;
  }

  const isManual = assignment.gradingType === "manual";
  if (!mayAffectPendingReview(before, after, isManual)) return;

  // Single-field equality query (no composite index needed).
  const snap = await db
    .collection("submissions")
    .where("assignmentId", "==", assignmentId)
    .select("status", "graded")
    .get();
  const pendingCount = countPendingSubmissions(
    snap.docs.map((d) => d.data()),
    isManual,
  );

  if (pendingCount === 0) {
    await resolveGroupedNotification(db, teacherId, notifId);
    return;
  }

  const courseId = text(assignment.courseId);
  const course = isValidId(courseId)
    ? (await db.collection("courses").doc(courseId).get()).data()
    : undefined;
  const assignmentTitle = text(assignment.title) ?? "Untitled assignment";
  const className = text(course?.name);
  const detail = [assignmentTitle, className].filter(Boolean).join(" · ");
  const href = `/teacher/assignment-view?${new URLSearchParams({ id: assignmentId, tab: "results" })}`;

  await upsertGroupedNotification(db, teacherId, notifId, () => ({
    kind: "submission_ready",
    title: `${pendingCount} waiting for review`,
    detail,
    href,
    meta: { assignmentId, count: pendingCount },
  }));
}

export const onSubmissionNotification = onDocumentWritten(
  { document: "submissions/{submissionId}" },
  async (event) => {
    try {
      await syncPendingReviewNotification(
        getFirestore(),
        event.data?.before.data(),
        event.data?.after.data(),
      );
    } catch (error) {
      logger.error("Failed to sync pending review notification", {
        submissionId: event.params.submissionId,
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  },
);

/** Notify other teachers in the same network when an assignment is shared to `"network"`. */
export async function notifyAssignmentShared(
  db: firestore.Firestore,
  assignmentId: string,
  before: Doc,
  after: Doc,
): Promise<number> {
  if (after?.visibility !== "network" || before?.visibility === "network") return 0;
  const orgId = text(after.organizationId);
  const teacherId = text(after.teacherId);
  if (!isValidId(orgId) || !isValidId(teacherId)) return 0;

  const [teachersSnap, authorSnap] = await Promise.all([
    db
      .collection("users")
      .where("organizationId", "==", orgId)
      .where("role", "==", "teacher")
      .get(),
    db.collection("users").doc(teacherId).get(),
  ]);

  const recipientIds = teachersSnap.docs.map((d) => d.id).filter((uid) => uid !== teacherId);
  if (recipientIds.length === 0) return 0;

  const author = authorSnap.data();
  const authorName = text(author?.displayName ?? author?.name) ?? "A colleague";
  const assignmentTitle = text(after.title) ?? "Untitled assignment";

  return writeNotificationBatch(
    db,
    recipientIds.map((uid) => ({
      uid,
      id: `network_shared_${assignmentId}`,
      payload: {
        kind: "department",
        title: `${authorName} shared ${assignmentTitle}`,
        detail: "Added to your network's Waypoints",
        href: "/teacher/waypoints",
      },
    })),
  );
}

export const onAssignmentShared = onDocumentWritten(
  { document: "assignments/{assignmentId}" },
  async (event) => {
    try {
      await notifyAssignmentShared(
        getFirestore(),
        event.params.assignmentId,
        event.data?.before.data(),
        event.data?.after.data(),
      );
    } catch (error) {
      logger.error("Failed to send network share notifications", {
        assignmentId: event.params.assignmentId,
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  },
);
