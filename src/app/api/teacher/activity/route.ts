import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { isCurrentAssignment } from "@/lib/assignment-listing";
import { chunk } from "@/lib/count-math";
import { submissionActivity } from "@/lib/submission-activity";

// Only return day counts. Never read answers, grades or student identities for the calendar.
async function handleGet(_req: NextRequest, { caller, requestId }: AuthorizedContext) {
  try {
    const [courses, assignments] = await Promise.all([
      adminDb.collection("courses").where("teacherId", "==", caller.uid).select("archivedAt").get(),
      adminDb
        .collection("assignments")
        .where("teacherId", "==", caller.uid)
        .select("archivedAt", "courseId", "visibility", "curriculumSetKey")
        .get(),
    ]);
    const archived = new Set(
      courses.docs.filter((d) => d.get("archivedAt") != null).map((d) => d.id),
    );
    const ids = assignments.docs
      .filter((d) => isCurrentAssignment(d.data(), archived))
      .map((d) => d.id);
    const rows: { submittedAt?: unknown; status?: unknown }[] = [];
    // Bound reads and avoid presenting a truncated calendar as a complete report.
    const limit = 5000;
    for (const batch of chunk(ids)) {
      const docs = await adminDb
        .collection("submissions")
        .where("assignmentId", "in", batch)
        .select("submittedAt", "status")
        .limit(limit + 1 - rows.length)
        .get();
      if (rows.length + docs.size > limit)
        return NextResponse.json(
          { limited: true },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      for (const doc of docs.docs) rows.push(doc.data());
    }
    return NextResponse.json(submissionActivity(rows, Date.now()), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error, "teacher/activity", requestId);
  }
}
export const GET = withAuthorizedRequest(handleGet, { teacher: true, rateLimit: "insights" });
