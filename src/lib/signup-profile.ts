import { PAPER_JOIN_MESSAGE } from "@/lib/class-mode";
import { adminDb, type firestore } from "@/lib/firebase-admin";
import { findClassByCode } from "@/lib/class-enrollment";
import {
  newOrganizationDefaults,
  pilotOrganizationFields,
  DEFAULT_PILOT_BUDGET_CENTS,
  type PilotGrant,
} from "@/lib/organization-defaults";
import { warmUpIntent } from "@/lib/warm-up-intent";
import { ClientError } from "@/lib/client-error";

/** What someone asked to sign up as. The email and uid always come from their verified token. */
export interface SignupDetails {
  role: "teacher" | "student";
  name: string;
  code?: string | null;
}

const INVALID_INVITE = "Invalid or expired invite code";
const UNKNOWN_CLASS =
  "That class code doesn't match a class. Check it with your teacher, or clear the field and join from Home later.";

function normalizeSignupCode(code: string | null | undefined) {
  const normalized = code?.trim() ?? "";
  if (normalized.includes("/") || normalized.length > 128) throw new ClientError("Invalid code");
  return normalized;
}

function inviteDoc(code: string) {
  return adminDb.collection("teacherInviteCodes").doc(code.toUpperCase());
}

function isOpenInvite(
  invite: firestore.DocumentData | undefined,
): invite is firestore.DocumentData {
  return (
    !!invite && !invite.isUsed && !invite.revokedAt && invite.expiresAt?.toDate?.() > new Date()
  );
}

/** Rejects a bad invite or class code before an email is spent on it. createProfile checks again. */
export async function checkSignupCode({ role, code }: SignupDetails) {
  const normalized = normalizeSignupCode(code);
  if (role === "teacher") {
    if (!normalized) throw new ClientError("A teacher invite code is required");
    if (!isOpenInvite((await inviteDoc(normalized).get()).data()))
      throw new ClientError(INVALID_INVITE);
  } else if (normalized) {
    const course = await findClassByCode(normalized);
    if (!course) throw new ClientError(UNKNOWN_CLASS);
    if (course.onPaper) throw new ClientError(PAPER_JOIN_MESSAGE);
  }
}

