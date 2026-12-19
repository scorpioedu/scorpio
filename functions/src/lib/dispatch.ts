/**
 * Transactional claim helpers for at-least-once Firestore triggers and scheduled runs.
 * Claims can be released on transient failures so retries are not permanently burned.
 */

import type * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";

export interface ClaimOptions {
  /** Specific value to claim (e.g. a date key or month). Omit to stamp `new Date()`. */
  value?: unknown;
  /** Value to write back when releasing a claim (defaults to `null`). */
  previousValue?: unknown;
  /** Require the document to exist before claiming. Defaults to `false`. */
  requireExists?: boolean;
}

function readField(snap: admin.firestore.DocumentSnapshot, field: string): unknown {
  if (typeof snap.get === "function") return snap.get(field);
  const data = snap.data();
  if (!data) return undefined;
  if (!field.includes(".")) return data[field];
  return field.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[part];
    return undefined;
  }, data);
}

/**
 * Whoever writes `field` first wins; duplicate trigger deliveries and overlapping runs skip.
 * When `value` is omitted, succeeds iff `field` is currently falsy and stamps `new Date()`.
 * When `value` is provided, succeeds iff `field !== value` and writes `value`.
 */
export async function claim(
  db: admin.firestore.Firestore,
  ref: admin.firestore.DocumentReference,
  field: string,
  options: ClaimOptions = {},
): Promise<boolean> {
  const { value, requireExists = false } = options;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (requireExists && !snap.exists) return false;
    const current = readField(snap, field);
    if (value === undefined ? Boolean(current) : current === value) return false;
    tx.update(ref, { [field]: value === undefined ? new Date() : value });
    return true;
  });
}

/** Best-effort release of a claim after a transient send failure. */
export async function releaseClaim(
  ref: admin.firestore.DocumentReference,
  field: string,
  previousValue: unknown = null,
): Promise<void> {
  try {
    if (typeof ref.update === "function") {
      await ref.update({ [field]: previousValue });
    }
  } catch (error) {
    logger.warn("Failed to release dispatch claim", {
      path: ref.path,
      field,
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}

export interface WithClaimOptions<T> extends ClaimOptions {
  /** Return `true` to release the claim when the operation succeeded with nothing sent/skipped. */
  shouldRelease?: (result: T) => boolean;
}

/**
 * Claims `field` on `ref`, runs `fn`, and releases the claim if `fn` throws or `shouldRelease`
 * returns `true` (so transient outages or skipped sends do not permanently block retries).
 */
export async function withClaim<T>(
  db: admin.firestore.Firestore,
  ref: admin.firestore.DocumentReference,
  field: string,
  fn: () => Promise<T>,
  options: WithClaimOptions<T> = {},
): Promise<{ claimed: false } | { claimed: true; result: T }> {
  const won = await claim(db, ref, field, options);
  if (!won) return { claimed: false };
  try {
    const result = await fn();
    if (options.shouldRelease?.(result)) {
      await releaseClaim(ref, field, options.previousValue ?? null);
    }
    return { claimed: true, result };
  } catch (error) {
    await releaseClaim(ref, field, options.previousValue ?? null);
    throw error;
  }
}
