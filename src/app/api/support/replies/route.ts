import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { supportReplySeenBody } from "@/lib/schemas/api-bodies";
import { SUPPORT_TICKETS, awaitingReplyCount, unseenReplies } from "@/lib/support/tickets";

/**
 * GET /api/support/replies : replies to the caller's own tickets that they have not dismissed,
 * and `waiting`, how many of their tickets could still get one (so the app knows whether to keep
 * checking). One equality filter on userId, so no composite index is needed.
 */
async function handleList(_req: NextRequest, { caller, requestId }: AuthorizedContext) {
  try {
    const snap = await adminDb
      .collection(SUPPORT_TICKETS)
      .where("userId", "==", caller.uid)
      .limit(100)
      .get();
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    return NextResponse.json({ replies: unseenReplies(docs), waiting: awaitingReplyCount(docs) });
  } catch (error) {
    return errorResponse(error, "support/replies", requestId);
  }
}

/** POST /api/support/replies { ticketId } : the caller has read the reply to their ticket. */
async function handleSeen(req: NextRequest, { caller, requestId }: AuthorizedContext) {
  try {
    const parsed = await parseJsonBody(req, supportReplySeenBody, { message: "Invalid ticket" });
    if (!parsed.ok) return parsed.response;
    const ref = adminDb.collection(SUPPORT_TICKETS).doc(parsed.data.ticketId);
    const current = (await ref.get()).data();
    // Someone else's ticket answers like a missing one, so ticket ids can't be probed.
    if (!current || current.userId !== caller.uid)
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    if (!current.replySeenAt) await ref.update({ replySeenAt: new Date().toISOString() });
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "support/replies", requestId);
  }
}

export const GET = withAuthorizedRequest(handleList, { rateLimit: "write" });
export const POST = withAuthorizedRequest(handleSeen, { rateLimit: "write" });
