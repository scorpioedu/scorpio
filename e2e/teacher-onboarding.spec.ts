import { expect, test, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Run with the demo emulators and tools/seed-emulator-demo.cjs.
// Never substitute a real inbox or a production project.
function db() {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ""))
    throw new Error("Local Firestore emulator required");
  return getFirestore(getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" }));
}
const keys = ["4A", "4B", "4C", "4D"];
const sourceId = (key: string) => `onboarding-set-${key}`;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const capture = async (page: Page, name: string) => {
  if (process.env.SCORPIO_E2E_SHOTS)
    await page.screenshot({
      path: `${process.env.SCORPIO_E2E_SHOTS}/${name}.png`,
      animations: "disabled",
      fullPage: true,
    });
};
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test.beforeAll(async () => {
  const batch = db().batch();
  for (const key of keys) {
    const questions = Array.from({ length: 10 }, (_, i) => ({
      id: `q${i}`,
      type: "true-false",
      text: `Cart ${i + 1} has mass 1 kg and speed ${i + 2} m/s. Its momentum has magnitude ${i + 2} kg m/s.`,
      points: 1,
    }));
    batch.set(db().collection("assignments").doc(sourceId(key)), {
      teacherId: "scorpio",
      organizationId: "scorpio",
      visibility: "global",
      title: key === "4D" ? "Elastic and inelastic collisions" : `Momentum practice ${key}`,
      curriculumId: "ap-physics-1",
      curriculumSetKey: key,
      apUnit: 4,
      gradingType: "ai",
      answerKeySeparated: true,
      questions,
      createdAt: new Date(),
    });
    batch.set(db().collection("assignment_keys").doc(sourceId(key)), {
      answers: Object.fromEntries(questions.map((q) => [q.id, "True"])),
    });
  }
  await batch.commit();
});
test.afterAll(async () => {
  for (const key of keys)
    for (const collection of ["assignments", "assignment_keys"])
      await db().collection(collection).doc(sourceId(key)).delete();
});

async function signIn(browser: Browser, role: "teacher" | "admin") {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("/login");
  await page.getByRole("tab", { name: "Teacher" }).click();
  await page.locator("#teacher-email").fill(`${role}@demo.test`);
  await page.locator("#teacher-password").fill(`demo-${role}-pass`);
  await page.locator("#teacher-password").press("Enter");
  await page.waitForURL(/\/teacher(\?|$)/);
  return page;
}
async function createClass(page: Page, name: string) {
  await page.locator("#class-name").fill(name);
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/courses") && r.request().method() === "POST",
  );
  await button(page, "Create class").click();
  const { id } = await (await created).json();
  await expect(page.getByText(/No work has been assigned yet/)).toBeVisible();
  return await db().collection("courses").doc(id).get();
}
async function signUp(page: Page, role: "student" | "teacher", email: string) {
  if (role === "teacher") await button(page, "Get started").click();
  await page.locator(`#${role}-name`).fill(role === "student" ? "Taylor Demo" : "Casey Demo");
  await page.locator(`#${role}-email`).fill(email);
  await page.locator(`#${role}-password`).fill("Synthetic-Test-5!");
  await button(page, `Create ${role} account`).click();
}

