/**
 * Student notifications and emails: a new assignment, a reminder the day before it is due, and
 * results once the teacher has finished grading work set aside for review.
 *
 * In-app notifications go to ALL active students regardless of email opt-out or SES availability.
 * Emails are sent unless the teacher (preferences.disableAssignmentEmails) or the student
 * (preferences.disableStudentEmails) turned them off. Replies go to the teacher.
 */

import * as React from "react";
import type * as firestore from "firebase-admin/firestore";
import { getFirestore } from "./lib/admin";
import * as logger from "firebase-functions/logger";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  SES_SECRETS,
  sendEmail,
  sendEmailBatch,
  sesCredentials,
  type SesCredentials,
} from "./lib/email";
import { filterEmailRecipients, getClassStudents } from "./lib/audience";
import { claim, releaseClaim, withClaim } from "./lib/dispatch";
import { writeNotification, writeNotificationBatch } from "./lib/notifications";
import { firstName, millis, text } from "./lib/utils";
import {
  REMINDER_LEAD_MS,
  assignmentLink,
  dueDayWord,
  dueLabel,
  handedIn,
  isPastDue,
  isVisibleToStudents,
  justAssigned,
  needsReminder,
  problemCount,
  resultsLink,
  reviewedResult,
  studentWantsEmails,
  teacherSendsStudentEmails,
} from "./student-email-rules";
import { AssignmentCreatedEmail } from "./templates/AssignmentCreatedEmail";
import { ResultsReadyEmail } from "./templates/ResultsReadyEmail";

type Doc = firestore.DocumentData;

/** The class name, the teacher's name and where replies go. */
async function classContext(
  db: firestore.Firestore,
  assignment: Doc,
  teacher: Doc | undefined,
) {
  const courseId = text(assignment.courseId);
  const course = courseId ? (await db.collection("courses").doc(courseId).get()).data() : undefined;
  return {
    className: text(course?.name),
    teacherName: text(teacher?.displayName),
    replyTo: text(teacher?.email) ?? undefined,
  };
}

function logSettledErrors(context: string, results: PromiseSettledResult<unknown>[], meta: Doc) {
  for (const r of results) {
    if (r.status === "rejected") {
      logger.error(context, {
        ...meta,
        error: r.reason instanceof Error ? r.reason.name : "unknown",
      });
    }
  }
}

/**
 * Tell the class about an assignment they can now see. Shared by the create trigger and the
 * update trigger for hidden copies that get assigned later. `emailsSentAt` makes email once-only.
 */
export async function announceAssignment(
  assignmentId: string,
  assignment: Doc,
  credentials?: SesCredentials,
) {
  const db = getFirestore();
  const teacherId = text(assignment.teacherId);
  if (!teacherId) {
    logger.info("No teacherId found on assignment, skipping emails.");
    return;
  }
  if (!isVisibleToStudents(assignment)) {
    logger.info(`Assignment ${assignmentId} is hidden from students, skipping emails for now.`);
    return;
  }
  if (isPastDue(assignment, Date.now())) {
    logger.info(`Assignment ${assignmentId} is already past due, skipping emails.`);
    return;
  }
  const teacher = (await db.collection("users").doc(teacherId).get()).data();
  const emailsEnabled = teacherSendsStudentEmails(teacher);
  if (!emailsEnabled) {
    logger.info(`Teacher ${teacherId} has disabled assignment emails, skipping.`);
  }

  const assignmentRef = db.collection("assignments").doc(assignmentId);
  let emailClaimed = false;
  if (emailsEnabled) {
    emailClaimed = await claim(db, assignmentRef, "emailsSentAt");
    if (!emailClaimed) {
      logger.info(`Assignment ${assignmentId} emails already sent, skipping.`);
    }
  }

  // If emails are enabled and another delivery already claimed them, this is a duplicate delivery.
  const shouldWriteInApp = !assignment.emailsSentAt && (!emailsEnabled || emailClaimed);
  if (!shouldWriteInApp && !emailClaimed) return;

  const students = await getClassStudents(db, teacherId, assignment.courseId);
  const emailRecipients = emailClaimed ? filterEmailRecipients(students) : [];

  if (emailClaimed && emailRecipients.length === 0) {
    logger.info(`No students found for assignment ${assignmentId}, skipping emails.`);
  }

  if (students.length === 0 && emailRecipients.length === 0) return;

  const ctx = await classContext(db, assignment, teacher);
  const due = millis(assignment.dueDate);
  const title = text(assignment.title) ?? "Assignment";
  const detail = [ctx.className, due !== null ? `Due ${dueLabel(due)}` : null]
    .filter(Boolean)
    .join(" · ");
  const href = `/student/assignment-view?${new URLSearchParams({ id: assignmentId })}`;

  const results = await Promise.allSettled([
    shouldWriteInApp && students.length > 0
      ? writeNotificationBatch(
          db,
          students
            .filter(
              (s): s is typeof s & { uid: string } => typeof s.uid === "string" && s.uid !== "",
            )
            .map((student) => ({
              uid: student.uid,
              id: `assignment_created_${assignmentId}`,
              payload: {
                kind: "assignment_created",
                title: `New assignment: ${title}`,
                detail: detail || undefined,
                href,
              },
            })),
        )
      : Promise.resolve(0),
    emailClaimed && emailRecipients.length > 0
      ? (async () => {
          logger.info(`Sending assignment notification to ${emailRecipients.length} students.`);
          try {
            const sent = await sendEmailBatch({
              credentials,
              messages: emailRecipients.map((student) => ({
                to: student.email as string,
                replyTo: ctx.replyTo,
                tag: "assignment_new",
                subject: `New assignment: ${title}`,
                react: React.createElement(AssignmentCreatedEmail, {
                  kind: "new",
                  firstName: firstName(student.displayName ?? student.name),
                  assignmentTitle: title,
                  className: ctx.className,
                  teacherName: ctx.teacherName,
                  due: due === null ? null : dueLabel(due),
                  problems: problemCount(assignment),
                  link: assignmentLink(assignmentId),
                }),
              })),
            });
            if (sent === 0) {
              await releaseClaim(assignmentRef, "emailsSentAt");
            } else {
              logger.info(`Finished sending assignment creation emails for ${assignmentId}`);
            }
          } catch (error) {
            await releaseClaim(assignmentRef, "emailsSentAt");
            throw error;
          }
        })()
      : Promise.resolve(),
  ]);
  logSettledErrors("Assignment announcement dispatch error", results, { assignmentId });
}

