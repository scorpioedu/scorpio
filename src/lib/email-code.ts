import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { adminDb } from "@/lib/firebase-admin";
import { ClientError } from "@/lib/client-error";
import type { SignupDetails } from "@/lib/signup-profile";

/**
 * Six-digit sign-up codes, one live code per account in `emailCodes/{uid}`. The collection is
 * server-only (firestore.rules denies anything it does not name) and never holds a readable code.
 */
export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

const codeRef = (uid: string) => adminDb.collection("emailCodes").doc(uid);

// Personal mail providers. Addresses here always get a code, which catches typos in a student's own address.
const PERSONAL_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "mail.com",
  "zoho.com",
  "yandex.com",
]);

/**
 * A student joining a class with its class code, from a school or other non-personal address, signs
 * up without a code. Many school systems only take mail from approved senders, so the code would
 * never arrive (FCPS answers "554 5.7.1 … is a closed system"). The class code already shows they
 * were given access by a teacher. Call only after checkSignupCode has accepted the class code.
 */
export function joinsClassWithoutCode(
  email: string,
  { role, code }: Pick<SignupDetails, "role" | "code">,
) {
  const domain = email.split("@").pop()?.toLowerCase() ?? "";
  return role === "student" && !!code?.trim() && !!domain && !PERSONAL_MAIL.has(domain);
}

// Keyed with a server secret, so a leaked document cannot be brute-forced offline. The fallback is
// only reachable against the emulators: firebase-admin does not start in production without the key.
function hashCode(uid: string, email: string, code: string) {
  return createHmac("sha256", process.env.FIREBASE_PRIVATE_KEY || "scorpio-emulator")
    .update(`email-code:${uid}:${email}:${code}`)
    .digest("hex");
}

export async function pendingSignup(uid: string): Promise<SignupDetails | null> {
  return (await codeRef(uid).get()).data()?.pending ?? null;
}

/**
 * Stores the sign-up details and reserves a new code. Returns `code: null`, leaving the last one
 * sent to this address in place, inside the resend cooldown, or while it still works and no resend
 * was asked for (so reopening the page never kills the code sitting in someone's inbox).
 */
export async function issueCode(uid: string, email: string, pending: SignupDetails, resend: boolean) {
  return adminDb.runTransaction(async (tx) => {
    const ref = codeRef(uid);
    const current = (await tx.get(ref)).data();
    const now = Date.now();
    const wait = (current?.sentAt ?? 0) + RESEND_COOLDOWN_MS - now;
    if (current?.codeHash && current.email === email) {
      const usable = current.attempts < MAX_ATTEMPTS && current.expiresAt.toMillis() > now;
      if (wait > 0 || (usable && !resend)) {
        tx.update(ref, { pending });
        return { code: null, resendInSeconds: Math.max(0, Math.ceil(wait / 1000)) };
      }
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    tx.set(ref, {
      email,
      pending,
      codeHash: hashCode(uid, email, code),
      attempts: 0,
      sentAt: now,
      // Lets a Firestore TTL policy on emailCodes.expiresAt delete abandoned sign-ups.
      expiresAt: new Date(now + CODE_TTL_MS),
    });
    return { code, resendInSeconds: RESEND_COOLDOWN_MS / 1000 };
  });
}

/** After a failed send: drop the code so the next request is not held by the cooldown. */
export async function revokeCode(uid: string) {
  await codeRef(uid).update({ codeHash: null, sentAt: 0 });
}

const EXPIRED = "That code has expired. Send a new one.";

/** Spends the code and returns the stored sign-up details. Wrong guesses are counted. */
export async function redeemCode(uid: string, email: string, code: string): Promise<SignupDetails> {
  const result = await adminDb.runTransaction(async (tx) => {
    const ref = codeRef(uid);
    const current = (await tx.get(ref)).data();
    if (
      !current?.codeHash ||
      current.email !== email ||
      current.attempts >= MAX_ATTEMPTS ||
      current.expiresAt.toMillis() <= Date.now()
    )
      return { error: EXPIRED };
    const expected = Buffer.from(current.codeHash, "hex");
    if (!timingSafeEqual(expected, Buffer.from(hashCode(uid, email, code), "hex"))) {
      const attempts = current.attempts + 1;
      tx.update(ref, { attempts });
      return {
        error: attempts >= MAX_ATTEMPTS ? "Too many wrong tries. Send a new code." : "Wrong code. Try again.",
      };
    }
    tx.update(ref, { codeHash: null, sentAt: 0 });
    return { pending: current.pending as SignupDetails };
  });
  // Thrown outside the transaction, so a counted wrong guess is committed rather than rolled back.
  if (!result.pending) throw new ClientError(result.error);
  return result.pending;
}

export async function clearCode(uid: string) {
  await codeRef(uid)
    .delete()
    .catch(() => {});
}
