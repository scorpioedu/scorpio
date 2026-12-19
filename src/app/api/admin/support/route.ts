import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { truncatePreview, writeUserNotification } from "@/lib/notifications-server";
import { supportTicketUpdateBody, SUPPORT_TICKET_STATUSES } from "@/lib/schemas/api-bodies";
import {
  SUPPORT_TICKETS,
  TICKET_CATEGORIES,
  serialiseTicket,
  summariseTickets,
  type TicketStatus,
} from "@/lib/support/tickets";

/**
 * GET /api/admin/support?status=&category= : support tickets and pilot feedback, newest first.
 * The summary counts cover every ticket fetched, not only the filtered list, so the 2-day target
 * stays visible whichever filter is active.
 */
async function handleList(req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const status = req.nextUrl.searchParams.get("status");
    const category = req.nextUrl.searchParams.get("category");
    if (status && !SUPPORT_TICKET_STATUSES.includes(status as TicketStatus))
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    if (category && !(TICKET_CATEGORIES as readonly string[]).includes(category))
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });

    // Filtering happens in memory (single-field order only), so no composite index is needed.
    const snap = await adminDb
      .collection(SUPPORT_TICKETS)
      .orderBy("createdAt", "desc")
      .limit(500)
      .get();
    const all = snap.docs.map((d) => serialiseTicket(d.id, d.data()));
    const tickets = all.filter(
      (t) => (!status || t.status === status) && (!category || t.category === category),
    );
    return NextResponse.json({ tickets, summary: summariseTickets(all) });
  } catch (error) {
    return errorResponse(error, "admin/support", requestId);
  }
}

/**
 * PATCH /api/admin/support { id, status?, note?, reply? } : triage a ticket. Records who and when.
 * A reply is shown to the person who sent the ticket the next time they open the app; sending one
 * marks the ticket done unless a status is given. Tickets with no sender id cannot get a reply.
 */
async function handleUpdate(req: NextRequest, { caller, requestId }: AuthorizedContext) {
  try {
    const parsed = await parseJsonBody(req, supportTicketUpdateBody, { message: "Invalid update" });
    if (!parsed.ok) return parsed.response;
    const { id, status, note, reply } = parsed.data;
    const ref = adminDb.collection(SUPPORT_TICKETS).doc(id);
    const current = (await ref.get()).data();
    if (!current) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

    const update: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
      updatedBy: caller.uid,
    };
    if (status !== undefined) update.status = status;
    if (note !== undefined) update.adminNote = note;
    if (reply !== undefined) {
      if (!(typeof current.userId === "string" && current.userId)) {
        return NextResponse.json(
          { error: "This ticket has no account attached, so a reply can't reach anyone" },
          { status: 400 },
        );
      }
      update.reply = reply;
      update.repliedAt = update.updatedAt;
      update.repliedBy = caller.uid;
      update.replySeenAt = null;
      if (status === undefined) update.status = "done";
    }
    await ref.update(update);
    if (reply !== undefined && typeof current.userId === "string" && current.userId) {
      const quote =
        typeof current.description === "string" && current.description.trim()
          ? current.description.trim()
          : undefined;
      try {
        await writeUserNotification(current.userId, `support_reply_${id}`, {
          kind: "support_reply",
          title: "Reply from Scorpio",
          detail: truncatePreview(reply, 120),
          body: reply,
          quote,
        });
      } catch (notifyError) {
        console.error("Failed to write support reply notification:", notifyError);
      }
    }
    return NextResponse.json({ ticket: serialiseTicket(id, { ...current, ...update }) });
  } catch (error) {
    return errorResponse(error, "admin/support", requestId);
  }
}

export const GET = withAuthorizedRequest(handleList, { admin: true, rateLimit: "write" });
export const PATCH = withAuthorizedRequest(handleUpdate, { admin: true, rateLimit: "write" });
