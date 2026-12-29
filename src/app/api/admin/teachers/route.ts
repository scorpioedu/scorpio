import { NextRequest, NextResponse } from "next/server";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { errorResponse } from "@/lib/api-errors";
import { allAuthUsers } from "@/lib/admin/auth-users";
import { summariseActivation, toMillis } from "@/lib/admin/summaries";

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isoOf = (v: string | undefined | null) => (v ? new Date(v).toISOString() : null);
const msIso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());
const latest = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : Math.max(a, b);
const tsIso = (v: unknown): string | null => msIso(toMillis(v));

/**
 * GET /api/admin/teachers : every teacher with their network, plan, student count and sign-in times,
 * plus Auth accounts that never finished signup (no users/{uid} profile).
 * GET /api/admin/teachers?email=x : where one person stands (no account / no profile / teacher / student).
 */
async function handleTeachers(req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase();
    if (email) return NextResponse.json(await lookup(email));

    const [auth, usersSnap, orgsSnap, coursesSnap, assignmentsSnap, submissionsSnap] =
      await Promise.all([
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
            "invite",
          )
          .get(),
        adminDb
          .collection("organizations")
          .select("name", "planId", "pilot", "ownerId", "aiBudgetLimit", "aiUsageCurrent")
          .get(),
        // Activation funnel: only the fields it counts, so these stay small reads.
        adminDb.collection("courses").select("teacherId").get(),
        adminDb.collection("assignments").select("teacherId", "courseId", "visibility").get(),
        adminDb.collection("submissions").select("teacherId", "status").get(),
      ]);

    const realUserDocs = usersSnap.docs.filter((d) => d.data().status !== "pending_invite");
    const orgs = new Map(orgsSnap.docs.map((d) => [d.id, d.data()]));
    const studentsByTeacher = new Map<string, number>();
    const profiles = new Set<string>();
    const realStudents: Array<{ teacherId?: unknown }> = [];
    for (const d of realUserDocs) {
      profiles.add(d.id);
      const u = d.data();
      if (u.role === "student") {
        realStudents.push(u);
        if (u.teacherId)
          studentsByTeacher.set(u.teacherId, (studentsByTeacher.get(u.teacherId) ?? 0) + 1);
      }
    }

    const teacherDocs = realUserDocs.filter((d) => d.data().role === "teacher");
    const activation = summariseActivation({
      teacherIds: teacherDocs.map((d) => d.id),
      courses: coursesSnap.docs.map((d) => d.data()),
      assignments: assignmentsSnap.docs.map((d) => d.data()),
      students: realStudents,
      submissions: submissionsSnap.docs.map((d) => d.data()),
    });

    const teachers = teacherDocs
      .map((d) => {
        const u = d.data();
        const org = u.organizationId ? orgs.get(u.organizationId) : undefined;
        const a = auth.get(d.id);
        return {
          uid: d.id,
          name: str(u.displayName) || str(u.name) || a?.name || "",
          email: a?.email || str(u.email) || "",
          avatar: str(u.avatar) || null,
          organizationId: u.organizationId ?? null,
          networkName: org?.name ?? null,
          isOwner: !!org && org.ownerId === d.id,
          planId: org ? (org.planId ?? "free") : null,
          pilotStatus: org?.pilot?.status ?? null,
          aiBudgetLimit: org?.aiBudgetLimit ?? null,
          aiUsageCurrent: org?.aiUsageCurrent ?? null,
          students: studentsByTeacher.get(d.id) ?? 0,
          reached: activation.byTeacher[d.id]?.reached ?? null,
          classes: activation.byTeacher[d.id]?.classes ?? 0,
          assignments: activation.byTeacher[d.id]?.assignments ?? 0,
          submissions: activation.byTeacher[d.id]?.submissions ?? 0,
          inviteCode: u.invite?.code ?? null,
          inviteLabel: u.invite?.label ?? null,
          signedUpAt: msIso(toMillis(u.createdAt) ?? toMillis(a?.createdAt)),
          lastSignInAt: a?.lastSignInAt ?? null,
          lastActiveAt: msIso(latest(toMillis(u.lastLoginAt), toMillis(a?.lastActiveAt))),
          hasAuthAccount: !!a,
          disabled: a?.disabled ?? false,
        };
      })
      .sort((x, y) => {
        if (!x.lastActiveAt && !y.lastActiveAt) return x.name.localeCompare(y.name);
        if (!x.lastActiveAt) return 1;
        if (!y.lastActiveAt) return -1;
        return y.lastActiveAt.localeCompare(x.lastActiveAt);
      });

    const incomplete = [...auth.entries()]
      .filter(([uid]) => !profiles.has(uid))
      .map(([uid, a]) => ({ uid, ...a }))
      .sort((x, y) => {
        if (!x.createdAt && !y.createdAt) return 0;
        if (!x.createdAt) return 1;
        if (!y.createdAt) return -1;
        return y.createdAt.localeCompare(x.createdAt);
      });

    return NextResponse.json({
      teachers,
      incomplete,
      funnel: { teachers: activation.teachers, reached: activation.reached },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return errorResponse(error, "admin/teachers", requestId);
  }
}

async function lookup(email: string) {
  let user;
  try {
    user = await adminAuth.getUserByEmail(email);
  } catch (error) {
    if ((error as { code?: string }).code === "auth/user-not-found") {
      const invites = await adminDb
        .collection("teacherInviteCodes")
        .where("contactEmail", "==", email)
        .get();
      return {
        email,
        status: "no_account" as const,
        invites: invites.docs.map((d) => ({
          code: d.id,
          isUsed: !!d.data().isUsed,
          isPilot: d.data().isPilot === true,
          expiresAt: tsIso(d.data().expiresAt),
        })),
      };
    }
    throw error;
  }
  const meta = {
    uid: user.uid,
    createdAt: isoOf(user.metadata.creationTime),
    lastSignInAt: isoOf(user.metadata.lastSignInTime),
    lastActiveAt: isoOf(user.metadata.lastRefreshTime ?? user.metadata.lastSignInTime),
  };
  const profile = (await adminDb.collection("users").doc(user.uid).get()).data();
  if (!profile || profile.status === "pending_invite")
    return { email, status: "no_profile" as const, ...meta };
  const lastActiveAt = msIso(latest(toMillis(profile.lastLoginAt), toMillis(meta.lastActiveAt)));
  let organizationId: string | null = str(profile.organizationId) || null;
  if (profile.role === "student" && str(profile.teacherId)) {
    const teacher = (await adminDb.collection("users").doc(str(profile.teacherId)).get()).data();
    organizationId = str(teacher?.organizationId) || organizationId;
  }
  if (!organizationId)
    return { email, status: "no_network" as const, role: profile.role, ...meta, lastActiveAt };
  const org = (await adminDb.collection("organizations").doc(organizationId).get()).data();
  return {
    email,
    status: profile.role === "teacher" ? ("teacher" as const) : ("other_role" as const),
    role: profile.role,
    organizationId,
    networkName: org?.name ?? null,
    planId: org?.planId ?? "free",
    pilotStatus: org?.pilot?.status ?? null,
    ...meta,
    lastActiveAt,
  };
}

export const GET = withAuthorizedRequest(handleTeachers, { admin: true, rateLimit: "write" });
