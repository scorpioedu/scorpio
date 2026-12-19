import { adminDb } from "@/lib/firebase-admin";
import type { NotificationKind } from "@/lib/notifications";

export interface ServerNotificationPayload {
  kind: NotificationKind;
  title: string;
  detail?: string;
  body?: string;
  quote?: string;
  href?: string;
  meta?: Record<string, unknown>;
}

const BATCH_SIZE = 400;

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

function validId(id: string): boolean {
  return Boolean(id) && !id.includes("/");
}

/** Collapse whitespace into a single line and truncate with an ellipsis. */
export function truncatePreview(value: string, maxLength = 120): string {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Write a deterministic in-app notification to `users/{uid}/notifications/{id}` using the
 * Next.js-side Firebase Admin SDK (no dependency on `functions/node_modules`).
 */
export async function writeUserNotification(
  uid: string,
  id: string,
  payload: ServerNotificationPayload,
): Promise<boolean> {
  if (!validId(uid) || !validId(id)) return false;
  await adminDb
    .collection("users")
    .doc(uid)
    .collection("notifications")
    .doc(id)
    .set(
      stripUndefined({
        ...payload,
        createdAt: new Date(),
        readAt: null,
      }),
    );
  return true;
}

/** Write many notifications across users, chunked into Firestore batches of 400. */
export async function writeUserNotificationsBatch(
  items: Array<{ uid: string; id: string; payload: ServerNotificationPayload }>,
): Promise<number> {
  const valid = items.filter((item) => validId(item.uid) && validId(item.id));
  if (valid.length === 0) return 0;
  const now = new Date();
  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = adminDb.batch();
    for (const item of valid.slice(i, i + BATCH_SIZE)) {
      const ref = adminDb
        .collection("users")
        .doc(item.uid)
        .collection("notifications")
        .doc(item.id);
      batch.set(
        ref,
        stripUndefined({
          ...item.payload,
          createdAt: now,
          readAt: null,
        }),
      );
    }
    await batch.commit();
  }
  return valid.length;
}
