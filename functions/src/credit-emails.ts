/** Credit-model emails and notifications: one low-balance warning per network per month. */

import * as React from "react";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { FOUNDER_REPLY_TO, SES_SECRETS, sendEmail, sesCredentials } from "./lib/email";
import { claim } from "./lib/dispatch";
import { writeNotification } from "./lib/notifications";
import { firstName } from "./lib/utils";
import { TeacherNoticeEmail } from "./templates/TeacherNoticeEmail";
import {
  BILLING_LINK,
  crossedLowBalance,
  formatBalance,
  lowBalanceParagraph,
} from "./credit-email-rules";

/** A network's balance just dropped under LOW_BALANCE_CENTS: notify and email the owner, once a month. */
export const onLowBalance = onDocumentUpdated(
  { document: "organizations/{orgId}", secrets: SES_SECRETS },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const crossed = crossedLowBalance(before, after);
    if (!crossed || !event.data || !after) return;
    if (after.lowBalanceEmailMonth === crossed.month) return;

    const db = admin.firestore();
    const ownerId =
      typeof after.ownerId === "string" && after.ownerId && !after.ownerId.includes("/")
        ? after.ownerId
        : null;
    const owner = ownerId ? (await db.collection("users").doc(ownerId).get()).data() : undefined;
    const to =
      typeof owner?.email === "string" && owner.email
        ? owner.email
        : typeof after.ownerEmail === "string" && after.ownerEmail
          ? after.ownerEmail
          : null;
    const wantsEmail = owner?.preferences?.disableCreditEmails !== true && Boolean(to);
    if (!ownerId && !wantsEmail) return;

    const claimed = await claim(db, event.data.after.ref, "lowBalanceEmailMonth", {
      value: crossed.month,
      requireExists: true,
    });
    if (!claimed) return;

    const name = firstName(owner?.displayName);
    const balance = formatBalance(crossed.availableCents);
    const results = await Promise.allSettled([
      ownerId
        ? writeNotification(db, ownerId, `low_balance_${event.params.orgId}_${crossed.month}`, {
            kind: "billing",
            title: "AI balance is low",
            detail: `${balance} remaining · Top up anytime`,
            href: "/teacher/network/billing",
          })
        : Promise.resolve(false),
      wantsEmail
        ? (async () => {
            const sent = await sendEmail({
              credentials: sesCredentials(),
              replyTo: FOUNDER_REPLY_TO,
              to: to as string,
              subject: "Your Scorpio AI balance is low",
              tag: "low_balance",
              react: React.createElement(TeacherNoticeEmail, {
                preview: `Your network's AI balance is down to ${balance}.`,
                greeting: name ? `Hi ${name},` : "Hi,",
                paragraphs: [lowBalanceParagraph(crossed.availableCents)],
                action: { label: "Top up", link: BILLING_LINK },
                footer:
                  "You get this at most once a month. Reply to this email if you would rather not get it.",
              }),
            });
            if (sent) logger.info("Low-balance email sent", { organizationId: event.params.orgId });
          })()
        : Promise.resolve(),
    ]);

    for (const r of results) {
      if (r.status === "rejected") {
        logger.error("Low-balance dispatch failed", {
          organizationId: event.params.orgId,
          error: r.reason instanceof Error ? r.reason.name : "unknown",
        });
      }
    }
  },
);
