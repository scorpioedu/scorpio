import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { errorReportUpdateBody } from "@/lib/schemas/api-bodies";
import { ERROR_REPORTS, serialiseErrorReport } from "@/lib/error-reports";

/** GET /api/admin/errors : grouped error reports, most recently seen first. */
async function handleList(_req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const snap = await adminDb
      .collection(ERROR_REPORTS)
      .orderBy("lastSeen", "desc")
      .limit(200)
      .get();
    return NextResponse.json({
      errors: snap.docs.map((d) => serialiseErrorReport(d.id, d.data())),
    });
  } catch (error) {
    return errorResponse(error, "admin/errors", requestId);
  }
}

/** PATCH /api/admin/errors { id, status } : mark a problem resolved, or open it again. */
async function handleUpdate(req: NextRequest, { caller, requestId }: AuthorizedContext) {
  try {
    const parsed = await parseJsonBody(req, errorReportUpdateBody, { message: "Invalid update" });
    if (!parsed.ok) return parsed.response;
    const { id, status } = parsed.data;
    const ref = adminDb.collection(ERROR_REPORTS).doc(id);
    const current = (await ref.get()).data();
    if (!current) return NextResponse.json({ error: "Error report not found" }, { status: 404 });
    const update = { status, updatedAt: new Date().toISOString(), updatedBy: caller.uid };
    await ref.update(update);
    return NextResponse.json({ error: serialiseErrorReport(id, { ...current, ...update }) });
  } catch (error) {
    return errorResponse(error, "admin/errors", requestId);
  }
}

export const GET = withAuthorizedRequest(handleList, { admin: true, rateLimit: "write" });
export const PATCH = withAuthorizedRequest(handleUpdate, { admin: true, rateLimit: "write" });
