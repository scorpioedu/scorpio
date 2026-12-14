/**
 * The emails that carry a new teacher from "requested access" to "my class is using this":
 * the request confirmation, the access code, the first student joining, and the first results.
 * Each is sent once.
 */

import * as React from "react";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";
import {
  onDocumentCreated,
  onDocumentUpdated,
  onDocumentWritten,
} from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { sendEmail, type SesCredentials } from "./lib/email";
import { TeacherNoticeEmail } from "./templates/TeacherNoticeEmail";
import { payReferralIfEligible } from "./referrals";
import {
  PUBLIC_LESSONS,
  TEACHER_GRADES,
  TEACHER_HOME,
  approvedRequest,
  firstName,
  newEnrollment,
  newPendingRequest,
  newResult,
  signupLink,
} from "./teacher-email-rules";

const awsAccessKeyId = defineSecret("AWS_ACCESS_KEY_ID");
const awsSecretAccessKey = defineSecret("AWS_SECRET_ACCESS_KEY");
const sesCredentials = (): SesCredentials => ({
  accessKeyId: awsAccessKeyId.value(),
  secretAccessKey: awsSecretAccessKey.value(),
});

// These emails invite a reply ("reply if anything gets in the way"), so replies go to a real inbox.
const REPLY_TO = "rushil@scorpioedu.org";

const hello = (name: unknown) => (firstName(name) ? `Hi ${firstName(name)},` : "Hi,");

/**
 * Firestore triggers are at-least-once, and two students can join in the same second. Whoever sets
 * `field` on the document first sends; everyone else skips.
 */
async function claim(ref: admin.firestore.DocumentReference, field: string): Promise<boolean> {
  return admin.firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get(field)) return false;
    tx.update(ref, { [field]: new Date() });
    return true;
  });
}

/** A referral payout failure must never stop the onboarding email that follows it. */
async function payReferralSafely(teacherId: string): Promise<void> {
  try {
    await payReferralIfEligible(teacherId, { credentials: sesCredentials() });
  } catch (err) {
    logger.error("Referral payout failed", { teacherId, err });
  }
}

/** A teacher asked for access: confirm it arrived and say when to expect the code. */
export const onAccessRequestCreated = onDocumentCreated(
  { document: "accessRequests/{requestId}", secrets: [awsAccessKeyId, awsSecretAccessKey] },
  async (event) => {
    const request = newPendingRequest(event.data?.data());
    if (!request || !event.data) return;
    if (!(await claim(event.data.ref, "receivedEmailSentAt"))) return;
    const sent = await sendEmail({
      credentials: sesCredentials(),
      replyTo: REPLY_TO,
      to: request.email,
      subject: "We got your Scorpio access request",
      react: React.createElement(TeacherNoticeEmail, {
        preview: "Your access code will arrive within 1–2 business days.",
        headline: "We got your request",
        greeting: hello(request.name),
        paragraphs: [
          "Thanks for asking for teacher access to Scorpio. We read every request ourselves, and we'll email you an access code within 1–2 business days.",
          "While you wait, the lessons and practice for every AP Physics unit are free to look through, with no account needed.",
        ],
        action: { label: "Browse the free lessons", link: PUBLIC_LESSONS },
        footer:
          "You're getting this because someone used this address to request teacher access on scorpioedu.org. If that wasn't you, you can ignore it, or reply and tell us.",
      }),
    });
    if (sent) logger.info("Request confirmation sent", { requestId: event.params.requestId });
  },
);

/** Admin approved a request: send the code as a link that opens signup with it filled in. */
export const onAccessRequestApproved = onDocumentUpdated(
  { document: "accessRequests/{requestId}", secrets: [awsAccessKeyId, awsSecretAccessKey] },
  async (event) => {
    const approved = approvedRequest(event.data?.before.data(), event.data?.after.data());
    if (!approved || !event.data) return;
    if (!(await claim(event.data.after.ref, "approvalEmailSentAt"))) return;
    const sent = await sendEmail({
      credentials: sesCredentials(),
      replyTo: REPLY_TO,
      to: approved.email,
      subject: "Your Scorpio access is approved",
      react: React.createElement(TeacherNoticeEmail, {
        preview: "Your access code is ready. Create your teacher account.",
        headline: "Your access is approved",
        greeting: hello(approved.name),
        paragraphs: [
          "Thanks for your interest in Scorpio. Your access request is approved.",
          "The button below opens the teacher signup with your access code already filled in. Setting up a class and assigning a first unit takes about five minutes.",
          `If the button doesn't work, go to scorpioedu.org/signup, choose Teacher and enter this code: ${approved.code}`,
        ],
        action: { label: "Create your teacher account", link: signupLink(approved.code) },
        footer:
          "The code works once and expires in 60 days. Reply to this email if anything gets in the way.",
      }),
    });
    if (sent) logger.info("Approval email sent", { requestId: event.params.requestId });
  },
);