test("whole-unit retry after a lost response preserves the original dates and creates one copy per set", async ({
  browser,
}) => {
  const page = await signIn(browser, "teacher");
  await page.goto("/teacher/welcome");
  const course = await createClass(page, "Physics · Period 2");
  try {
    await page.locator("#unit").click();
    await page.getByRole("option", { name: /Unit 4/ }).click();
    await page.locator("#welcome-set").click();
    await page.getByRole("option", { name: /Whole unit/ }).click();
    await button(page, "Review 4 sets").click();
    await capture(page, "unit");
    const seen: string[] = [];
    const dates: string[] = [];
    await page.route("**/api/assignments/clone", async (route) => {
      const data = route.request().postDataJSON();
      seen.push(data.sourceId);
      dates.push(data.dueDate);
      const response = await route.fetch();
      expect(response.ok()).toBeTruthy();
      if (seen.length === 2) return route.abort("failed");
      await route.fulfill({ response });
    });
    await button(page, "Assign 4 sets").click();
    await expect(button(page, "Retry assignment")).toBeVisible();
    await capture(page, "retry");
    await button(page, "Retry assignment").click();
    await expect(page.getByText(/4 of 4 sets confirmed/i)).toBeVisible();
    expect(seen).toEqual(["4A", "4B", "4B", "4C", "4D"].map(sourceId));
    expect(dates[1]).toBe(dates[2]);
    const copies = await db().collection("assignments").where("courseId", "==", course.id).get();
    expect(copies.docs.map((d) => d.get("curriculumSetKey")).sort()).toEqual(keys);
    expect(copies.docs.map((d) => d.get("dueDate").toDate().toISOString()).sort()).toEqual(
      [...new Set(dates)].sort(),
    );
    expect(copies.docs.every((d) => d.get("questions").length === 5)).toBeTruthy();
  } finally {
    await page.close();
    const copies = await db().collection("assignments").where("courseId", "==", course.id).get();
    for (const copy of copies.docs) {
      await db().collection("assignment_keys").doc(copy.id).delete();
      await copy.ref.delete();
    }
    await db().collection("course_codes").doc(course.get("code")).delete();
    await course.ref.delete();
  }
});

test("teacher selection survives refresh and private URLs never load page analytics", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/_vercel\/insights|vercel-scripts|posthog|google-analytics/i.test(r.url()))
      requests.push(r.url());
  });
  const signup = await page.goto("/signup");
  expect(signup?.headers()["referrer-policy"]).toEqual("strict-origin");
  await page.getByRole("tab", { name: "Teacher" }).click();
  await expect(page).toHaveURL(/role=teacher/);
  await page.reload();
  await capture(page, "teacher");
  await button(page, "I have a code").click();
  await expect(page.locator("#teacher-code")).toBeVisible();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page.locator("#teacher-email")).toBeVisible();
  await page.goto("/join/class/INVALID-DEMO-CODE");
  await expect(page.getByRole("heading", { name: "Class unavailable." })).toBeVisible();
  const expired = db().collection("teacherInviteCodes").doc("EXPIRED-DEMO");
  await expired.set({ isUsed: false, expiresAt: new Date(0) });
  try {
    await page.goto("/signup?teacherInvite=EXPIRED-DEMO");
    await signUp(page, "teacher", "expired@school.test");
    await expect(
      page.getByRole("alert").filter({ hasText: /access code has expired/i }),
    ).toBeVisible();
  } finally {
    await expired.delete();
  }
  await page.goto("/teacher");
  await expect(page).toHaveURL(/login/);
  expect(requests).toEqual([]);
});

