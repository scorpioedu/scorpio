/**
 * Monday summary for teachers: what was turned in, what is missing, what is waiting for review and
 * the week's most common mistakes. Sent only to teachers with something to report.
 */

import * as React from "react";
import type * as firestore from "firebase-admin/firestore";
import { getFirestore } from "./lib/admin";
import * as logger from "firebase-functions/logger";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { FOUNDER_REPLY_TO, SES_SECRETS, SITE_URL, sendEmail, sesCredentials } from "./lib/email";
import { claim } from "./lib/dispatch";
import { writeNotification } from "./lib/notifications";
import { firstName, mapWithConcurrency, millisOrIso } from "./lib/utils";
import { TeacherDigestEmail } from "./templates/TeacherDigestEmail";
import { TEACHER_GRADES } from "./teacher-email-rules";
import {
  DIGEST_WINDOW_MS,
  buildDigest,
  digestKey,
  digestSubject,
  type Digest,
  type DigestAssignment,
} from "./teacher-digest-rules";

const TEACHER_INSIGHTS = `${SITE_URL}/teacher/insights`;
const TEACHERS_AT_ONCE = 3;

type Send = (to: string, subject: string, greeting: string, digest: Digest) => Promise<unknown>;

function digestSummaryDetail(digest: Digest): string {
  const parts: string[] = [];
  if (digest.turnedInThisWeek > 0) {
    parts.push(
      `${digest.turnedInThisWeek} ${digest.turnedInThisWeek === 1 ? "submission" : "submissions"}`,
    );
  }
  if (digest.toReview > 0) {
    parts.push(`${digest.toReview} waiting for review`);
  }
  const behind = digest.rows.filter((r) => r.behind).length;
  if (behind > 0) {
    parts.push(`${behind} with missing work`);
  }
  return parts.join(" · ") || "Check your Gradebook for this week's activity";
}