/** Only a verified Auth token or the server's email-code verifier may supply this identity. */
export async function createProfile(
  caller: { uid: string; email?: string; email_verified?: boolean },
  { role, name, code }: SignupDetails,
) {
  const userRef = adminDb.collection("users").doc(caller.uid);
  const normalizedCode = normalizeSignupCode(code);
  const newOrg = adminDb.collection("organizations").doc();
  await adminDb.runTransaction(async (tx) => {
    const existing = await tx.get(userRef);
    if (existing.exists) throw new ClientError("Profile already exists; sign in instead");
    const course =
      role === "student" && normalizedCode ? await findClassByCode(normalizedCode, tx) : null;
    if (role === "student" && normalizedCode && !course) throw new ClientError(UNKNOWN_CLASS);
    if (course?.onPaper) throw new ClientError(PAPER_JOIN_MESSAGE);
    let orgId: string | null = course?.organizationId ?? null;
    let inviteRef;
    let requestRef;
    let warmUpSlug: string | undefined;
    let attribution: Record<string, unknown> | null = null;
    let pilotGrant: PilotGrant | null = null;
    if (role === "teacher") {
      if (!normalizedCode) throw new ClientError("A teacher invite code is required");
      inviteRef = inviteDoc(normalizedCode);
      const invite = (await tx.get(inviteRef)).data();
      if (!isOpenInvite(invite)) throw new ClientError(INVALID_INVITE);
      const email = caller.email?.trim().toLowerCase();
      if (!email || caller.email_verified !== true)
        throw new ClientError("Verify your email first", 403);

      // Generic and colleague invites have no requestId. A broken link must never
      // downgrade a reviewed invite into one that anyone with the code can use.
      if ("requestId" in invite) {
        const id = invite.requestId;
        if (typeof id !== "string" || !id.trim() || id.includes("/"))
          throw new ClientError(INVALID_INVITE);
        requestRef = adminDb.collection("accessRequests").doc(id);
        const request = (await tx.get(requestRef)).data();
        // Match exactly as submitted. No plus-address, domain or alias guessing.
        if (
          request?.status !== "approved" ||
          request.generatedCode !== inviteRef.id ||
          request.redeemedAt != null ||
          typeof request.email !== "string" ||
          request.email.trim().toLowerCase() !== email
        )
          throw new ClientError(INVALID_INVITE);
      }
      orgId = invite.organizationId || newOrg.id;
      warmUpSlug = warmUpIntent(invite.warmUpSlug)?.slug;
      // A pilot invite makes the teacher's new network a pilot from the start (admin "Create pilot invite").
      if (!invite.organizationId && invite.isPilot === true && invite.pilot)
        pilotGrant = invite.pilot as PilotGrant;
      // Server-managed: which outreach email/campaign this teacher came from. Clients cannot write it (firestore.rules).
      attribution = {
        code: inviteRef.id,
        contactEmail: invite.contactEmail ?? null,
        label: invite.label ?? null,
        redeemedAt: new Date(),
        // Who referred this teacher: an approved access request's referrer, else the owner who made a
        // network colleague code. Admin pilot codes also carry createdBy, so it counts only with a network.
        referredBy: invite.referredBy ?? (invite.organizationId ? invite.createdBy : null) ?? null,
      };
      if (
        invite.organizationId &&
        !(await tx.get(adminDb.collection("organizations").doc(invite.organizationId))).exists
      )
        throw new ClientError("Network no longer exists");
      if (
        invite.organizationId &&
        (
          await tx.get(
            adminDb
              .collection("users")
              .where("organizationId", "==", invite.organizationId)
              .where("role", "==", "teacher")
              .limit(50),
          )
        ).size >= 50
      )
        throw new ClientError("Network teacher capacity reached");
    }
    const data = {
      uid: caller.uid,
      email: caller.email || "",
      displayName: name.trim(),
      role,
      organizationId: orgId,
      teacherId: course?.teacherId ?? null,
      courseId: course?.courseId ?? null,
      ...(course ? { joinedClassAt: new Date() } : {}),
      createdAt: new Date(),
      lastLoginAt: new Date(),
      ...(attribution ? { invite: attribution } : {}),
      ...(warmUpSlug ? { warmUpSlug } : {}),
    };
    if (role === "teacher" && orgId === newOrg.id)
      tx.set(newOrg, {
        id: orgId,
        name: `${name.trim()}'s Network`,
        ownerId: caller.uid,
        ownerEmail: caller.email || "",
        ...newOrganizationDefaults("register"),
        ...(pilotGrant ? pilotOrganizationFields(pilotGrant, "invite") : {}),
        createdAt: new Date(),
      });
    if (role === "teacher" && orgId === newOrg.id && pilotGrant) {
      // Pilot AI arrives as bonus credit (set on the new network above); record it in the ledger.
      const cents = pilotGrant.budgetCents ?? DEFAULT_PILOT_BUDGET_CENTS;
      tx.create(newOrg.collection("credit_ledger").doc(), {
        kind: "admin",
        bucket: "bonus",
        cents,
        reason: "Pilot AI credit",
        externalId: null,
        actorUid: null,
        meta: { source: "pilot-invite" },
        createdAt: new Date(),
      });
    }
    if (requestRef) tx.update(requestRef, { redeemedAt: new Date() });
    if (inviteRef)
      tx.update(inviteRef, {
        isUsed: true,
        usedAt: new Date(),
        usedBy: caller.uid,
        usedByEmail: caller.email || "",
      });
    tx.set(userRef, data);
    tx.set(adminDb.collection(role === "teacher" ? "teachers" : "students").doc(caller.uid), {
      ...data,
      name: data.displayName,
    });
  });
}
