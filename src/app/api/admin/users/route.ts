import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { allAuthUsers } from "@/lib/admin/auth-users";
import { buildDirectory } from "@/lib/admin/directory";

/**
 * GET /api/admin/users : everyone with a Scorpio account (teachers, students, and Auth accounts that
 * never finished signup), with their network, teacher, join date and last activity. Read only.
 */
async function handleUsers(_req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const [auth, usersSnap, orgsSnap] = await Promise.all([
      allAuthUsers(),
      adminDb
        .collection("users")
        .select(
          "role",
          "status",
          "organizationId",
          "teacherId",
          "displayName",
          "name",
          "email",
          "avatar",
          "createdAt",
          "lastLoginAt",
        )
        .get(),
      adminDb.collection("organizations").select("name").get(),
    ]);
    const users = buildDirectory(
      usersSnap.docs.map((d) => ({ ...d.data(), id: d.id })),
      orgsSnap.docs.map((d) => ({ ...d.data(), id: d.id })),
      auth,
    );
    return NextResponse.json({ users, generatedAt: new Date().toISOString() });
  } catch (error) {
    return errorResponse(error, "admin/users", requestId);
  }
}

export const GET = withAuthorizedRequest(handleUsers, { admin: true, rateLimit: "write" });
