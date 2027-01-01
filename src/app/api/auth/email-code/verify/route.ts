import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth-verify";
import { enforceRateLimit } from "@/lib/rate-limit";
import { adminAuth } from "@/lib/firebase-admin";
import { createProfile } from "@/lib/signup-profile";
import { clearCode, redeemCode } from "@/lib/email-code";
import { errorResponse } from "@/lib/api-errors";
import { ClientError } from "@/lib/client-error";
import { parseJsonBody } from "@/lib/api-schema";
import { emailCodeVerifyBody } from "@/lib/schemas/api-bodies";

/** Checks the emailed code, marks the address verified and only then creates the profile. */
export async function POST(req: NextRequest) {
  const caller = await authenticateRequest(req);
  if (!caller) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const limited = await enforceRateLimit(req, "emailCodeVerify", caller.uid);
  if (limited) return limited;
  try {
    const parsed = await parseJsonBody(req, emailCodeVerifyBody, {
      message: "Enter the 6-digit code",
    });
    if (!parsed.ok) return parsed.response;
    if (!caller.email) throw new ClientError("This account has no email address");
    const pending = await redeemCode(caller.uid, caller.email, parsed.data.otp);
    // The token predates this OTP. Check the current teacher address before
    // marking it verified, then use the server's result for invite redemption.
    if (pending.role === "teacher" && (await adminAuth.getUser(caller.uid)).email !== caller.email)
      throw new ClientError("Your email changed. Sign in and verify it again.", 403);
    const account = await adminAuth.updateUser(caller.uid, { emailVerified: true });
    if (!account.emailVerified || account.email !== caller.email)
      throw new ClientError("Your email changed. Sign in and verify it again.", 403);
    // If this fails (say the invite was used meanwhile) the address stays verified and the stored
    // details stay, so submitting the form again signs up without another code.
    await createProfile({ uid: caller.uid, email: account.email, email_verified: true }, pending);
    await clearCode(caller.uid);
    return NextResponse.json({ status: "registered", role: pending.role });
  } catch (error) {
    return errorResponse(error, "email-code/verify");
  }
}
