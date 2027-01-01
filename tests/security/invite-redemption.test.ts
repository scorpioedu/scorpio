import { NextRequest } from "next/server";
import { deleteApp, getApps } from "firebase-admin/app";

// Exercise the actual routes and Firestore transactions with only Auth and delivery simulated.
const mockVerified = new Set<string>();
const mockCodes = new Map<string, string>();
const emailFor = (uid: string) => uid + "@school.test";

jest.mock("../../src/lib/firebase-admin", () => {
  const { emulatorAdmin } = jest.requireActual<typeof import("./emulator-admin")>("./emulator-admin");
  return {
    ...emulatorAdmin(),
    adminAuth: {
      verifyIdToken: async (uid: string) => ({
        uid,
        email: emailFor(uid),
        email_verified: mockVerified.has(uid),
      }),
      getUser: async (uid: string) => ({
        email: uid === "linked-changed" ? "new@school.test" : emailFor(uid),
      }),
      updateUser: async (uid: string) => {
        mockVerified.add(uid);
        return { email: emailFor(uid), emailVerified: true };
      },
    },
  };
});

jest.mock("../../src/lib/email-code-mail", () => ({
  sendCodeEmail: async (to: string, code: string) => mockCodes.set(to, code),
}));

import { adminDb } from "../../src/lib/firebase-admin";
import { POST as start } from "../../src/app/api/auth/email-code/route";
import { POST as finish } from "../../src/app/api/auth/email-code/verify/route";
import { POST as register } from "../../src/app/api/auth/register/route";

const request = (uid: string, body: unknown) =>
  new NextRequest("http://localhost/api/auth", {
    method: "POST",
    headers: { Authorization: "Bearer " + uid },
    body: JSON.stringify(body),
  });
const details = (code: string) => ({ role: "teacher", name: "Test Teacher", code });
const profile = (uid: string) => adminDb.doc("users/" + uid);
const verify = (uid: string) => finish(request(uid, { otp: mockCodes.get(emailFor(uid)) }));

async function linkedInvite(uid: string) {
  const review = adminDb.collection("accessRequests").doc();
  const code = review.id.toUpperCase();
  const invite = adminDb.collection("teacherInviteCodes").doc(code);
  await review.set({ email: emailFor(uid), status: "approved", generatedCode: code });
  await invite.set({
    requestId: review.id,
    expiresAt: new Date(Date.now() + 600_000),
    isUsed: false,
    warmUpSlug: "torque-angle",
    referredBy: "linked-referrer",
    isPilot: true,
    pilot: { budgetCents: 1000, cohort: "linked" },
  });
  return { review, code, invite };
}

afterAll(async () => {
  await Promise.all(getApps().map(deleteApp));
});

test("a forwarded code grants nothing, then the approved mailbox can finish with OTP exactly once", async () => {
  const uid = "linked-owner";
  const outsider = "linked-outsider";
  const { review, code, invite } = await linkedInvite(uid);
  const body = { ...details(code), email: emailFor(uid), email_verified: true };

  expect((await register(request(outsider, body))).status).toBe(403);
  expect((await start(request(outsider, body))).status).toBe(200);
  const forwarded = await verify(outsider);
  expect(forwarded.status).toBe(400);
  expect(await forwarded.json()).toEqual({ error: "Invalid or expired invite code" });
  expect((await profile(outsider).get()).exists).toBe(false);
  expect((await adminDb.collection("organizations").where("ownerId", "==", outsider).get()).empty).toBe(true);
  expect((await review.get()).get("redeemedAt")).toBeUndefined();
  expect((await invite.get()).get("isUsed")).toBe(false);

  expect((await start(request(uid, details(code)))).status).toBe(200);
  expect((await profile(uid).get()).exists).toBe(false);
  expect((await verify(uid)).status).toBe(200);
  expect((await verify(uid)).status).toBe(400);
  const user = (await profile(uid).get()).data()!;
  expect(user).toMatchObject({
    role: "teacher",
    warmUpSlug: "torque-angle",
    invite: { code, referredBy: "linked-referrer" },
  });
  const org = adminDb.collection("organizations").doc(user.organizationId);
  expect((await org.get()).data()).toMatchObject({ planId: "pilot", aiBonusCents: 1000 });
  expect((await org.collection("credit_ledger").get()).size).toBe(1);
  expect((await invite.get()).data()).toMatchObject({ isUsed: true, usedBy: uid });
  expect((await review.get()).get("redeemedAt").toMillis()).toBeGreaterThan(0);
});

test("a stale OTP cannot verify a changed Firebase address or consume an invitation", async () => {
  const uid = "linked-changed";
  const { code, invite } = await linkedInvite(uid);
  expect((await start(request(uid, details(code)))).status).toBe(200);
  expect((await verify(uid)).status).toBe(403);
  expect(mockVerified.has(uid)).toBe(false);
  expect((await profile(uid).get()).exists).toBe(false);
  expect((await invite.get()).get("isUsed")).toBe(false);
});

test("redeeming rechecks approval after OTP issuance, even if the old invite still looks open", async () => {
  const uid = "linked-stale";
  const { review, code, invite } = await linkedInvite(uid);
  expect((await start(request(uid, details(code)))).status).toBe(200);
  await review.update({ generatedCode: "REPLACEMENT" });
  expect((await verify(uid)).status).toBe(400);
  expect((await invite.get()).get("isUsed")).toBe(false);
  expect((await review.get()).get("redeemedAt")).toBeUndefined();
  expect((await profile(uid).get()).exists).toBe(false);
});

test("concurrent verified signup routes can consume only one invite and fund only one pilot", async () => {
  const uid = "linked-concurrent";
  mockVerified.add(uid);
  const { review, code, invite } = await linkedInvite(uid);
  const results = await Promise.all([
    register(request(uid, details(code))),
    start(request(uid, details(code))),
  ]);
  expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
  expect(mockCodes.has(emailFor(uid))).toBe(false);
  const orgs = await adminDb.collection("organizations").where("ownerId", "==", uid).get();
  expect(orgs.size).toBe(1);
  expect((await orgs.docs[0].ref.collection("credit_ledger").get()).size).toBe(1);
  expect((await review.get()).get("redeemedAt").toMillis()).toBeGreaterThan(0);
  expect((await invite.get()).get("isUsed")).toBe(true);
});
