import { readActionRequest } from "@/lib/action-request";
import { NextRequest, NextResponse } from "next/server";
import { pilotInviteFields } from "@/lib/organization-defaults";
import { adminDb, adminFieldWithValue as FieldValue } from "@/lib/firebase-admin";
import { warmUpIntent } from "@/lib/warm-up-intent";
import { randomBytes } from "crypto";
import { requestProgress, linkedUnused } from "@/lib/admin/request-progress";
import { teacherEvidence } from "@/lib/teacher-evidence";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { enforceRateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { normalizeReferralCode, resolveReferrer } from "@/lib/referral";
import { parseJsonBody, parseValue, type FieldIssue } from "@/lib/api-schema";
import {
  requestAccessAction,
  requestAccessReviewBody,
  requestAccessReissueBody,
  requestAccessSubmitBody,
} from "@/lib/schemas/api-bodies";

function generateCode(): string {
  const segment = () => randomBytes(2).toString("hex").toUpperCase();
  return `SCORP-${segment()}-${segment()}`;
}

async function handleRequestAccess(req: NextRequest, context?: AuthorizedContext) {
  try {
    const envelope = await parseJsonBody(req, z.record(z.string(), z.unknown()));
    if (!envelope.ok) return envelope.response;
    const raw = envelope.data;
    const action = raw.action;
    if (action !== undefined && !requestAccessAction.safeParse(action).success) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    // Note: adminDb is a Proxy — getApp() is called lazily on first property access.
    // Any Firebase Admin init errors will be caught by the outer try/catch below.

    // ─── LIST (admin only) ────────────────────────────────────────────────────
    if (action === "list") {
      // Every pending request, then the newest 200 of any status, so a busy week can never push
      // an unreviewed request off the page. Pending is filtered without orderBy (no index needed).
      const [pendingSnap, recentSnap] = await Promise.all([
        adminDb.collection("accessRequests").where("status", "==", "pending").limit(1000).get(),
        adminDb.collection("accessRequests").orderBy("createdAt", "desc").limit(200).get(),
      ]);
      const seen = new Set<string>();
      const docs = [...pendingSnap.docs, ...recentSnap.docs]
        .filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)))
        .sort(
          (a, b) =>
            (b.data().createdAt?.toMillis?.() ?? 0) - (a.data().createdAt?.toMillis?.() ?? 0),
        );

      const referrerIds = [
        ...new Set(
          docs
            .map((d) => d.data().referredBy)
            .filter((v): v is string => typeof v === "string" && !!v),
        ),
      ];
      const referrerNames = new Map<string, string>();
      if (referrerIds.length) {
        const refs = referrerIds.map((uid) => adminDb.collection("users").doc(uid));
        for (const u of await adminDb.getAll(...refs)) {
          const n = u.data()?.displayName;
          referrerNames.set(u.id, typeof n === "string" && n ? n : "a teacher");
        }
      }

      const progress = await requestProgress(docs, raw.includeAssignments === true);
      const requests = docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...progress(d.id, data),
          name: data.name,
          email: data.email,
          institution: data.institution,
          role: data.role,
          message: data.message ?? null,
          warmUpSlug: warmUpIntent(data.warmUpSlug)?.slug,
          courses: Array.isArray(data.courses) ? data.courses : [],
          pilotInterest: data.pilotInterest === true,
          status: data.status,
          createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
          reviewedAt: data.reviewedAt?.toDate?.()?.toISOString() ?? null,
          generatedCode: data.generatedCode ?? null,
          // Set by the onAccessRequestApproved function once the code has been emailed.
          approvalEmailSentAt: data.reissuedAt
            ? null
            : (data.approvalEmailSentAt?.toDate?.()?.toISOString() ?? null),
          referredByName: data.referredBy ? (referrerNames.get(data.referredBy) ?? null) : null,
        };
      });

      return NextResponse.json({ requests });
    }

    // Only this authenticated handler makes decisions. Evidence cannot grant a code or a pilot.
    if (action === "approve" || action === "reject" || action === "reissue") {
      if (!context?.caller.uid)
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
      const reviewer = context.caller.uid;
      const message = (fields: FieldIssue[]) =>
        fields.some((f) => f.path === "id")
          ? "Missing request id"
          : "Check the review details and provide a reason.";
      const parsed =
        action === "reissue"
          ? parseValue(raw, requestAccessReissueBody, message)
          : parseValue(raw, requestAccessReviewBody, message);
      if (!parsed.ok) return parsed.response;
      const review = parsed.data;
      const { id, reason } = review;
      const requestRef = adminDb.collection("accessRequests").doc(id);
      const outcome = await adminDb.runTransaction(async (tx) => {
        const data = (await tx.get(requestRef)).data();
        if (!data) return { status: 404, error: "Request not found" } as const;
        const timestamp = FieldValue.serverTimestamp();
        const codes = adminDb.collection("teacherInviteCodes");
        const expiresAt = new Date(Date.now() + 60 * 86400000);
        if ("expectedCode" in review) {
          if (
            data.status !== "approved" ||
            data.redeemedAt ||
            data.generatedCode !== review.expectedCode
          )
            return { status: 409, error: "This invite has changed. Refresh the queue." } as const;
          const previous = codes.doc(review.expectedCode);
          const old = (await tx.get(previous)).data();
          if (!old || !linkedUnused(old, id))
            return {
              status: 409,
              error: "Only unused request invitations can be replaced.",
            } as const;
          const replacement = codes.doc(generateCode());
          tx.create(replacement, {
            code: replacement.id,
            requestId: id,
            label: old.label ?? null,
            organizationId: null,
            createdAt: timestamp,
            expiresAt,
            isUsed: false,
            usedAt: null,
            usedBy: null,
            usedByEmail: null,
            ...(old.warmUpSlug ? { warmUpSlug: old.warmUpSlug } : {}),
            ...(old.referredBy ? { referredBy: old.referredBy } : {}),
            ...(old.isPilot === true && old.pilot ? { isPilot: true, pilot: old.pilot } : {}),
          });
          tx.update(previous, { expiresAt: timestamp, revokedAt: timestamp });
          // This is a deliberate manual replacement, not a second approval or an email retry.
          tx.update(requestRef, {
            email: review.email,
            generatedCode: replacement.id,
            reissuedAt: timestamp,
            reissuedBy: reviewer,
            reissueReason: reason,
          });
          return { status: 200, code: replacement.id } as const;
        }

        if (data.status !== "pending")
          return { status: 409, error: "Request is not pending" } as const;
        const observation = review.observation;
        const decision = {
          reviewedAt: timestamp,
          reviewedBy: reviewer,
          reviewReason: reason,
          ...(review.reviewSeconds !== undefined ? { reviewSeconds: review.reviewSeconds } : {}),
          ...(observation
            ? {
                evidenceCheckedAt: observation.checkedAt,
                reviewOutcome: teacherEvidence(
                  {
                    name: data.name,
                    email: data.email,
                    institution: data.institution,
                    role: data.role,
                  },
                  observation,
                ).outcome,
              }
            : {}),
        };
        if (action === "reject") {
          tx.update(requestRef, { ...decision, status: "rejected" });
          return { status: 200 } as const;
        }
        const codeRef = codes.doc(generateCode());
        const code = codeRef.id;
        const intent = warmUpIntent(data.warmUpSlug);
        tx.create(codeRef, {
          code,
          label: `${data.name} — ${data.institution}`,
          organizationId: null,
          createdAt: timestamp,
          expiresAt,
          isUsed: false,
          usedAt: null,
          usedBy: null,
          usedByEmail: null,
          requestId: id,
          ...(intent ? { warmUpSlug: intent.slug } : {}),
          ...(data.referredBy ? { referredBy: data.referredBy } : {}),
          ...(review.pilot ? pilotInviteFields() : {}),
        });
        tx.update(requestRef, { ...decision, status: "approved", generatedCode: code });
        return { status: 200, code } as const;
      });
      if ("error" in outcome)
        return NextResponse.json({ error: outcome.error }, { status: outcome.status });
      return NextResponse.json({
        success: true,
        ...("code" in outcome ? { code: outcome.code } : {}),
      });
    }

    // ─── SUBMIT (public — called from /request-access page) ──────────────────
    const submission = parseValue(raw, requestAccessSubmitBody, "Missing required fields.");
    if (!submission.ok) return submission.response;
    const { name, email, institution, role, message, ref, courses, pilotInterest } =
      submission.data;
    const intent = warmUpIntent(submission.data.warmUpSlug);
    const cleanCourses = [...new Set((courses ?? []).map((c) => c.trim()).filter(Boolean))];

    if (!name?.trim() || !email?.trim() || !institution?.trim() || !role?.trim()) {
      return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
    }

    // Unknown codes and a teacher referring their own address are ignored rather than rejected.
    const referrer = ref ? await resolveReferrer(ref) : null;
    const referredBy =
      referrer && referrer.email !== email.trim().toLowerCase() ? referrer.uid : null;

    // Duplicate check and insert share one transaction so double-clicks cannot create two pending rows (G-009).
    const created = await adminDb.runTransaction(async (tx: FirebaseFirestore.Transaction) => {
      const existingSnapshot = await tx.get(
        adminDb
          .collection("accessRequests")
          .where("email", "==", email.trim().toLowerCase())
          .where("status", "==", "pending")
          .limit(1),
      );
      if (!existingSnapshot.empty) return false;
      tx.set(adminDb.collection("accessRequests").doc(), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        institution: institution.trim(),
        role: role.trim(),
        message: message?.trim() || null,
        ...(intent ? { warmUpSlug: intent.slug } : {}),
        ...(cleanCourses.length ? { courses: cleanCourses } : {}),
        ...(pilotInterest ? { pilotInterest: true } : {}),
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
        reviewedAt: null,
        generatedCode: null,
        ...(referredBy ? { referralCode: normalizeReferralCode(ref), referredBy } : {}),
      });
      return true;
    });
    if (!created) {
      return NextResponse.json(
        { error: "A pending request already exists for this email. We'll be in touch soon." },
        { status: 409 },
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    console.error("[request-access] Operation failed");
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}

// Every recognized action needs the admin claim. Only submissions omit the action.
const adminRequestAccess = withAuthorizedRequest(handleRequestAccess, {
  admin: true,
  rateLimit: "write",
});

export async function POST(incoming: NextRequest) {
  const { action, req } = await readActionRequest(incoming);
  if (requestAccessAction.safeParse(action).success) return adminRequestAccess(req);
  // The public actions are unauthenticated, so they are keyed by the trusted client IP (RT-11).
  const limited = await enforceRateLimit(req, "requestAccess");
  if (limited) return limited;
  return handleRequestAccess(req);
}