test("a mobile warm-up request survives approval, invitation and verification reload through assignment and student submission", async ({
  page,
  browser,
}) => {
  const log = process.env.SCORPIO_E2E_LOG;
  if (!log) throw new Error("Missing emulator mail log. Run npm run test:e2e.");
  const stamp = Date.now();
  const email = `physics-${stamp}@school.test`;
  const name = "AP Physics 1 · Period 3";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/teachers/resources/cart-collisions");
  await page.getByRole("link", { name: "Request teacher access", exact: true }).click();
  await expect(page.locator("#req-message")).toBeVisible();
  await fits(page);
  await capture(page, "request");
  await page.locator("#req-name").fill("Casey Demo");
  await page.locator("#req-email").fill(email);
  await page.locator("#req-institution").fill("Demo High School");
  await page.locator("#req-role").click();
  await page.getByRole("option", { name: "Physics teacher" }).click();
  await page.locator("#req-message").fill("Collisions on Tuesday");
  await button(page, "Request access").click();
  await expect(page.getByText("Request received.")).toBeVisible();
  await expect(page.getByText(/suggest AP Physics 1 · 4D/)).toBeVisible();
  await capture(page, "received");
  const reviewer = await signIn(browser, "admin");
  await reviewer.goto("/admin/access");
  const row = reviewer.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Collisions on Tuesday");
  await expect(row).toContainText("4D");
  await expect(row).toContainText("Insufficient evidence");
  await expect(row.getByRole("button", { name: "Approve", exact: true })).toBeDisabled();
  await row.getByRole("button", { name: "Run deeper verification" }).click();
  await expect(row).toContainText("Inconclusive evidence");
  await expect(row).toContainText("Missing evidence is no reason to reject");
  await row.getByRole("button", { name: "Ask for clarification" }).click();
  await row.getByLabel("Clarification draft").fill("Could you confirm your current role?");
  await reviewer.setViewportSize({ width: 390, height: 844 });
  await fits(reviewer);
  if (process.env.SCORPIO_E2E_SHOTS) {
    await reviewer.setViewportSize({ width: 390, height: 1600 });
    await row.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await row.screenshot({
      path: process.env.SCORPIO_E2E_SHOTS + "/review-mobile.png",
      animations: "disabled",
    });
    await reviewer.setViewportSize({ width: 390, height: 844 });
  }
  const submitted = await db().collection("accessRequests").where("email", "==", email).get();
  expect(submitted.docs[0].data()).toMatchObject({ status: "pending", generatedCode: null });
  await row.getByLabel("Decision reason").fill("Confirmed role with the school manually.");
  const approval = reviewer.waitForResponse(
    (r) =>
      r.url().endsWith("/api/auth/request-access") &&
      r.request().postDataJSON().action === "approve",
  );
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await button(reviewer, "Confirm approval").click();
  const { code } = await (await approval).json();
  expect(code).toBeTruthy();
  await reviewer.close();
  // A separate browser has only the link in the approval email.
  const teacher = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 720 },
  });
  const analytics: string[] = [];
  teacher.on("request", (r) => {
    if (/_vercel\/insights|vercel-scripts|posthog|google-analytics/i.test(r.url()))
      analytics.push(r.url());
  });
  await teacher.goto(`/signup?teacherInvite=${code}`);
  await expect(teacher.locator("#teacher-code")).toHaveValue(code);
  await signUp(teacher, "teacher", email);
  const otp = teacher.getByLabel("Verification code");
  await expect(otp).toBeVisible();
  const readCode = () =>
    readFileSync(log, "utf8").split(`emulator: code for ${email} is `)[1]?.slice(0, 6);
  await expect.poll(readCode).toMatch(/^\d{6}$/);
  await teacher.reload();
  await expect(otp).toBeVisible();
  await capture(teacher, "verify");
  await otp.pressSequentially(readCode()!);
  await teacher.waitForURL(/\/teacher\/welcome/);
  const course = await createClass(teacher, name);
  await expect(teacher.locator("#welcome-set")).toContainText("4D");
  await teacher.locator("#welcome-set").scrollIntoViewIfNeeded();
  await capture(teacher, "welcome");
  await button(teacher, "Show on screen").click();
  await expect(teacher.getByRole("dialog")).toContainText("/join");
  await capture(teacher, "projector");
  await teacher.keyboard.press("Escape");
  await button(teacher, "Review set 4D").click();
  await teacher.locator("#assign-count").click();
  await teacher.getByRole("option", { name: "3 problems" }).click();
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + 13 - saturday.getDay());
  const date = [
    saturday.getFullYear(),
    String(saturday.getMonth() + 1).padStart(2, "0"),
    String(saturday.getDate()).padStart(2, "0"),
  ].join("-");
  await teacher.locator("#assign-start").fill(date);
  await expect(teacher.getByText(/next school day/i)).toBeVisible();
  await capture(teacher, "adjustment");
  await teacher.locator("#assign-keep-start").click();
  await capture(teacher, "confirm");
  await teacher.setViewportSize({ width: 390, height: 844 });
  await fits(teacher);
  await capture(teacher, "mobile");
  await button(teacher, "Assign set").click();
  await expect(teacher.getByText(/Students can see the assigned work/i)).toBeVisible();
  const copies = await db().collection("assignments").where("courseId", "==", course.id).get();
  expect(copies.size).toBe(1);
  const copy = copies.docs[0];
  expect(copy.get("curriculumSetKey")).toBe("4D");
  expect(copy.get("dueDate").toDate().getDay()).toBe(6);
  expect(copy.get("questions")).toHaveLength(3);
  expect(JSON.stringify(copy.get("questions"))).not.toContain("correctAnswer");
  await teacher.setViewportSize({ width: 1280, height: 720 });
  await teacher.getByText(/Students can see the assigned work/).scrollIntoViewIfNeeded();
  await capture(teacher, "assigned");
  await page.goto("/join");
  await capture(page, "join");
  await page.locator("#class-code").fill(course.get("code").toLowerCase());
  await button(page, "Continue").click();
  await page.getByRole("link", { name: "Create account and join" }).click();
  await signUp(page, "student", `student-${stamp}@school.test`);
  await page.waitForURL(/\/student(\?|$)/);
  await page.goto("/student/assignments");
  await page.getByRole("link", { name: /Start Elastic/ }).click();
  const answers = page.getByRole("radio", { name: "True", exact: true });
  for (let i = 0; i < 3; i++) {
    await answers.click();
    await button(page, i < 2 ? "Next" : "Review answers").click();
  }
  await button(page, "Submit").click();
  await expect(page.getByText("Handed in").first()).toBeVisible();
  await teacher.goto(`/teacher/assignment-view?id=${copy.id}`);
  await expect(
    teacher.getByRole("tabpanel", { name: "Results" }).getByText("Taylor Demo").first(),
  ).toBeVisible();
  expect(analytics).toEqual([]);
  await capture(teacher, "results");
  await teacher.close();
});

