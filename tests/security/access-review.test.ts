import { NextRequest } from "next/server";
import { deleteApp, getApps } from "firebase-admin/app";

jest.mock("../../src/lib/firebase-admin", () => {
  const { emulatorAdmin } =
    jest.requireActual<typeof import("./emulator-admin")>("./emulator-admin");
  return {
    ...emulatorAdmin(),
    adminAuth: {
      verifyIdToken: async (uid: string) => ({
        uid,
        admin: uid.startsWith("reviewer-"),
        email: uid + "@school.test",
        email_verified: true,
      }),
    },
  };
});

jest.mock("../../functions/src/lib/admin", () => ({
  getFirestore: () =>
    jest.requireActual<typeof import("./emulator-admin")>("./emulator-admin").emulatorAdmin()
      .adminDb,
}));
jest.mock("../../functions/src/lib/email", () => ({
  SES_SECRETS: [],
  sesCredentials: () => ({}),
  sendEmail: jest.fn(async () => true),
}));
import { sendEmail } from "../../functions/src/lib/email";
import {
  onAccessRequestApproved,
  onAccessRequestCreated,
} from "../../functions/src/teacher-emails";
import { adminDb } from "../../src/lib/firebase-admin";
import { POST } from "../../src/app/api/auth/request-access/route";
import { POST as register } from "../../src/app/api/auth/register/route";

const send = (body: unknown, uid: string) =>
  new NextRequest("http://localhost/api/auth/request-access", {
    method: "POST",
    headers: uid ? { Authorization: "Bearer " + uid } : {},
    body: JSON.stringify(body),
  });
const review = (body: unknown, uid = "reviewer-one") => POST(send(body, uid));
const details = {
  name: "Example Teacher",
  email: "review-applicant@school.test",
  role: "high_school_teacher",
  institution: "Example School",
  pilotInterest: true,
};
const reason = "Checked directly with the school";
const requests = adminDb.collection("accessRequests");
const codes = adminDb.collection("teacherInviteCodes");
const pending = () =>
  requests.add({
    ...details,
    createdAt: new Date(),
    status: "pending",
    warmUpSlug: "torque-angle",
    referredBy: "ref-example",
  });
afterAll(async () => {
  await Promise.all(getApps().map(deleteApp));
});

test("a public submission cannot supply an approval, identity or evidence", async () => {
  const email = "manual-only@school.test";
  expect(
    (
      await review(
        {
          ...details,
          email,
          status: "approved",
          reviewedBy: "spoof",
          reviewOutcome: "match",
          pilot: true,
          generatedCode: "FORGED",
        },
        "",
      )
    ).status,
  ).toBe(200);
  const doc = (await requests.where("email", "==", email).get()).docs[0];
  expect(doc.data()).toMatchObject({ status: "pending", generatedCode: null });
  expect(doc.data().reviewedBy).toBeUndefined();
  expect(doc.data().reviewOutcome).toBeUndefined();
  const decision = { action: "reject", id: doc.id, reason };
  expect((await review(decision, "")).status).toBe(401);
  expect((await review(decision, "non-admin")).status).toBe(403);
  expect((await review({ ...decision, reason: "  " })).status).toBe(400);
  expect((await review({ ...decision, reviewedBy: "spoof" })).status).toBe(200);
  expect((await doc.ref.get()).data()).toMatchObject({
    status: "rejected",
    reviewReason: reason,
    reviewedBy: "reviewer-one",
  });
  expect((await codes.where("requestId", "==", doc.id).get()).empty).toBe(true);
});

