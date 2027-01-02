import { test, expect } from "@playwright/test";
import { expectHomeRowSpacing } from "./home-row";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

test("student Home from first class through drafts, review and completion", async ({ page }) => {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:29099";
  for (const host of [
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
    process.env.FIRESTORE_EMULATOR_HOST,
  ]) {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host ?? ""))
      throw new Error("Local Firebase emulators required");
  }
  const uid = randomUUID(),
    app = initializeApp({ projectId: "demo-scorpio" }, uid);
  const db = getFirestore(app),
    auth = getAuth(app);
  const student = db.doc("users/" + uid),
    teacher = db.collection("users").doc(),
    course = db.collection("courses").doc(),
    work = db.collection("assignments").doc(),
    submission = db.collection("submissions").doc();
  const email = uid + "@demo.test",
    password = randomUUID(),
    code = uid.slice(0, 8).toUpperCase();
  const organizationId = "demo-org",
    teacherId = teacher.id;
  const courseData = { teacherId, organizationId, name: "Mechanics test", code };
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const main = page.locator("#student-main");
  try {
    await auth.createUser({ uid, email, password, emailVerified: true });
    await auth.setCustomUserClaims(uid, { role: "student" });
    await student.create({
      role: "student",
      email,
      displayName: "Home Test",
      createdAt: new Date(),
    });
    await teacher.create({ role: "teacher", displayName: "Test Instructor", organizationId });
    await course.create(courseData);
    await page.goto("/login");
    await page.locator("#student-email").fill(email);
    await page.locator("#student-password").fill(password);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
    await page.locator("#student-password").press("Enter");
    await expect(page.getByLabel("Class code", { exact: true })).toBeVisible();
    await expect(main.locator("[data-heat-cell]")).toHaveCount(0);
    await page.getByLabel("Class code", { exact: true }).fill(code);
    await page.setViewportSize({ width: 320, height: 568 });
    await button("Join class").click();
    await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
    await button("Got it").click();
    await expect(main.getByText("No assignments yet")).toBeVisible();
    await expect(main.getByText("All caught up")).toHaveCount(0);
    await expect(main.getByText("Test Instructor", { exact: true })).toBeVisible();
    await expect(main.getByRole("region", { name: "Course progress" })).toHaveCount(0);
    await button("Help").click();
    await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    const support = button("Support & Help");
    await expect(support).toBeInViewport({ ratio: 1 });
    await support.click();
    await expect(page.getByRole("dialog", { name: "Support & Help" })).toBeInViewport({ ratio: 1 });
    await button("Close dialog").click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await course.update({ curriculumId: "ap-physics-1" });
    await work.create({
      curriculumId: "ap-physics-1",
      curriculumSetKey: "3A",
      teacherId,
      organizationId,
      courseId: course.id,
      title: "Energy review",
      answerKeySeparated: true,
      dueDate: new Date(Date.now() - 86400000),
      questions: [
        { id: "one", text: "First", type: "text" },
        { id: "two", text: "Second", type: "text" },
      ],
    });
    // Hold just the local Firestore requests so even fast runs see the loading boundary.
    const port = process.env.FIRESTORE_EMULATOR_HOST!.split(":")[1];
    const firestore = (url: URL) => url.port === port;
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route(firestore, async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByRole("status", { name: "Loading student home" })).toBeVisible();
      await expect(main.getByText("All caught up")).toHaveCount(0);
    } finally {
      resume();
      await page.unroute(firestore);
    }
    await expect(main.getByRole("link", { name: /Start Energy review/ })).toHaveAttribute(
      "href",
      /first=1/,
    );
    await expect(main.getByText("1 day overdue")).toBeVisible();
    await expect(main.getByText("0%", { exact: true })).toBeVisible();
    const roadmap = main.getByRole("region", { name: "Course progress" });
    await expect(roadmap.getByRole("button", { name: /Unit 3:/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await roadmap.getByRole("button", { name: /Unit 5:/ }).click();
    await expect(roadmap.getByRole("link", { name: /Unit 5/ })).toHaveAttribute(
      "href",
      "/student/courses/ap-physics-1/5",
    );
    await submission.create({
      assignmentId: work.id,
      studentId: uid,
      status: "draft",
      updatedAt: new Date(),
      answers: [{ questionId: "one", answer: "draft" }],
    });
    await page.reload();
    await expect(main.getByText("1 of 2 answered")).toBeVisible();
    await expect(main.getByRole("link", { name: /Continue Energy review/ })).toBeVisible();
    await expect(main.getByText("Recent submissions")).toHaveCount(0);
    await submission.update({
      status: "pending_review",
      graded: true,
      score: 87,
      submittedAt: new Date(),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(main.getByText("All caught up")).toBeVisible();
    await expect(roadmap.getByText("1 of 32 sets")).toBeVisible();
    await expect(main.getByText("Awaiting grade")).toBeVisible();
    await expectHomeRowSpacing(main.getByRole("link", { name: /Energy review.*Awaiting grade/ }));
    await expect(main.getByText("87%")).toHaveCount(0);
    await expect(main.getByText("100%", { exact: true })).toBeVisible();
    await expect(main.locator("[data-heat-cell]").first()).toBeVisible();
    await expect(main.locator('[data-heat-cell][aria-label^="1 submitted"]')).toHaveCount(1);
    expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await submission.update({ status: "graded" });
    await page.reload();
    await expect(main.getByText("87%")).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await course.delete();
    await expect(main.getByText("Couldn’t load your class")).toBeVisible();
    await button("Try again").click();
    await course.create({ ...courseData, curriculumId: "ap-physics-1" });
    await expect(main.getByText("All caught up")).toBeVisible();
    await button("Mechanics test").click();
    const menu = page.getByRole("menu");
    const leave = menu.getByRole("menuitem", { name: "Leave class" });
    await expect(menu.getByRole("menuitem", { name: "Open Study" })).toHaveAttribute(
      "href",
      "/student/study",
    );
    await expect(menu.getByRole("menuitem", { name: "Copy class code" })).toBeVisible();
    await expect(page.getByText("Pick your profile picture")).toHaveCount(0);
    await leave.click();
    await button("Stay").click();
    await expect(main.getByText("All caught up")).toBeVisible();
    expect((await student.get()).get("courseId")).toBe(course.id);
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Mechanics test").click();
    await expect(menu).toBeInViewport({ ratio: 1 });
    await leave.click();
    await button("Leave Class").click();
    await expect(page.getByLabel("Class code", { exact: true })).toBeVisible();
    expect((await student.get()).get("courseId")).toBeNull();
    await expect(main.locator("[data-heat-cell]")).toHaveCount(0);
    await page.getByLabel("Class code", { exact: true }).fill(code);
    await button("Join class").click();
    await expect(main.getByText("87%")).toBeVisible();
    await expect(roadmap.getByText("1 of 32 sets")).toBeVisible();
    expect((await student.get()).get("courseId")).toBe(course.id);
  } finally {
    await page.close();
    const batch = db.batch();
    const events = await db.collection("measurement_events").where("actor", "==", uid).get();
    for (const doc of [
      submission,
      work,
      course,
      teacher,
      student,
      db.doc("students/" + uid),
      ...events.docs.map((d) => d.ref),
    ])
      batch.delete(doc);
    await batch.commit();
    await auth.deleteUser(uid);
    await deleteApp(app);
  }
});