test("AI grade drafts need separate permission, and turning Raise off revokes it", async ({
  browser,
}) => {
  const page = await signIn(browser, "teacher");
  const ref = db().collection("courses").doc("onboarding-privacy");
  const teacherId = (await db().collection("courses").doc("demo-course").get()).get("teacherId");
  const name = "Physics · Period 5";
  await ref.set({
    name,
    teacherId,
    organizationId: "demo-org",
    curriculumId: "ap-physics-1",
    code: "DEMO-AI",
    createdAt: new Date().toISOString(),
  });
  try {
    async function settings() {
      await page.goto("/teacher/students");
      await button(page, "Settings for " + name).click();
    }
    await settings();
    const raise = page.locator("#class-student-ai");
    const drafts = page.locator("#class-grade-drafts");
    await expect(raise).toHaveAttribute("aria-checked", "false");
    await expect(drafts).toHaveCount(0);
    await raise.click();
    await button(page, "Turn on Raise").click();
    await expect(drafts).toHaveAttribute("aria-checked", "false");
    await settings();
    await drafts.scrollIntoViewIfNeeded();
    await capture(page, "privacy");
    await drafts.click();
    await expect(drafts).toHaveAttribute("aria-checked", "true");
    const provider = (await ref.get()).get("gradeDraftProvider");
    expect(provider).toBe("claude");
    await expect(page.locator("#class-grade-drafts-help")).toContainText("Anthropic");
    await settings();
    await expect(drafts).toHaveAttribute("aria-checked", "true");
    await raise.click();
    await expect(drafts).toHaveCount(0);
    expect((await ref.get()).get("gradeDraftProvider")).toBeNull();
  } finally {
    await page.close();
    await ref.delete();
  }
});

test("simultaneous set requests share one ID and conflicting options leave the original alone", async ({
  browser,
}) => {
  const page = await signIn(browser, "teacher");
  const ref = db().collection("courses").doc("onboarding-duplicate");
  const teacherId = (await db().collection("courses").doc("demo-course").get()).get("teacherId");
  await ref.set({
    teacherId,
    organizationId: "demo-org",
    curriculumId: "ap-physics-1",
    name: "Concurrency check",
  });
  const copies = db().collection("assignments").where("courseId", "==", ref.id);
  try {
    const assign = (count: number, hidden = false) =>
      page.request.post("/api/assignments/clone", {
        data: { courseId: ref.id, sourceId: sourceId("4C"), count, hidden, ensureSingle: true },
      });
    const responses = await Promise.all([assign(3), assign(3)]);
    expect(responses.map((r) => r.status())).toEqual([200, 200]);
    const ids = await Promise.all(responses.map(async (r) => (await r.json()).id));
    expect(new Set(ids).size).toBe(1);
    expect((await assign(6)).status()).toBe(409);
    const saved = await copies.get();
    expect(saved.size).toBe(1);
    expect(saved.docs[0].get("questions")).toHaveLength(3);
    expect((await db().collection("assignment_keys").doc(ids[0]).get()).exists).toBeTruthy();
    await saved.docs[0].ref.update({ archivedAt: new Date() });
    const hiddenCopy = await (await assign(4, true)).json();
    expect(hiddenCopy.id).not.toBe(ids[0]);
    expect(await (await assign(4, true)).json()).toEqual(hiddenCopy);
    expect((await copies.get()).size).toBe(2);
  } finally {
    await page.close();
    for (const d of (await copies.get()).docs) {
      await db().collection("assignment_keys").doc(d.id).delete();
      await d.ref.delete();
    }
    await ref.delete();
  }
});