/**
 * Notify and email the class when a teacher creates an assignment they can see. Hidden copies are
 * announced by onAssignmentAssigned when the teacher assigns them.
 */
export const onAssignmentCreated = onDocumentCreated(
  {
    document: "assignments/{assignmentId}",
    secrets: SES_SECRETS,
  },
  async (event) => {
    const assignmentData = event.data?.data();
    if (!assignmentData) return;
    await announceAssignment(event.params.assignmentId, assignmentData, sesCredentials());
  },
);

/** A copy made hidden from Courses has just been assigned (un-archived): announce it now. */
export const onAssignmentAssigned = onDocumentUpdated(
  { document: "assignments/{assignmentId}", secrets: SES_SECRETS },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!after || !justAssigned(before, after, Date.now())) return;
    await announceAssignment(event.params.assignmentId, after, sesCredentials());
  },
);

/** Hourly: remind students who have not turned in work due within the next day. */
export async function runDueReminders(
  db: firestore.Firestore,
  now: Date,
  credentials?: SesCredentials,
) {
  const soon = await db
    .collection("assignments")
    .where("dueDate", ">", now)
    .where("dueDate", "<=", new Date(now.getTime() + REMINDER_LEAD_MS))
    .get();
  let sent = 0;
  for (const doc of soon.docs) {
    const assignment = doc.data();
    if (!needsReminder(assignment, now.getTime())) continue;
    try {
      if (!(await claim(db, doc.ref, "reminderSentAt"))) continue;

      const teacherId = assignment.teacherId as string;
      const [teacher, handIns, students] = await Promise.all([
        db
          .collection("users")
          .doc(teacherId)
          .get()
          .then((d) => d.data()),
        db
          .collection("submissions")
          .where("assignmentId", "==", doc.id)
          .select("studentId", "status")
          .get(),
        getClassStudents(db, teacherId, assignment.courseId),
      ]);
      const done = new Set(
        handIns.docs.filter((s) => handedIn(s.data())).map((s) => String(s.data().studentId)),
      );
      const missingStudents = students.filter((s) => !done.has(String(s.uid)));
      if (missingStudents.length === 0) continue;

      const emailRecipients = teacherSendsStudentEmails(teacher)
        ? filterEmailRecipients(missingStudents)
        : [];
      const ctx = await classContext(db, assignment, teacher);
      const due = millis(assignment.dueDate) as number;
      const title = text(assignment.title) ?? "Your assignment";
      const day = dueDayWord(due, now.getTime());
      const detail = [ctx.className, dueLabel(due)].filter(Boolean).join(" · ");
      const href = `/student/assignment-view?${new URLSearchParams({ id: doc.id })}`;

      const [inAppRes, emailRes] = await Promise.allSettled([
        writeNotificationBatch(
          db,
          missingStudents
            .filter(
              (s): s is typeof s & { uid: string } => typeof s.uid === "string" && s.uid !== "",
            )
            .map((student) => ({
              uid: student.uid,
              id: `assignment_due_${doc.id}_${due}`,
              payload: {
                kind: "assignment_due",
                title: `Due ${day}: ${title}`,
                detail: detail || undefined,
                href,
              },
            })),
        ),
        emailRecipients.length > 0
          ? sendEmailBatch({
              credentials,
              messages: emailRecipients.map((student) => ({
                to: student.email as string,
                replyTo: ctx.replyTo,
                tag: "assignment_reminder",
                subject: `Due ${day}: ${title}`,
                react: React.createElement(AssignmentCreatedEmail, {
                  kind: "reminder",
                  firstName: firstName(student.displayName ?? student.name),
                  assignmentTitle: title,
                  className: ctx.className,
                  teacherName: ctx.teacherName,
                  due: dueLabel(due),
                  dueDay: day,
                  problems: problemCount(assignment),
                  link: assignmentLink(doc.id),
                }),
              })),
            })
          : Promise.resolve(0),
      ]);

      logSettledErrors("Due reminder dispatch error", [inAppRes, emailRes], {
        assignmentId: doc.id,
      });
      const emailSent = emailRes.status === "fulfilled" ? emailRes.value : 0;
      sent += emailSent;
    } catch (error) {
      // One assignment's failure must not stop the rest.
      logger.error("Due reminder failed", {
        assignmentId: doc.id,
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }
  return sent;
}

export const sendDueReminders = onSchedule(
  {
    schedule: "every 1 hours",
    timeZone: "America/Los_Angeles",
    secrets: SES_SECRETS,
    timeoutSeconds: 300,
  },
  async () => {
    const sent = await runDueReminders(getFirestore(), new Date(), sesCredentials());
    logger.info("Due reminders sent", { sent });
  },
);

function formatReviewedDetail(
  earned: number | null,
  total: number | null,
  percent: number | null,
): string {
  if (earned !== null && total !== null && percent !== null) {
    return `${earned}/${total} (${Math.round(percent)}%) · Feedback available`;
  }
  if (percent !== null) {
    return `${Math.round(percent)}% · Feedback available`;
  }
  return "Feedback available";
}

/** The teacher finished grading work that was waiting for review: notify and email the student. */
export const onSubmissionReviewed = onDocumentUpdated(
  { document: "submissions/{submissionId}", secrets: SES_SECRETS },
  async (event) => {
    const result = reviewedResult(event.data?.before.data(), event.data?.after.data());
    if (!result || !event.data) return;
    const db = getFirestore();
    const [student, assignment] = await Promise.all([
      db
        .collection("users")
        .doc(result.studentId)
        .get()
        .then((d) => d.data()),
      db
        .collection("assignments")
        .doc(result.assignmentId)
        .get()
        .then((d) => d.data()),
    ]);
    if (!assignment) return;

    const teacher = (await db.collection("users").doc(String(assignment.teacherId)).get()).data();
    const ctx = await classContext(db, assignment, teacher);
    const title = text(assignment.title) ?? "your assignment";
    const href = `/student/assignment-view?${new URLSearchParams({ id: result.assignmentId, from: "grades" })}`;
    const detail = formatReviewedDetail(result.earned, result.total, result.percent);
    const email = text(student?.email);
    const shouldEmail =
      Boolean(email) && studentWantsEmails(student) && teacherSendsStudentEmails(teacher);

    const results = await Promise.allSettled([
      writeNotification(db, result.studentId, `submission_graded_${event.params.submissionId}`, {
        kind: "submission_graded",
        title: `Results ready: ${title}`,
        detail,
        href,
      }),
      shouldEmail
        ? withClaim(
            db,
            event.data.after.ref,
            "resultEmailSentAt",
            async () => {
              const res = await sendEmail({
                credentials: sesCredentials(),
                to: email as string,
                replyTo: ctx.replyTo,
                tag: "results_ready",
                subject: `Your results for ${title} are ready`,
                react: React.createElement(ResultsReadyEmail, {
                  firstName: firstName(student?.displayName ?? student?.name),
                  assignmentTitle: title,
                  className: ctx.className,
                  teacherName: ctx.teacherName,
                  earned: result.earned,
                  total: result.total,
                  percent: result.percent,
                  link: resultsLink(result.assignmentId),
                }),
              });
              if (res) {
                logger.info("Results email sent", { submissionId: event.params.submissionId });
              }
              return res;
            },
            { shouldRelease: (res) => !res },
          )
        : Promise.resolve(),
    ]);
    logSettledErrors("Submission reviewed dispatch error", results, {
      submissionId: event.params.submissionId,
    });
  },
);
