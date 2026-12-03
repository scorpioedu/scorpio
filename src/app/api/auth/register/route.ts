import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth-verify";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createProfile } from "@/lib/signup-profile";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { registerBody } from "@/lib/schemas/api-bodies";

export async function POST(req: NextRequest) {
  const caller = await authenticateRequest(req);
  if (!caller) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const limited = await enforceRateLimit(req, "register", caller.uid);
  if (limited) return limited;
  try {
    const parsed = await parseJsonBody(req, registerBody, { message: "Invalid profile" });
    if (!parsed.ok) return parsed.response;
    // Sign-up goes through /api/auth/email-code; no profile exists for an unproven address.
    if (caller.email_verified !== true)
      return NextResponse.json({ error: "Verify your email first" }, { status: 403 });
    await createProfile(caller, parsed.data);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "register");
  }
}
