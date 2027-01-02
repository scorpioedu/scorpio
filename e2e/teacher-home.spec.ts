import { test, expect } from "@playwright/test";
import { expectHomeRowSpacing } from "./home-row";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";

test("teacher Home progresses from skipped setup to a fully graded classroom", async ({ page }) => {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:29099";
  for (const host of [
    process.env.FIRESTORE_EMULATOR_HOST,
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
  ]) {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host ?? ""))
      throw new Error("Local Firebase emulators required");
  }
  const uid = randomUUID();
  const app = initializeApp({ projectId: "demo-scorpio" }, uid);
  const db = getFirestore(app),
    auth = getAuth(app);
  const email = uid + "@demo.test",
    password = randomUUID();
  const teacher = db.doc("users/" + uid),
    student = db.collection("users").doc(),
    assignment = db.collection("assignments").doc(),
    submission = db.collection("submissions").doc();
  const organizationId = "demo-org";
  const profile = { role: "teacher", organizationId };
  const step = async (name: string) =>
    expect(
      page.getByRole("region", { name: "Classroom setup" }).getByRole("heading", { name }),
    ).toBeVisible();
  try {
    await auth.createUser({ uid, email, password, emailVerified: true });
    await auth.setCustomUserClaims(uid, profile);
    await teacher.create({ ...profile, email, displayName: "Taylor Test", createdAt: new Date() });
    await page.goto("/login");
    await page.getByRole("tab", { name: "Teacher" }).click();
    await page.locator("#teacher-email").fill(email);
    await page.locator("#teacher-password").fill(password);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
    await page.locator("#teacher-password").press("Enter");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await step("Create a class");
    await page.setViewportSize({ width: 320, height: 568 });
    const dialog = page.getByRole("dialog");
    const guide = page.getByRole("button", { name: "Guide", exact: true });
    await guide.click();
    await expect(dialog.getByRole("heading", { name: "Home" })).toBeVisible();
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByRole("heading", { name: "Course" })).toBeVisible();
    await page.keyboard.press("Escape");
    await guide.click();
    await expect(dialog.getByRole("heading", { name: "Home" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Create a class", exact: true }).click();
    await page.getByLabel("Class name", { exact: true }).fill("Physics");
    const submit = page.getByRole("button", { name: "Create class", exact: true });
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("button", { name: /Set assignment settings/ }).click();
    await expect(submit).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("heading", { name: "New class" })).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("button", { name: /usual settings/ }).click();
    const created = page.waitForResponse(
      (r) => r.url().endsWith("/api/courses") && r.request().method() === "POST",
    );
    await submit.click();
    const courseId = (await (await created).json()).id;
    expect(courseId).toBeTruthy();
    await step("Assign the first work");
    await page.setViewportSize({ width: 1280, height: 900 });
    const scope = { teacherId: uid, courseId, organizationId, createdAt: new Date() };
    await assignment.create({ ...scope, title: "Energy review", questions: [] });
    await page.reload();
    await step("Get your students in");
    await student.create({ ...scope, role: "student", name: "Sam Test" });
    await page.reload();
    await step("Wait for the first submission");
    await expect(page.getByText("All caught up")).toHaveCount(0);
    await submission.create({
      ...scope,
      assignmentId: assignment.id,
      studentId: student.id,
      studentName: "Sam Test",
      graded: false,
      status: "submitted",
      submittedAt: new Date(),
    });
    await page.reload();
    await expect(page.locator("[data-heat-cell]").first()).toBeVisible();
    await expectHomeRowSpacing(page.getByRole("link", { name: /Grade Energy review/ }));
    await expectHomeRowSpacing(page.getByRole("link", { name: /Energy review.*No due date/ }));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Dismiss setup complete" }).click();
    await expect
      .poll(async () => (await teacher.get()).get("preferences.setupChecklist"))
      .toBe("done");
    await submission.update({ graded: true, status: "graded" });
    await page.reload();
    await expect(page.getByText("All caught up")).toBeVisible();
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    await expect(page.getByText("Setup complete")).toHaveCount(0);
    await page.getByRole("tab", { name: "My classes" }).click();
    await page.getByRole("button", { name: "Settings for Physics" }).click();
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1440, height: 940 });
    await expect(page.getByText("All caught up")).toBeVisible();
  } finally {
    await page.close();
    const classes = await db.collection("courses").where("teacherId", "==", uid).get();
    const cleanup = db.batch();
    for (const ref of [submission, assignment, student, teacher, ...classes.docs.map((c) => c.ref)])
      cleanup.delete(ref);
    await cleanup.commit();
    await auth.deleteUser(uid);
    await deleteApp(app);
  }
});