/** Builds and sends every digest due at `now`. Returns how many were sent. */
export async function runTeacherDigests(
  db: firestore.Firestore,
  now: Date,
  send: Send,
): Promise<number> {
  const since = new Date(now.getTime() - DIGEST_WINDOW_MS);
  const key = digestKey(now);

  // One read each for the week's work, mistakes, due assignments, and pending-review backlog,
  // grouped by teacher in memory. Single-field queries need no composite index.
  const [weekSubs, weekEvents, cameDue, pendingReview] = await Promise.all([
    db
      .collection("submissions")
      .where("submittedAt", ">=", since)
      .select("teacherId", "assignmentId", "status")
      .get(),
    db
      .collection("misconception_events")
      .where("createdAt", ">=", since)
      .select("teacherId", "tag", "studentId", "final")
      .get(),
    db
      .collection("assignments")
      .where("dueDate", ">=", since)
      .where("dueDate", "<=", now)
      .select("teacherId")
      .get(),
    db.collection("submissions").where("status", "==", "pending_review").select("teacherId").get(),
  ]);

  const subsByTeacher = new Map<string, string[]>();
  for (const d of weekSubs.docs) {
    const s = d.data();
    if (s.status === "draft" || typeof s.teacherId !== "string" || !s.teacherId) continue;
    const list = subsByTeacher.get(s.teacherId) ?? [];
    list.push(String(s.assignmentId));
    subsByTeacher.set(s.teacherId, list);
  }
  const eventsByTeacher = new Map<string, Array<{ tag: string; studentId: string }>>();
  for (const d of weekEvents.docs) {
    const e = d.data();
    if (e.final !== true || typeof e.teacherId !== "string" || !e.teacherId) continue;
    const list = eventsByTeacher.get(e.teacherId) ?? [];
    list.push({ tag: String(e.tag), studentId: String(e.studentId) });
    eventsByTeacher.set(e.teacherId, list);
  }
  const candidates = new Set<string>(subsByTeacher.keys());
  for (const d of [...cameDue.docs, ...pendingReview.docs]) {
    const t = d.data().teacherId;
    if (typeof t === "string" && t && !t.includes("/")) candidates.add(t);
  }

  let sent = 0;
  await mapWithConcurrency([...candidates], TEACHERS_AT_ONCE, async (teacherId) => {
    try {
      const teacherRef = db.collection("users").doc(teacherId);
      const teacher = (await teacherRef.get()).data();
      if (teacher?.role !== "teacher") return;
      if (teacher.digestSentFor === key) return;

      const [assignmentSnap, courseSnap, studentSnap, reviewSnap] = await Promise.all([
        db.collection("assignments").where("teacherId", "==", teacherId).get(),
        db.collection("courses").where("teacherId", "==", teacherId).select("archivedAt").get(),
        db
          .collection("users")
          .where("teacherId", "==", teacherId)
          .where("role", "==", "student")
          .select("courseId")
          .get(),
        db
          .collection("submissions")
          .where("teacherId", "==", teacherId)
          .where("status", "==", "pending_review")
          .count()
          .get(),
      ]);

      const archivedCourses = new Set(
        courseSnap.docs.filter((d) => d.data().archivedAt).map((d) => d.id),
      );
      const enrolledByCourse = new Map<string, number>();
      for (const d of studentSnap.docs) {
        const c = d.data().courseId;
        if (typeof c === "string" && c) enrolledByCourse.set(c, (enrolledByCourse.get(c) ?? 0) + 1);
      }

      const week = subsByTeacher.get(teacherId) ?? [];
      const active = new Set(week);
      const sinceMs = since.getTime();
      const horizon = now.getTime() + DIGEST_WINDOW_MS;
      const assignments: DigestAssignment[] = [];
      for (const d of assignmentSnap.docs) {
        const a = d.data();
        const courseId = typeof a.courseId === "string" && a.courseId ? a.courseId : null;
        if (!courseId || a.archivedAt || a.visibility === "global" || archivedCourses.has(courseId))
          continue;
        const dueMs = millisOrIso(a.dueDate);
        // Only count hand-ins for assignments the digest can show.
        const inWindow = dueMs !== null && dueMs >= sinceMs && dueMs <= horizon;
        if (!active.has(d.id) && !inWindow) continue;
        const handIns = await db
          .collection("submissions")
          .where("assignmentId", "==", d.id)
          .select("status")
          .get();
        assignments.push({
          id: d.id,
          title: typeof a.title === "string" && a.title ? a.title : "Untitled assignment",
          courseId,
          dueMs,
          turnedIn: handIns.docs.filter((s) => s.data().status !== "draft").length,
        });
      }

      const digest = buildDigest({
        now: now.getTime(),
        assignments,
        enrolledByCourse,
        weekSubmissions: week,
        toReview: reviewSnap.data().count,
        events: eventsByTeacher.get(teacherId) ?? [],
      });
      if (!digest) return;

      // Scheduled runs can be retried: claim the week before dispatching.
      const claimed = await claim(db, teacherRef, "digestSentFor", {
        value: key,
        requireExists: true,
      });
      if (!claimed) return;

      const wantsEmail =
        teacher.preferences?.disableWeeklyDigest !== true &&
        typeof teacher.email === "string" &&
        teacher.email.trim() !== "";
      const name = firstName(teacher.displayName);

      const [inAppRes, emailRes] = await Promise.allSettled([
        writeNotification(db, teacherId, `weekly_digest_${key}`, {
          kind: "weekly_digest",
          title: "Weekly summary ready",
          detail: digestSummaryDetail(digest),
          href: "/teacher/grades",
        }),
        wantsEmail
          ? send(teacher.email, digestSubject(digest), name ? `Hi ${name},` : "Hi,", digest)
          : Promise.resolve(undefined),
      ]);

      for (const r of [inAppRes, emailRes]) {
        if (r.status === "rejected") {
          logger.error("Teacher digest dispatch failed", {
            teacherId,
            error: r.reason instanceof Error ? r.reason.name : "unknown",
          });
        }
      }
      if (wantsEmail && emailRes.status === "fulfilled") {
        sent += 1;
      }
    } catch (error) {
      // One teacher's failure must not stop the rest.
      logger.error("Teacher digest failed", {
        teacherId,
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  });
  return sent;
}

export const sendTeacherDigests = onSchedule(
  {
    schedule: "every monday 07:00",
    timeZone: "America/Los_Angeles",
    secrets: SES_SECRETS,
    timeoutSeconds: 540,
    memory: "512MiB",
  },
  async () => {
    const sent = await runTeacherDigests(
      getFirestore(),
      new Date(),
      (to, subject, greeting, digest) =>
        sendEmail({
          credentials: sesCredentials(),
          to,
          subject,
          replyTo: FOUNDER_REPLY_TO,
          tag: "teacher_digest",
          react: React.createElement(TeacherDigestEmail, {
            greeting,
            digest,
            gradebookLink: TEACHER_GRADES,
            insightsLink: TEACHER_INSIGHTS,
          }),
        }),
    );
    logger.info("Teacher digests sent", { sent });
  },
);
