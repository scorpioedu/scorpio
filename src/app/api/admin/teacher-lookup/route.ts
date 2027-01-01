import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { adminDb } from "@/lib/firebase-admin";
import { DEFAULT_EMULATOR_PROJECT_ID } from "@/lib/firebase-emulator";
import { runTeacherLookup, type LookupResult } from "@/lib/teacher-lookup";

const lookupBody = z.strictObject({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/),
  refresh: z.boolean(),
});
const field = z.string().trim().min(1).max(500);
// Select only these fields from the stored request. Never forward email, notes or the review.
const applicant = z.object({ name: field, institution: field, role: field });

const localHost = /^(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}$/;
function enabled() {
  return (
    process.env.NEXT_PUBLIC_TEACHER_LOOKUP === "mock" &&
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === DEFAULT_EMULATOR_PROJECT_ID &&
    process.env.FIREBASE_PROJECT_ID === DEFAULT_EMULATOR_PROJECT_ID &&
    localHost.test(process.env.FIRESTORE_EMULATOR_HOST ?? "") &&
    localHost.test(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "")
  );
}

// Mock runs only. This cache and duplicate suppression are local to one server process.
type Check = LookupResult & { checkedAt: string };
const checks = new Map<string, Check>();
const pending = new Map<string, Promise<Check>>();
const maxEntries = 100;
const ttlMs = 5 * 60_000;

async function lookup(key: string, input: z.infer<typeof applicant>, refresh: boolean) {
  const running = pending.get(key);
  if (running) return { ...(await running), cached: true };

  const previous = checks.get(key);
  if (!refresh && previous && Date.now() - Date.parse(previous.checkedAt) < ttlMs) {
    return { ...previous, cached: true };
  }

  if (pending.size >= maxEntries) throw new Error("Lookup queue full");
  checks.delete(key);
  const task = runTeacherLookup(input).then((result) => ({
    ...result,
    checkedAt: new Date().toISOString(),
  }));
  pending.set(key, task);
  try {
    const result = await task;
    if (checks.size >= maxEntries) checks.delete(checks.keys().next().value!);
    checks.set(key, result);
    return { ...result, cached: false };
  } finally {
    pending.delete(key);
  }
}

async function handleLookup(_req: NextRequest, { body }: AuthorizedContext) {
  const parsed = lookupBody.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { requestId, refresh } = parsed.data;

  // Re-read even on a cache hit. Reviewed requests cannot be checked again.
  const snap = await adminDb.collection("accessRequests").doc(requestId).get();
  const record = snap.data();
  if (!record || !snap.updateTime) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  const input = applicant.safeParse(record);
  if (record.status !== "pending" || !input.success) {
    return NextResponse.json({ error: "Request unavailable for lookup" }, { status: 409 });
  }

  const key = `${requestId}:${snap.updateTime.seconds}:${snap.updateTime.nanoseconds}`;
  try {
    const result = await lookup(key, input.data, refresh);
    return NextResponse.json(
      { ...result, mode: "mock" },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Mock verification unavailable" }, { status: 503 });
  }
}

const authorizedLookup = withAuthorizedRequest(handleLookup, { admin: true, rateLimit: "write" });

export async function POST(req: NextRequest) {
  if (!enabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return authorizedLookup(req);
}