test("demo carries the chosen activity and a teacher can remove it before requesting access", async ({
  page,
}) => {
  await page.goto("/teachers/resources/torque-angle");
  await page.getByRole("link", { name: /Explore teacher demo/ }).click();
  await page.getByRole("link", { name: "Request access for set 5B" }).click();
  await expect(page.getByText(/AP Physics 1 · 5B/)).toBeVisible();
  await button(page, "Remove").click();
  await expect(page.getByText(/AP Physics 1 · 5B/)).toHaveCount(0);
  await expect(page.locator("#req-message")).toBeVisible();
});

test("assisted review keeps a match pending until a human confirms and reissues only on request", async ({
  browser,
}) => {
  const request = db().collection("accessRequests").doc();
  const email = "scorpio-synthetic-" + request.id + "@washoeschools.net";
  await request.set({
    status: "pending",
    name: "Jordan Example",
    email,
    institution: "Damonte Ranch High School",
    role: "high_school_teacher",
    pilotInterest: true,
    createdAt: new Date(),
  });
  const reviewer = await signIn(browser, "admin");
  await reviewer.goto("/admin/access");
  const row = reviewer.getByRole("listitem").filter({ hasText: "Jordan Example" });
  await expect(row).toContainText("Insufficient evidence");
  await expect(row.getByRole("link", { name: /Damonte Ranch/ })).toHaveAttribute(
    "referrerpolicy",
    "no-referrer",
  );
  await row.getByText("Review staff listing").click();
  await row.getByLabel("Listing unavailable").check();
  await expect(row).toContainText("Check unavailable");
  await row.getByLabel("Listing unavailable").uncheck();
  for (const label of ["Name", "Staff email", "Role", "Institution"])
    await row.getByLabel(label, { exact: true }).selectOption("match");
  await expect(row).toContainText("Official staff listing matches");
  await fits(reviewer);
  if (process.env.SCORPIO_E2E_SHOTS) {
    await reviewer.setViewportSize({ width: 1280, height: 1600 });
    await row.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await row.screenshot({
      path: process.env.SCORPIO_E2E_SHOTS + "/review-desktop.png",
      animations: "disabled",
    });
    await reviewer.setViewportSize({ width: 1280, height: 720 });
  }
  await row
    .getByLabel("Decision reason")
    .fill("Reviewed the staff listing and approved the pilot.");
  await row.getByRole("button", { name: "Approve as pilot" }).click();
  expect((await request.get()).data()?.status).toBe("pending");
  expect(
    (await db().collection("teacherInviteCodes").where("requestId", "==", request.id).get()).empty,
  ).toBe(true);
  await button(reviewer, "Confirm pilot").click();
  await expect(row.getByRole("button", { name: "Reissue invite" })).toBeVisible();
  await expect(row).toContainText("Reviewed the staff listing and approved the pilot.");
  const approved = (await request.get()).data()!;
  expect(approved.reviewOutcome).toBe("match");
  const old = db().collection("teacherInviteCodes").doc(approved.generatedCode);
  expect((await old.get()).data()?.isPilot).toBe(true);
  await row.getByRole("button", { name: "Reissue invite" }).click();
  await row.getByLabel("Invite email").fill("replacement-" + request.id + "@school.test");
  await row.getByLabel("Reissue reason").fill("Confirmed a change of address with the teacher.");
  await row.getByRole("button", { name: "Confirm reissue" }).click();
  await expect(row).toContainText("Share the replacement");
  expect((await old.get()).data()?.revokedAt).toBeTruthy();
  const updated = (await request.get()).data()!;
  expect(updated.generatedCode).not.toEqual(approved.generatedCode);
  await reviewer.close();
  await Promise.all([
    old.delete(),
    db().collection("teacherInviteCodes").doc(updated.generatedCode).delete(),
    request.delete(),
  ]);
});