test.each(["reject", "approve"])(
  "concurrent approval and %s commit exactly one decision",
  async (action) => {
    const doc = await pending();
    const decision = { action: "approve", id: doc.id, reason, reviewSeconds: 22 };
    const responses = await Promise.all([
      review(decision),
      review({ ...decision, action }, "reviewer-two"),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    const data = (await doc.get()).data()!;
    expect(data.reviewedAt).toBeTruthy();
    expect(data.reviewSeconds).toBe(22);
    const invites = await codes.where("requestId", "==", doc.id).get();
    expect(invites.size).toBe(data.status === "approved" ? 1 : 0);
    expect(invites.docs[0]?.data().isPilot).toBeUndefined();
  },
);

test("a single reissue preserves the human pilot decision, enforces the new address and tracks activation", async () => {
  const doc = await pending();
  const id = doc.id;
  const approved = await review({
    action: "approve",
    id,
    reason,
    pilot: true,
    reviewedBy: "forged",
    observation: {
      checkedAt: new Date().toISOString(),
      name: "match",
      role: "match",
      email: "match",
      institution: "match",
    },
  });
  expect(approved.status).toBe(200);
  const { code: old } = await approved.json();
  expect((await doc.get()).data()).toMatchObject({
    reviewedBy: "reviewer-one",
    reviewOutcome: "insufficient",
  });
  const replacement = {
    action: "reissue",
    id,
    expectedCode: old,
    email: "  Review-New@school.test ",
    reason: "School confirmed updated address",
  };
  expect((await review(replacement, "non-admin")).status).toBe(403);
  const race = await Promise.all([review(replacement), review(replacement, "reviewer-two")]);
  expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
  const { code } = await race.find((r) => r.ok)!.json();
  expect((await codes.doc(old).get()).data()?.revokedAt).toBeTruthy();
  expect((await codes.doc(code).get()).data()).toMatchObject({
    requestId: id,
    isPilot: true,
    warmUpSlug: "torque-angle",
    referredBy: "ref-example",
  });
  const redeem = (value: string, uid: string) =>
    register(send({ name: details.name, role: "teacher", code: value }, uid));
  expect((await redeem(old, "review-applicant")).ok).toBe(false);
  expect((await redeem(code, "review-applicant")).ok).toBe(false);
  expect((await redeem(code, "review-new")).status).toBe(200);
  expect((await review({ ...replacement, expectedCode: code })).status).toBe(409);
  const first = new Date(Date.now() + 2000);
  const assignments = adminDb.collection("assignments");
  const fields = { teacherId: "review-new", courseId: "review-course" };
  await assignments.add({ ...fields, visibility: "global", createdAt: new Date() });
  await assignments.add({ ...fields, createdAt: first });
  await assignments.add({ ...fields, createdAt: new Date(first.getTime() + 1000) });
  const queue = await (await review({ action: "list" })).json();
  expect(queue.requests.find((r: { id: string }) => r.id === id).firstAssignmentAt).toBeNull();
  const { requests: rows } = await (
    await review({ action: "list", includeAssignments: true })
  ).json();
  const row = rows.find((entry: { id: string }) => entry.id === id);
  expect(row).toMatchObject({
    canShare: false,
    canReissue: false,
    firstAssignmentAt: first.toISOString(),
    assignmentMetricsAvailable: true,
  });
  expect(row.redeemedAt).toBeTruthy();
});

// Use the actual Functions handlers, Firestore claims and signup link. Only delivery is stubbed.
test("confirmation and approval mail are idempotent, and a delayed approval cannot send a replaced code", async () => {
  const dispatch = (fn: unknown, data: unknown, requestId: string) =>
    (fn as { run(event: unknown): Promise<void> }).run({ data, params: { requestId } });
  const doc = await pending();
  const before = await doc.get();
  await dispatch(onAccessRequestCreated, before, doc.id);
  await dispatch(onAccessRequestCreated, before, doc.id);
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith(
    expect.objectContaining({ tag: "access_request_received", to: details.email }),
  );
  const { code } = await (await review({ action: "approve", id: doc.id, reason })).json();
  const after = await doc.get();
  await dispatch(onAccessRequestApproved, { before, after }, doc.id);
  await dispatch(onAccessRequestApproved, { before, after }, doc.id);
  expect(sendEmail).toHaveBeenCalledTimes(2);
  const mail = jest.mocked(sendEmail).mock.calls[1][0];
  expect(mail.tag).toBe("access_request_approved");
  expect(mail.to).toBe(details.email);
  const { action, paragraphs } = (
    mail.react as { props: { action: { link: string }; paragraphs: string[] } }
  ).props;
  expect(paragraphs.join(" ")).toContain("same email address");
  const invite = new URL(action.link).searchParams.get("teacherInvite");
  expect(invite).toBe(code);
  const signup = await register(
    send({ role: "teacher", name: details.name, code: invite }, "review-applicant"),
  );
  expect(signup.status).toBe(200);

  const late = await pending();
  const original = await late.get();
  const response = await review({ action: "approve", id: late.id, reason });
  const delayed = await late.get();
  const replacement = await review({
    action: "reissue",
    id: late.id,
    reason,
    email: "updated@school.test",
    expectedCode: (await response.json()).code,
  });
  expect(replacement.status).toBe(200);
  await dispatch(onAccessRequestApproved, { before: original, after: delayed }, late.id);
  await dispatch(onAccessRequestApproved, { before: delayed, after: await late.get() }, late.id);
  expect(sendEmail).toHaveBeenCalledTimes(2);
});