/** A student landed in a class: tell the teacher the first time it happens. */
export const onStudentEnrolled = onDocumentWritten(
  { document: "students/{studentId}", secrets: [awsAccessKeyId, awsSecretAccessKey] },
  async (event) => {
    const enrolled = newEnrollment(event.data?.before.data(), event.data?.after.data());
    if (!enrolled) return;
    // The 5th student can arrive after the first results; pay a pending referral then.
    await payReferralSafely(enrolled.teacherId);
    const db = admin.firestore();
    const teacherRef = db.collection("users").doc(enrolled.teacherId);
    if (!(await claim(teacherRef, "onboardingEmails.firstStudentAt"))) return;

    // Teachers who already had students before this email existed are marked, not emailed.
    const roster = await db
      .collection("users")
      .where("teacherId", "==", enrolled.teacherId)
      .where("role", "==", "student")
      .count()
      .get();
    if (roster.data().count > 1) return;

    const teacher = (await teacherRef.get()).data();
    if (typeof teacher?.email !== "string" || !teacher.email) return;
    const course = enrolled.courseId
      ? (await db.collection("courses").doc(enrolled.courseId).get()).data()
      : undefined;
    const className = typeof course?.name === "string" && course.name ? course.name : "your class";

    const sent = await sendEmail({
      credentials: sesCredentials(),
      replyTo: REPLY_TO,
      to: teacher.email,
      subject: `Your first student joined ${className}`,
      react: React.createElement(TeacherNoticeEmail, {
        preview: `${className} has its first student on Scorpio.`,
        headline: "Your first student joined",
        greeting: hello(teacher.displayName),
        paragraphs: [
          `Your first student just joined ${className} on Scorpio, so your invite is working.`,
          "As the rest of the class joins they appear under Classes. Any work you have assigned is already waiting for them, and it is graded as each student turns it in.",
        ],
        action: { label: "Open your class", link: TEACHER_HOME },
        footer:
          "You get this once, for your first student. We'll write again when the first results are in.",
      }),
    });
    if (sent) logger.info("First-student email sent", { teacherId: enrolled.teacherId });
  },
);

/** The first piece of student work the teacher can look at. */
export const onFirstResults = onDocumentUpdated(
  { document: "submissions/{submissionId}", secrets: [awsAccessKeyId, awsSecretAccessKey] },
  async (event) => {
    const result = newResult(event.data?.before.data(), event.data?.after.data());
    if (!result) return;
    await payReferralSafely(result.teacherId);
    const db = admin.firestore();
    const teacherRef = db.collection("users").doc(result.teacherId);
    if (!(await claim(teacherRef, "onboardingEmails.firstResultsAt"))) return;

    // Same as above: a teacher with graded work from before this email existed is not "first".
    const graded = await db
      .collection("submissions")
      .where("teacherId", "==", result.teacherId)
      .where("graded", "==", true)
      .count()
      .get();
    if (graded.data().count > 1) return;

    const teacher = (await teacherRef.get()).data();
    if (typeof teacher?.email !== "string" || !teacher.email) return;
    const after = event.data?.after.data();
    const assignment =
      typeof after?.assignmentId === "string"
        ? (await db.collection("assignments").doc(after.assignmentId).get()).data()
        : undefined;
    const title =
      typeof assignment?.title === "string" && assignment.title
        ? assignment.title
        : "your assignment";

    const sent = await sendEmail({
      credentials: sesCredentials(),
      replyTo: REPLY_TO,
      to: teacher.email,
      subject: `First results are in for ${title}`,
      react: React.createElement(TeacherNoticeEmail, {
        preview: `A student turned in ${title}.`,
        headline: "Your first results are in",
        greeting: hello(teacher.displayName),
        paragraphs: [
          result.needsReview
            ? `A student turned in ${title}. Scorpio graded what it could and set the rest aside for you to review.`
            : `A student turned in ${title}, and Scorpio has graded it.`,
          "The Gradebook has each student's score and answers. As more of the class turns work in, Misconceptions shows what they got wrong and why, so you know what to reteach.",
        ],
        action: { label: "Open the Gradebook", link: TEACHER_GRADES },
        footer:
          "You get this once, for your first results. Scorpio does not email you for every submission.",
      }),
    });
    if (sent) logger.info("First-results email sent", { teacherId: result.teacherId });
  },
);
