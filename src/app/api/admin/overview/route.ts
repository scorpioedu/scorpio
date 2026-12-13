import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { summariseUsers, toMillis } from "@/lib/admin/summaries";
import { allAuthUsers } from "@/lib/admin/auth-users";
import { countOpenErrors } from "@/lib/error-reports-server";
import { SUPPORT_TICKETS, serialiseTicket, summariseTickets } from "@/lib/support/tickets";

const latest = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : Math.max(a, b);

/**
 * GET /api/admin/overview : user counts (total, by role, per organization), pending access requests
 * and the ticket summary, read with the Admin SDK so every organization is included.
 */
async function handleOverview(_req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const [auth, usersSnap, orgsSnap, pendingSnap, ticketsSnap, openErrors] = await Promise.all([
      allAuthUsers(),
      adminDb
        .collection("users")
        .select("role", "status", "organizationId", "teacherId", "createdAt", "lastLoginAt")
        .get(),
      adminDb.collection("organizations").select("name", "planId").get(),
      adminDb.collection("accessRequests").where("status", "==", "pending").select().get(),
      adminDb.collection(SUPPORT_TICKETS).orderBy("createdAt", "desc").limit(500).get(),
      countOpenErrors(),
    ]);

    const users = summariseUsers(
      usersSnap.docs.map((d) => {
        const data = d.data();
        const a = auth.get(d.id);
        return {
          id: d.id,
          ...data,
          createdAt: toMillis(data.createdAt) ?? toMillis(a?.createdAt),
          lastLoginAt: latest(toMillis(data.lastLoginAt), toMillis(a?.lastActiveAt)),
        };
      }),
      orgsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    );
    const tickets = summariseTickets(ticketsSnap.docs.map((d) => serialiseTicket(d.id, d.data())));

    return NextResponse.json({
      users,
      pendingAccessRequests: pendingSnap.size,
      tickets,
      openErrors,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return errorResponse(error, "admin/overview", requestId);
  }
}

export const GET = withAuthorizedRequest(handleOverview, { admin: true, rateLimit: "write" });
