import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth-verify";
import { enforceRateLimit } from "@/lib/rate-limit";
import { adminDb } from "@/lib/firebase-admin";
import { checkSignupCode, createProfile } from "@/lib/signup-profile";
import {
  clearCode,
  issueCode,
  joinsClassWithoutCode,
  pendingSignup,
  revokeCode,
} from "@/lib/email-code";
import { sendCodeEmail } from "@/lib/email-code-mail";
import { errorResponse } from "@/lib/api-errors";
import { ClientError } from "@/lib/client-error";
import { parseJsonBody } from "@/lib/api-schema";
import { emailCodeBody, registerBody } from "@/lib/schemas/api-bodies";

/** Starts, resumes or resends sign-up verification. An address that is already verified signs up at once. */
export async function POST(req: NextRequest) {
  const caller = await authenticateRequest(req);
  if (!caller) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const limited =
    (await enforceRateLimit(req, "emailCodeSend", caller.uid)) ??
    (await enforceRateLimit(req, "emailCodeIp"));
  if (limited) return limited;
  try {
    const parsed = await parseJsonBody(req, emailCodeBody, { message: "Invalid profile" });
    if (!parsed.ok) return parsed.response;
    const { email } = caller;
    if (!email) throw new ClientError("This account has no email address");
    if ((await adminDb.collection("users").doc(caller.uid).get()).exists)
      throw new ClientError("Profile already exists; sign in instead");

    const { resend = false, ...fields } = parsed.data;
    const given = registerBody.safeParse(fields);
    if (!given.success && Object.keys(fields).length) throw new ClientError("Invalid profile");
    const details = given.success ? given.data : await pendingSignup(caller.uid);
    if (!details)
      return NextResponse.json(
        { error: "Fill in the sign-up form again to finish your account.", needsDetails: true },
        { status: 409 },
      );
    const pending = { role: details.role, name: details.name, code: details.code ?? null };
    await checkSignupCode(pending);

    // The address stays unverified for a class-code join (emailVerified is not set).
    if (caller.email_verified === true || joinsClassWithoutCode(email, pending)) {
      await createProfile(caller, pending);
      await clearCode(caller.uid);
      return NextResponse.json({ status: "registered", role: pending.role });
    }

    const { code, resendInSeconds } = await issueCode(caller.uid, email, pending, resend);
    if (code) {
      try {
        await sendCodeEmail(email, code);
      } catch (error) {
        await revokeCode(caller.uid);
        console.error("[email-code] send failed:", error instanceof Error ? error.message : error);
        throw new ClientError("We couldn't send the code. Try again in a minute.", 502);
      }
    }
    return NextResponse.json({ status: "sent", email, resendInSeconds });
  } catch (error) {
    return errorResponse(error, "email-code");
  }
}
