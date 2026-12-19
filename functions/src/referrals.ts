/**
 * Teacher referral payout (SCO-18). When a referred teacher has results and at least five enrolled
 * students, the referrer's network gets $5 and the colleague's network $2, once per referred teacher.
 * Called from the first-results and student-enrolled triggers in teacher-emails.ts; every call is
 * safe to repeat because credit is idempotent (externalId) and `referralPaidAt` closes the referral.
 */

import * as React from "react";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";
import { grantCredit } from "./credits";
import { FOUNDER_REPLY_TO, SITE_URL, sendEmail, type SesCredentials } from "./lib/email";
import { writeNotification } from "./lib/notifications";
import { firstName } from "./lib/utils";
import { TeacherNoticeEmail } from "./templates/TeacherNoticeEmail";
import {
  PERMANENT_SKIPS,
  referralCentsThisYear,
  referralDecision,
  referralExternalIds,
} from "./referral-rules";

const BILLING_PATH = "/teacher/network/billing";
const BILLING = `${SITE_URL}${BILLING_PATH}`;

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export async function payReferralIfEligible(
  referredUid: string,
  opts: { credentials?: SesCredentials; now?: Date },
): Promise<void> {
  const db = admin.firestore();
  const now = opts.now ?? new Date();
  const referredRef = db.collection("users").doc(referredUid);
  const referred = (await referredRef.get()).data();
  if (!referred || referred.role !== "teacher") return;
  const referrerUid = str(referred.invite?.referredBy);
  if (!referrerUid || referrerUid.includes("/")) return;
  if (referred.referralPaidAt || referred.referralClosedReason) return;

  const referrerRef = db.collection("users").doc(referrerUid);
  const referrer = (await referrerRef.get()).data();
  const referrerOrgId = str(referrer?.organizationId);
  const referredOrgId = str(referred.organizationId);

  // Cheap checks first: skip the queries for referrals that cannot pay yet.
  const early = referralDecision({
    referredUid,
    referrerUid: referrer ? referrerUid : null,
    referrerOrgId,
    referredOrgId,
    alreadyPaid: false,
    hasResults: true,
    enrolledStudents: Number.MAX_SAFE_INTEGER,
    referrerCentsThisYear: 0,
  });
  if (!early.pay) {
    if (PERMANENT_SKIPS.has(early.reason))
      await referredRef.update({ referralClosedReason: early.reason });
    return;
  }

  const [roster, results] = await Promise.all([
    db
      .collection("users")
      .where("teacherId", "==", referredUid)
      .where("role", "==", "student")
      .count()
      .get(),
    db
      .collection("submissions")
      .where("teacherId", "==", referredUid)
      .where("status", "in", ["graded", "pending_review"])
      .limit(1)
      .get(),
  ]);
  const ledger = await db
    .collection("organizations")
    .doc(referrerOrgId!)
    .collection("credit_ledger")
    .where("kind", "==", "referral")
    .where("meta.referrerUid", "==", referrerUid)
    .get();

  const decision = referralDecision({
    referredUid,
    referrerUid,
    referrerOrgId,
    referredOrgId,
    alreadyPaid: false,
    hasResults: !results.empty,
    enrolledStudents: roster.data().count,
    referrerCentsThisYear: referralCentsThisYear(
      ledger.docs.map((d) => d.data()),
      referrerUid,
      now,
    ),
  });
  if (!decision.pay) return;

  const ids = referralExternalIds(referredUid);
  const colleagueName = str(referred.displayName) ?? "A colleague";
  let referrerGrant = { applied: false };
  if (decision.referrerCents > 0) {
    referrerGrant = await grantCredit(
      db,
      {
        organizationId: referrerOrgId!,
        bucket: "bonus",
        cents: decision.referrerCents,
        kind: "referral",
        reason: `${colleagueName} got their first class results`,
        externalId: ids.referrer,
        meta: { referrerUid, referredUid, year: now.getUTCFullYear() },
      },
      now,
    );
  }
  const welcomeGrant = await grantCredit(
    db,
    {
      organizationId: referredOrgId!,
      bucket: "bonus",
      cents: decision.welcomeCents,
      kind: "welcome",
      reason: "Welcome credit for joining Scorpio through a colleague",
      externalId: ids.welcome,
      meta: { referrerUid, referredUid },
    },
    now,
  );
  await referredRef.update({ referralPaidAt: now });
  logger.info("Referral paid", { referredUid, referrerUid, referrerCents: decision.referrerCents });

  const formatDollars = (cents: number) =>
    cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
  const notifId = `referral_earned_${referredUid}`;

  const tasks: Promise<unknown>[] = [];
  if (referrerGrant.applied && decision.referrerCents > 0) {
    tasks.push(
      writeNotification(db, referrerUid, notifId, {
        kind: "billing",
        title: `You earned ${formatDollars(decision.referrerCents)} of AI credit`,
        detail: `${colleagueName} got their first class results`,
        href: BILLING_PATH,
      }),
    );
  }
  if (welcomeGrant.applied && decision.welcomeCents > 0) {
    tasks.push(
      writeNotification(db, referredUid, notifId, {
        kind: "billing",
        title: `You received ${formatDollars(decision.welcomeCents)} of AI credit`,
        detail: "Welcome credit for joining Scorpio through a colleague",
        href: BILLING_PATH,
      }),
    );
  }
  if (referrerGrant.applied && typeof referrer?.email === "string" && referrer.email) {
    const name = firstName(referrer.displayName);
    const amount = formatDollars(decision.referrerCents);
    tasks.push(
      sendEmail({
        credentials: opts.credentials,
        replyTo: FOUNDER_REPLY_TO,
        tag: "referral_earned",
        to: referrer.email,
        subject: `You earned ${amount} of AI credit`,
        react: React.createElement(TeacherNoticeEmail, {
          preview: "A colleague you invited is up and running.",
          headline: `You earned ${amount} of AI credit`,
          greeting: name ? `Hi ${name},` : "Hi,",
          paragraphs: [
            `${colleagueName} just got their first class results on Scorpio, so we added ${amount} of AI to your balance. Thanks for spreading the word.`,
          ],
          action: { label: "See your balance", link: BILLING },
          footer: "You get this when a colleague you invited gets their first class results.",
        }),
      }),
    );
  }

  try {
    const results = await Promise.allSettled(tasks);
    for (const r of results) {
      if (r.status === "rejected") {
        logger.error("Referral notification/email failed", {
          referredUid,
          referrerUid,
          error: r.reason instanceof Error ? r.reason.name : "unknown",
        });
      }
    }
  } catch (error) {
    logger.error("Referral notification/email failed", {
      referredUid,
      referrerUid,
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}
