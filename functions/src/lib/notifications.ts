/**
 * Server-side Firestore helpers for `users/{uid}/notifications/{id}` inside Cloud Functions.
 */

import type * as firestore from "firebase-admin/firestore";
import { FieldValue } from "./admin";

export type NotificationKind =
  | "assignment_created"
  | "assignment_due"
  | "submission_ready"
  | "submission_graded"
  | "class_joined"
  | "support_reply"
  | "department"
  | "billing"
  | "weekly_digest";

export interface NotificationPayload {
  kind: NotificationKind;
  title: string;
  detail?: string;
  body?: string;
  quote?: string;
  href?: string;
  meta?: Record<string, unknown>;
}

const BATCH_SIZE = 400;

function validId(value: string): boolean {
  return Boolean(value) && !value.includes("/");
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

function serverTimestamp(): unknown {
  return FieldValue.serverTimestamp();
}

function isAlreadyExists(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  return (
    e.code === 6 ||
    e.code === "already-exists" ||
    (typeof e.message === "string" && e.message.includes("ALREADY_EXISTS"))
  );
}

function notifRef(
  db: firestore.Firestore,
  uid: string,
  id: string,
): firestore.DocumentReference {
  return db.collection("users").doc(uid).collection("notifications").doc(id);
}

/**
 * Write a notification with a deterministic document ID.
 * Defaults to idempotent `create` (swallows `ALREADY_EXISTS` so duplicate deliveries do not reset
 * `readAt` on a notification the user already read). Pass `overwrite: true` to force `set`.
 */
export async function writeNotification(
  db: firestore.Firestore,
  uid: string,
  id: string,
  payload: NotificationPayload,
  options: { overwrite?: boolean } = {},
): Promise<boolean> {
  if (!validId(uid) || !validId(id)) return false;
  const ref = notifRef(db, uid, id);
  const data = stripUndefined({
    ...payload,
    createdAt: serverTimestamp(),
    readAt: null,
  });
  if (options.overwrite) {
    await ref.set(data);
    return true;
  }
  try {
    await ref.create(data);
    return true;
  } catch (error) {
    if (isAlreadyExists(error)) return false;
    throw error;
  }
}

/**
 * Transactionally upsert a grouped/batched notification row (e.g. `pending_review_{assignmentId}`
 * or `class_joined_{courseId}_{YYYY-MM-DD}`). Resets `readAt: null` and bumps `createdAt` so the
 * row resurfaces at the top of `orderBy("createdAt", "desc")`.
 */
export async function upsertGroupedNotification(
  db: firestore.Firestore,
  uid: string,
  id: string,
  updater: (existing: Record<string, unknown> | undefined) => NotificationPayload | null,
): Promise<boolean> {
  if (!validId(uid) || !validId(id)) return false;
  const ref = notifRef(db, uid, id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data() : undefined;
    const next = updater(existing);
    if (!next) return false;
    tx.set(
      ref,
      stripUndefined({
        ...next,
        createdAt: serverTimestamp(),
        readAt: null,
      }),
      { merge: true },
    );
    return true;
  });
}

/**
 * Marks an existing unread grouped notification as read (e.g. when `pending_review` count drops
 * to 0). No-op if the document does not exist or is already read.
 */
export async function resolveGroupedNotification(
  db: firestore.Firestore,
  uid: string,
  id: string,
): Promise<boolean> {
  if (!validId(uid) || !validId(id)) return false;
  const ref = notifRef(db, uid, id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.readAt != null) return false;
  await ref.update({ readAt: serverTimestamp() });
  return true;
}

/** Write many notifications across users, chunked into Firestore batches of 400. */
export async function writeNotificationBatch(
  db: firestore.Firestore,
  items: Array<{ uid: string; id: string; payload: NotificationPayload }>,
): Promise<number> {
  const valid = items.filter((item) => validId(item.uid) && validId(item.id));
  if (valid.length === 0) return 0;
  const ts = serverTimestamp();
  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const item of valid.slice(i, i + BATCH_SIZE)) {
      batch.set(
        notifRef(db, item.uid, item.id),
        stripUndefined({
          ...item.payload,
          createdAt: ts,
          readAt: null,
        }),
      );
    }
    await batch.commit();
  }
  return valid.length;
}
