import { PAPER_NEEDS_COURSE_MESSAGE } from "@/lib/class-mode";
import { NextResponse } from "next/server";
import { withAuthorizedRequest } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { activeProviderInfo } from "@/lib/ai/provider-info";
import { providerMatchesDisclosure } from "@/lib/student-ai-server";
import { updateCourseBody } from "@/lib/schemas/api-bodies";

const classId = (pathname: string) =>
  decodeURIComponent(pathname.split("/").filter(Boolean).at(-1) ?? "");

/**
 * PATCH /api/courses/{id} { name?, period?, description?, archived?, studentAi?, gradeDraftProvider?, onPaper? } -> { id }
 * The owner renames a class, sets its period or description, archives it (hidden from the
 * teacher's pickers; students and assignments are untouched) and restores it, or turns Raise on
 * or off for its students, or switches the class between online and on paper (worksheets only;
 * assignments it already has are kept).
 */
export const PATCH = withAuthorizedRequest(
  async (req, { caller, requestId }) => {
    const parsed = await parseJsonBody(req, updateCourseBody, { message: "Invalid change" });
    if (!parsed.ok) return parsed.response;
    const id = classId(req.nextUrl.pathname);
    if (!id || id.includes("/"))
      return NextResponse.json({ error: "Invalid class" }, { status: 400 });
    try {
      const ref = adminDb.collection("courses").doc(id);
      const snapshot = await ref.get();
      const course = snapshot.data();
      if (!course || course.teacherId !== caller.uid)
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      const { archived, ...fields } = parsed.data;
      if (fields.onPaper === true && !course.curriculumId)
        return NextResponse.json({ error: PAPER_NEEDS_COURSE_MESSAGE }, { status: 400 });
      const update: Record<string, unknown> = { ...fields };
      if (fields.gradeDraftProvider) {
        if (
          course.studentAi !== true ||
          course.archivedAt != null ||
          course.onPaper === true ||
          fields.studentAi === false ||
          archived === true ||
          fields.onPaper === true ||
          !providerMatchesDisclosure() ||
          fields.gradeDraftProvider !== activeProviderInfo().id
        ) {
          return NextResponse.json(
            { error: "Refresh class settings and check Raise and the grade draft provider." },
            { status: 409 },
          );
        }
      }
      // Revocation lasts through re-enabling Raise, restoring or returning online.
      if (fields.studentAi === false || archived === true || fields.onPaper === true)
        update.gradeDraftProvider = null;
      // With Raise off for the class, its assignment settings cannot still allow hints.
      if (fields.studentAi === false && course.assignmentDefaults?.allowAIHelp === true)
        update["assignmentDefaults.allowAIHelp"] = false;
      if (archived !== undefined) update.archivedAt = archived ? new Date().toISOString() : null;
      // A concurrent revocation must win over a stale opt-in.
      if (fields.gradeDraftProvider) {
        await ref.update(update, { lastUpdateTime: snapshot.updateTime });
      } else {
        await ref.update(update);
      }
      return NextResponse.json({ id });
    } catch (error) {
      if ((error as { code?: number }).code === 9)
        return NextResponse.json(
          { error: "Class settings changed. Refresh and try again." },
          { status: 409 },
        );
      return errorResponse(error, "courses/update", requestId);
    }
  },
  { teacher: true, rateLimit: "write" },
);

/**
 * DELETE /api/courses/{id} -> { id }
 * The owner deletes a class and frees its join code. Assignments and student work are kept
 * (as before); students simply lose the class.
 */
export const DELETE = withAuthorizedRequest(
  async (req, { caller, requestId }) => {
    const id = classId(req.nextUrl.pathname);
    if (!id || id.includes("/"))
      return NextResponse.json({ error: "Invalid class" }, { status: 400 });
    try {
      const ref = adminDb.collection("courses").doc(id);
      await adminDb.runTransaction(async (tx) => {
        const course = (await tx.get(ref)).data();
        if (!course || course.teacherId !== caller.uid)
          throw Object.assign(new Error("denied"), { denied: true });
        if (typeof course.code === "string" && course.code) {
          const codeRef = adminDb.collection("course_codes").doc(course.code);
          const reserved = (await tx.get(codeRef)).data();
          if (reserved?.courseId === id) tx.delete(codeRef);
        }
        tx.delete(ref);
      });
      return NextResponse.json({ id });
    } catch (error) {
      if ((error as { denied?: boolean }).denied)
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      return errorResponse(error, "courses/delete", requestId);
    }
  },
  { teacher: true, rateLimit: "write" },
);