test("a strong mock lookup cannot grant access or override a human rejection", async ({
  browser,
  page,
}) => {
  const path = "/api/admin/teacher-lookup";
  const request = db().collection("accessRequests").doc();
  const invites = db().collection("teacherInviteCodes").where("requestId", "==", request.id);
  const data = { requestId: request.id, refresh: false };
  await request.set({
    status: "pending",
    name: "Alex Rivera",
    email: "alex-" + request.id + "@demo.test",
    institution: "Demo High School",
    role: "high_school_teacher",
    createdAt: new Date(),
  });
  const original = (await request.get()).data();
  const reviewer = await signIn(browser, "admin");
  try {
    expect((await page.request.post(path, { data })).status()).toBe(401);
    const teacher = await signIn(browser, "teacher");
    try {
      expect((await teacher.request.post(path, { data })).status()).toBe(403);
    } finally {
      await teacher.close();
    }
    const calls: unknown[] = [];
    reviewer.on("request", (req) => {
      if (req.url().endsWith(path)) calls.push(req.postDataJSON());
    });
    await reviewer.goto("/admin/access");
    const row = reviewer.getByRole("listitem").filter({ hasText: "alex-" + request.id });
    const run = row.getByRole("button", { name: "Run deeper verification" });
    await expect(run).toBeVisible();
    expect(calls).toEqual([]);
    await run.click();
    await expect(row).toContainText("Strong affiliation evidence");
    await expect(row).toContainText("demo.example/staff");
    expect(calls).toEqual([data]);
    await expect(row.getByRole("button", { name: "Approve", exact: true })).toBeDisabled();
    await expect(row.getByLabel("Decision reason")).toHaveValue("");
    await reviewer.reload();
    await run.click();
    await expect(row).toContainText("Cached result");
    await row.getByRole("button", { name: "Refresh verification" }).click();
    await expect(row).not.toContainText("Cached result");
    await expect(row).toContainText("Strong affiliation evidence");
    expect(calls).toEqual([data, data, { ...data, refresh: true }]);
    await expect.poll(async () => (await request.get()).data()).toEqual(original);
    expect((await invites.get()).empty).toBe(true);
    for (const width of [1280, 390]) {
      await reviewer.setViewportSize({ width, height: 1600 });
      await fits(reviewer);
      if (process.env.SCORPIO_E2E_SHOTS) {
        await row.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
        await row.screenshot({
          path: process.env.SCORPIO_E2E_SHOTS + "/lookup-" + width + ".png",
          animations: "disabled",
        });
      }
    }
    // A failed refresh must not clear the reviewer's work or lock the manual controls.
    await reviewer.route("**" + path, (route) => route.fulfill({ status: 503 }), { times: 1 });
    await row.getByLabel("Decision reason").fill("Review in progress");
    await row.getByRole("button", { name: "Refresh verification" }).click();
    await expect(row.getByRole("alert")).toContainText("Verification failed");
    await expect(row.getByRole("button", { name: "Reject", exact: true })).toBeEnabled();
    await row.getByRole("button", { name: "Retry verification" }).click();
    await expect(row.getByRole("alert")).toHaveCount(0);
    await expect(row).toContainText("Strong affiliation evidence");
    await expect(row.getByLabel("Decision reason")).toHaveValue("Review in progress");
    await row
      .getByLabel("Decision reason")
      .fill("Independent review identified a different applicant.");
    await row.getByRole("button", { name: "Reject", exact: true }).click();
    await expect(button(reviewer, "Confirm rejection")).toBeVisible();
    expect((await request.get()).get("status")).toBe("pending");
    await button(reviewer, "Confirm rejection").click();
    await expect(row).toContainText("rejected");
    await expect(run).toHaveCount(0);
    expect((await request.get()).get("status")).toBe("rejected");
    expect((await invites.get()).empty).toBe(true);
    expect((await reviewer.request.post(path, { data })).status()).toBe(409);
  } finally {
    await reviewer.close();
    await request.delete();
  }
});
