import { expect, test, type Browser, type Page } from "@playwright/test";
import { getAuth } from "firebase-admin/auth";
import { getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { withLoginReport } from "./login-verification";
import { buildInsightsReport } from "../src/lib/insights";

// The one flow that must never break: a teacher assigns work, a student in the class turns it in,
// and the teacher sees the result. Runs against the Firebase emulators with the demo accounts from
// tools/seed-emulator-demo.cjs (test-only passwords). No AI is involved: the question is True/False.

const TEACHER = { email: "teacher@demo.test", password: "demo-teacher-pass" };
const STUDENT = { email: "student@demo.test", password: "demo-student-pass" };
const ADMIN = { email: "admin@demo.test", password: "demo-admin-pass" };

// Reads the emulator's Firestore directly. playwright.config.ts points FIRESTORE_EMULATOR_HOST at
// the emulator, and the check below keeps this file from ever touching a real project.
function emulatorDb() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Emulators only");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" });
  return getFirestore(app);
}

async function recordedErrors() {
  const snap = await emulatorDb().collection("error_reports").get();
  return snap.docs.map((d) => `${d.get("source")}: ${d.get("message")} (${d.get("where")})`);
}

test.beforeAll(async () => {
  const snap = await emulatorDb().collection("error_reports").get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
});

/** A signed-in page in its own browser context, plus the uncaught errors it has seen. */
async function signIn(
  browser: Browser,
  role: "teacher" | "student",
  who = role === "teacher" ? TEACHER : STUDENT,
) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${role}: ${e.message}`));
  await signInOnPage(page, role, who);
  return { page, errors, context };
}

async function signInOnPage(page: Page, role: "teacher" | "student", who: typeof TEACHER) {
  const report = await withLoginReport(page, role, async () => {
    await page.goto("/login");
    if (role === "teacher") await page.getByRole("tab", { name: "Teacher" }).click();
    await page.locator(`#${role}-email`).fill(who.email);
    await page.locator(`#${role}-password`).fill(who.password);
    // The form may still be waiting for Firebase when autofill finishes.
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
    await page.locator(`#${role}-password`).press("Enter");
    await page.waitForURL(new RegExp(`/${role}(\\?|$)`));
  });
  expect(report.signIn.success, "password, session and role portal").toBe(true);
}

test("teacher assigns, student turns in, teacher sees the result", async ({ browser }) => {
  const title = `Smoke test ${Date.now()}`;
  const teacher = await signIn(browser, "teacher");
  const student = await signIn(browser, "student");

  await test.step("teacher creates an assignment for the class", async () => {
    const page = teacher.page;
    await page.goto("/teacher/create");
    await page.getByLabel("Assignment title").fill(title);
    await expect(page.getByRole("combobox", { name: "Class" })).toContainText("AP Physics 1");
    await page.getByRole("button", { name: "Add a question" }).click();
    const question = page.getByRole("region", { name: "Question 1" });
    await question.getByRole("button", { name: "True/False" }).click();
    await question
      .getByRole("textbox", { name: "Prompt for question 1" })
      .fill("A ball at the top of its flight has zero acceleration.");
    await question.getByRole("radio", { name: "False" }).click();
    await page.getByRole("button", { name: "Create assignment" }).click();
    await page.waitForURL(/\/teacher\/assignment-view\?id=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await expect(page.getByText("No submissions yet.")).toBeVisible();
  });

  await test.step("student finds it, answers and turns it in", async () => {
    const page = student.page;
    await page.goto("/student/assignments");
    await page.getByRole("link", { name: `Start ${title}` }).click();
    await page.waitForURL(/\/student\/assignment-view\?id=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await page.getByRole("radio", { name: "False" }).click();
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.waitForURL(/\/student\/assignments$/);
    await expect(page.getByText("Handed in").first()).toBeVisible();
    await page.goto("/student/grades");
    await expect(page.getByText(title).first()).toBeVisible();
  });

  await test.step("teacher sees the submission", async () => {
    const page = teacher.page;
    await page.reload();
    const results = page.getByRole("tabpanel", { name: "Results" });
    await expect(results.getByText("Demo Student").first()).toBeVisible();
    await expect(results.getByText("No submissions yet.")).toHaveCount(0);
    // Grading runs in a Cloud Function, which this test does not start, so the score stays pending.
    await expect(results.getByRole("link", { name: "Grade", exact: true })).toBeVisible();
  });

  await test.step("Gradebook includes submitted work awaiting grading", async () => {
    const page = teacher.page;
    await page.goto("/teacher/grades?class=all&pending=1");
    const views = page.getByRole("group", { name: "Gradebook view" });
    await expect(views.getByRole("button", { name: /To grade/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const search = page.getByRole("searchbox", { name: "Find a student" });
    await search.fill("NoSuchStudent");
    await expect(page.getByText(/No matching students/)).toBeVisible();
    await search.fill("dEMo");
    const average = page.getByRole("columnheader", { name: "Average" });
    await average.getByRole("button").click();
    await expect(average).toHaveAttribute("aria-sort", "descending");
    await average.getByRole("button").click();
    await expect(average).toHaveAttribute("aria-sort", "ascending");
    const studentRow = page.getByRole("row").filter({ hasText: "Demo Student" });
    await expect(
      studentRow.getByRole("link", { name: `Grade ${title} from Demo Student` }),
    ).toBeVisible();
  });

  expect([...teacher.errors, ...student.errors], "uncaught errors in the browser").toEqual([]);
  expect(await recordedErrors(), "errors the app reported to Admin → Errors").toEqual([]);
  await teacher.context.close();
  await student.context.close();
});

test("misconception results follow the selected class even when requests finish out of order", async ({
  page,
}) => {
  await signInOnPage(page, "teacher", TEACHER);
  const summary = page.getByLabel("Report summary");
  const picker = page.locator("#insights-class");
  const requests: (string | null)[] = [];
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/teacher/insights*", async (route) => {
    const courseId = new URL(route.request().url()).searchParams.get("courseId");
    requests.push(courseId);
    if (!courseId) await held;
    const report = buildInsightsReport(
      [
        {
          studentId: "student",
          submissionId: "submission",
          assignmentId: "assignment",
          questionId: "q1",
          courseId: "demo-course",
          tag: "force-implies-motion",
          apUnit: 2,
          apTopic: "2.5",
        },
      ],
      { courseId: courseId ?? undefined },
      {},
      { studentsInScope: courseId ? 13 : 22 },
    );
    await route.fulfill({ json: { ...report, assignments: [] } });
  });

  try {
    await page.goto("/teacher/insights?class=demo-course");
    await expect(summary).toContainText("1 of 13");
    expect(requests).not.toContain(null);

    const allClasses = page.waitForRequest(
      (req) => req.url().includes("/api/teacher/insights") && !req.url().includes("courseId="),
    );
    await picker.click();
    await page.getByRole("option", { name: "All classes" }).click();
    const pending = await allClasses;
    await expect(summary).toBeHidden();

    const selected = page.waitForResponse("**/api/teacher/insights?courseId=demo-course");
    await picker.click();
    await page.getByRole("option", { name: "AP Physics 1", exact: true }).click();
    await selected;
    await expect(summary).toContainText("1 of 13");
    release();
    expect(await pending.response()).toBeNull();
    await expect(picker).toHaveText("AP Physics 1");
    await expect(summary).toContainText("1 of 13");
  } finally {
    release();
  }
});

test("public pages load without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of ["/", "/lessons", "/pricing", "/signup"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByRole("heading").first(), path).toBeVisible();
  }
  expect(errors, "uncaught errors in the browser").toEqual([]);
});

test("new assignments load linked class defaults and reset them on a class change", async ({
  browser,
}) => {
  const courses = emulatorDb().collection("courses");
  const base = await courses.doc("demo-course").get();
  const timed = courses.doc("timed-class-smoke");
  const context = await browser.newContext();
  try {
    await timed.set({
      teacherId: base.get("teacherId"),
      organizationId: base.get("organizationId"),
      name: "Timed class",
      code: "TIMED",
      assignmentDefaults: { timeLimit: 30, gradingType: "manual", allowCalculator: true },
    });
    const page = await context.newPage();
    await signInOnPage(page, "teacher", TEACHER);
    await page.goto(`/teacher/create?courseId=${timed.id}`);
    const picker = page.getByRole("combobox", { name: "Class" });
    await expect(picker).toContainText("Timed class");
    await page.getByRole("button", { name: /Advanced settings/ }).click();
    await expect(page.locator("#timeLimit")).toHaveValue("30");
    await expect(page.locator("#grading-manual")).toBeChecked();
    await expect(page.locator("#allowCalculator")).toBeChecked();
    await picker.click();
    await page
      .getByRole("option", { name: /^AP Physics 1/ })
      .first()
      .click();
    await expect(page.locator("#timeLimit")).toHaveValue("");
    await expect(page.locator("#grading-ai")).toBeChecked();
    await expect(page.locator("#allowCalculator")).not.toBeChecked();
  } finally {
    await context.close();
    await timed.delete();
  }
});

test("teacher Home warms Assignments, Courses and Gradebook before navigation", async ({
  browser,
}) => {
  const db = emulatorDb();
  const assignment = await db.collection("assignments").doc("demo-kinematics-raise").get();
  const student = (await db.collection("users").where("email", "==", STUDENT.email).limit(1).get())
    .docs[0];
  const course = db.collection("courses").doc("demo-course");
  const previousCurriculum = (await course.get()).get("curriculumId");
  await course.update({ curriculumId: "ap-physics-1" });
  const submission = db.collection("submissions").doc("portal-prefetch-smoke");
  await submission.set({
    assignmentId: assignment.id,
    studentId: student.id,
    studentName: "Prefetch Student",
    courseId: "demo-course",
    status: "graded",
    score: 87,
    graded: true,
  });

  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const courseProgress = page.waitForResponse(
      (response) => response.ok() && response.url().includes("/api/teacher/courses/progress?"),
    );
    const gradebook = page.waitForRequest((request) => {
      if (!request.url().includes("google.firestore.v1.Firestore/Listen/")) return false;
      const payload = new URLSearchParams(request.postData() ?? "");
      return Array.from(payload.values()).some(
        (value) =>
          value.includes('"collectionId":"submissions"') &&
          value.includes('"fieldPath":"assignmentId"},"op":"EQUAL"') &&
          value.includes(assignment.id),
      );
    });
    await signInOnPage(page, "teacher", TEACHER);
    await Promise.all([courseProgress, gradebook]);
    await expect(page).toHaveURL(/\/teacher(\?|$)/);

    await page.getByRole("link", { name: "Assignments", exact: true }).click();
    await expect(page.getByText("Kinematics & Free Fall Practice", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Course", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("AP Physics 1");
    await expect(page.getByText("Loading roadmap…")).toBeHidden();
    await page.getByRole("link", { name: "Gradebook", exact: true }).click();
    await expect(page.getByRole("table", { name: "Student grades" })).toContainText("87%");

    // Expire the view data and hold the revalidation request. The roadmap should still render.
    let releaseProgress!: () => void;
    const heldProgress = new Promise<void>((resolve) => {
      releaseProgress = resolve;
    });
    await page.route("**/api/teacher/courses/progress?*", async (route) => {
      await heldProgress;
      await route.continue();
    });
    const refresh = page.waitForResponse(
      (response) => response.ok() && response.url().includes("/api/teacher/courses/progress?"),
    );
    try {
      await page.clock.setFixedTime(new Date(Date.now() + 31_000));
      await page.getByRole("link", { name: "Course", exact: true }).click();
      await expect(page.getByRole("button", { name: /Kinematics/ }).first()).toBeVisible();
      await expect(page.getByText("Loading roadmap…")).toBeHidden();
    } finally {
      releaseProgress();
    }
    await refresh;
  } finally {
    await context.close();
    await Promise.all([
      submission.delete(),
      course.update({ curriculumId: previousCurriculum ?? FieldValue.delete() }),
    ]);
  }
});

test("student Home warms Grades and Study and stale Study renders during refresh", async ({
  browser,
}) => {
  const db = emulatorDb();
  const student = (await db.collection("users").where("email", "==", STUDENT.email).limit(1).get())
    .docs[0];
  const original = await db.collection("assignments").doc("demo-kinematics-raise").get();
  const course = db.collection("courses").doc("demo-course");
  const previousCurriculum = (await course.get()).get("curriculumId");
  await course.update({ curriculumId: "ap-physics-1" });
  const archived = db.collection("assignments").doc("student-prefetch-archived");
  const submission = db.collection("submissions").doc("student-prefetch-grade");
  await archived.set({
    ...original.data(),
    title: "Archived grade from cache",
    archivedAt: new Date(),
  });
  await submission.set({
    assignmentId: archived.id,
    studentId: student.id,
    status: "graded",
    graded: true,
    submittedAt: new Date(),
    score: 91,
  });

  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const study = page.waitForResponse(
      (response) => response.ok() && new URL(response.url()).pathname === "/api/study/progress",
    );
    const olderGrade = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname.includes("google.firestore.v1.Firestore/Listen/") &&
        Array.from(new URLSearchParams(request.postData() ?? "").values()).some((value) =>
          value.includes(`/documents/assignments/${archived.id}`),
        ),
    );
    await signInOnPage(page, "student", STUDENT);
    await Promise.all([study, olderGrade]);
    await expect(page).toHaveURL(/\/student(\?|$)/);

    const sidebar = page.getByRole("complementary", { name: "Student workspace" });
    await sidebar.getByRole("link", { name: "Assignments", exact: true }).click();
    await expect(page).toHaveURL(/\/student\/assignments(?:\?|$)/);
    await expect(
      page.getByText("Kinematics & Free Fall Practice", { exact: true }).first(),
    ).toBeVisible();
    await sidebar.getByRole("link", { name: "Grades", exact: true }).click();
    // The latest assignment also appears in the full grade history.
    await expect(
      page.getByRole("heading", { name: "Archived grade from cache", exact: true }),
    ).toBeVisible();

    let releaseProgress!: () => void;
    const heldProgress = new Promise<void>((resolve) => {
      releaseProgress = resolve;
    });
    await page.route("**/api/study/progress", async (route) => {
      await heldProgress;
      await route.continue();
    });
    const refresh = page.waitForResponse(
      (response) => response.ok() && new URL(response.url()).pathname === "/api/study/progress",
    );
    try {
      await page.clock.setFixedTime(new Date(Date.now() + 31_000));
      await page.getByRole("button", { name: "Study", exact: true }).click();
      await page.getByRole("link", { name: "Study", exact: true }).click();
      await expect(page.getByRole("combobox", { name: "Course" })).toContainText("AP Physics 1");
      await expect(page.getByRole("status", { name: "Loading your topics" })).toBeHidden();
    } finally {
      releaseProgress();
    }
    await refresh;
  } finally {
    await context.close();
    await Promise.all([
      submission.delete(),
      archived.delete(),
      course.update({ curriculumId: previousCurriculum ?? FieldValue.delete() }),
    ]);
  }
});

test("signing out clears the portal identity before another user signs in", async ({ browser }) => {
  const { page, context } = await signIn(browser, "teacher");
  try {
    const response = await page.reload();
    expect(await response?.text()).toContain('aria-label="Settings for Demo Teacher"');
    await page.getByRole("button", { name: "Settings for Demo Teacher" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("/login");
    expect((await context.cookies()).some(({ name }) => name === "__session")).toBe(false);

    await signInOnPage(page, "student", STUDENT);
    await expect(page.getByText("student@demo.test", { exact: true })).toBeVisible();
    await expect(page.getByText("teacher@demo.test", { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("a browser error shows up under Admin → Errors and can be resolved", async ({
  browser,
  request,
}) => {
  const message = `Smoke test error ${Date.now()}`;
  const sent = await request.post("/api/error-report", {
    data: {
      name: "TypeError",
      message,
      stack: "at smoke (e2e/smoke.spec.ts)",
      path: "/student",
      where: "window",
    },
  });
  expect(sent.status()).toBe(204);

  const { page, context } = await signIn(browser, "teacher", ADMIN);
  await page.goto("/admin/errors");
  const card = page.locator("[data-slot=card]", { hasText: message });
  await expect(card).toBeVisible();
  await expect(card).toContainText("1 time");
  await card.getByRole("button", { name: "Mark resolved" }).click();
  await expect(page.getByText("No open errors.")).toBeVisible();
  await context.close();
});

test("an uncaught error in the browser is reported by the page itself", async ({ page }) => {
  const message = `Smoke uncaught ${Date.now()}`;
  await page.goto("/login");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.evaluate((m) => {
    setTimeout(() => {
      throw new Error(m);
    }, 0);
  }, message);
  await expect
    .poll(async () => (await recordedErrors()).join("\n"), { timeout: 30_000 })
    .toContain("Smoke uncaught");
});

test("leaving a watched assignment: a moment away is ignored, a real leave gets a calm notice", async ({
  browser,
}) => {
  // A copy of the assignment the first test made, with "Track tab switching" turned on.
  const db = emulatorDb();
  const made = await db.collection("assignments").where("courseId", "==", "demo-course").get();
  const source = made.docs.find((d) => String(d.get("title")).startsWith("Smoke test"));
  expect(source, "the first test creates the assignment this one copies").toBeTruthy();
  // New assignments no longer watch for leaving unless the teacher asks for it.
  expect(source!.get("enableTabDetection")).toBe(false);
  expect(source!.get("lockdownMode")).toBe(false);
  const id = `watched-${Date.now()}`;
  await db
    .collection("assignments")
    .doc(id)
    .set({ ...source!.data(), title: "Watched quiz", enableTabDetection: true });

  const { page, context } = await signIn(browser, "student");
  await page.goto(`/student/assignment-view?id=${id}`);
  await page.getByRole("radio", { name: "False" }).click();
  const leaveFor = async (ms: number) => {
    const set = (state: string) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => value,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await set("hidden");
    await page.waitForTimeout(ms);
    await set("visible");
  };

  await leaveFor(500);
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await leaveFor(3300);
  const notice = page.getByRole("dialog", { name: "You left the assignment" });
  await expect(notice).toContainText("You have left once");
  await expect(notice).not.toContainText(/violation|disciplinary|zero/i);
  await notice.getByRole("button", { name: "Back to the assignment" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await context.close();
});

test.describe("student session in another time zone", () => {
  test.use({ timezoneId: "Asia/Tokyo" });
  test("student Home hydrates before showing a deadline in the student's time zone", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const assignment = emulatorDb().doc("assignments/demo-kinematics-raise");
    const original = (await assignment.get()).get("dueDate");
    // 18:00 UTC is already the following day in Tokyo.
    const due = new Date();
    due.setUTCDate(due.getUTCDate() + 5);
    due.setUTCHours(18, 0, 0, 0);
    const date = due.toLocaleDateString("en-US", {
      timeZone: "Asia/Tokyo",
      month: "short",
      day: "numeric",
    });
    const deadline = page.locator("[data-student-home]").getByText("Due " + date, { exact: true });
    await assignment.update({ dueDate: due });
    try {
      await signInOnPage(page, "student", STUDENT);
      await expect(deadline).toBeVisible();
      const response = await page.reload();
      const html = await response!.text();
      expect(html).toContain("Loading student home");
      expect(html).not.toContain("Due " + date);
      await expect(deadline).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await assignment.update({ dueDate: original });
    }
  });
});

test("sign-in starts the live profile listener in the portal", async ({ page }) => {
  const listeningOn: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.includes("google.firestore.v1.Firestore/Listen/")) {
      listeningOn.push(new URL(page.url()).pathname);
    }
  });
  await signInOnPage(page, "student", STUDENT);
  await expect.poll(() => listeningOn).toContain("/student");
  expect(listeningOn).not.toContain("/login");
});

test("a session timeout lets the student retry without blaming their password", async ({
  page,
}) => {
  const report = await withLoginReport(page, "student", async (login) => {
    await page.goto("/login");
    const signIn = page.getByRole("button", { name: "Sign in", exact: true });
    let timeoutSent = false;
    await page.route("**/api/auth/session", async (route) => {
      if (route.request().method() !== "POST" || timeoutSent) return route.continue();
      timeoutSent = true;
      await route.fulfill({ status: 504, json: { error: "operation timed out" } });
    });
    await page.locator("#student-email").fill(STUDENT.email);
    await page.locator("#student-password").fill(STUDENT.password);
    await signIn.click();
    await expect(page.getByText(/Sign-in timed out/)).toBeVisible();

    const first = login.snapshot().signIn;
    expect(first.success).toBe(false);
    expect(first.attempts.map((attempt) => attempt.session?.status)).toEqual([504]);

    // The timeout can appear while Firebase is still loading the profile.
    // A keypress during that window is ignored by the form.
    await expect(signIn).toBeEnabled();
    const retry = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/session" &&
        response.request().method() === "POST",
    );
    await signIn.click();
    expect((await retry).status()).toBe(200);
    await expect(page).toHaveURL(/\/student(\?|$)/);
    expect(login.snapshot().signIn.attempts.map((attempt) => attempt.session?.status)).toEqual([
      504, 200,
    ]);
  });
  expect(report.signIn.success, "password, session and role portal").toBe(true);
});

test("admin feedback loads the authenticated request on submit", async ({ page }) => {
  await signInOnPage(page, "teacher", ADMIN);
  await page.goto("/admin/errors");
  let authenticated = false;
  await page.route("**/api/support/report", async (route) => {
    const request = route.request();
    authenticated = /^Bearer .+/.test(request.headers().authorization ?? "");
    await route.fulfill({ json: { success: true, ticketId: "demo-feedback" } });
  });
  await page.getByRole("button", { name: "Feedback", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Send feedback" });
  await dialog.getByLabel("What would you like to see?").fill("Test suggestion");
  await dialog.getByRole("button", { name: "Send feedback" }).click();
  await expect(dialog.getByText("demo-feedback")).toBeVisible();
  expect(authenticated).toBe(true);
});

test("unfinished signup handles offline sign-out and restart, then recovers", async ({ page }) => {
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ""))
    throw new Error("Local Auth emulator only");
  const auth = getAuth(getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" }));
  const email = `unfinished-${Date.now()}@demo.test`;
  const partial = await auth.createUser({ email, password: STUDENT.password });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.route("**/api/auth/email-code", (route) =>
      route.fulfill({ status: 400, json: { error: "Please restart signup." } }),
    );
    await page.goto("/login");
    await page.locator("#student-email").fill(email);
    await page.locator("#student-password").fill(STUDENT.password);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
    await page.locator("#student-password").press("Enter");
    const restart = page.getByRole("button", { name: "Go to sign up" });
    await expect(restart).toBeVisible();
    let failed = 0;
    await page.route("**/api/auth/session", async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      failed++;
      await route.abort("internetdisconnected");
    });
    for (const button of [restart, page.getByRole("button", { name: "Sign out" })]) {
      const attempts = failed;
      await button.click();
      await expect.poll(() => failed).toBe(attempts + 1);
      await expect(page.getByText(/Couldn’t sign out/)).toBeVisible();
      await expect(button).toBeEnabled();
      await expect(page).toHaveURL(/\/login$/);
    }
    await page.unroute("**/api/auth/session");
    await restart.click();
    await page.waitForURL(/\/signup/);
    expect(errors).toEqual([]);
  } finally {
    await auth.deleteUser(partial.uid);
  }
});

test("login reports empty promise rejections without collecting account data", async ({ page }) => {
  await page.goto("/login?next=PRIVATE");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await page.locator("#student-email").fill(STUDENT.email);
  await page.locator("#student-password").fill(STUDENT.password);
  const received = page.waitForRequest("**/api/error-report");
  await page.route("**/api/error-report", (route) => route.fulfill({ status: 204 }));
  await page.evaluate(() => {
    window.dispatchEvent(
      new PromiseRejectionEvent("unhandledrejection", {
        reason: undefined,
        promise: Promise.resolve(),
      }),
    );
  });
  expect((await received).postDataJSON()).toEqual({
    name: "Error",
    message: "Promise rejected without a reason",
    where: "promise (undefined) · form · App Check warmup not started",
    path: "/login",
    stack: "",
    digest: "",
  });
});

test("login reports distinguish Firebase Auth from session creation", async ({ page }) => {
  const locations: string[] = [];
  await page.route("**/api/error-report", (route) => {
    locations.push(route.request().postDataJSON().where);
    return route.fulfill({ status: 204 });
  });
  async function rejectDuring(message: string) {
    await page.evaluate((reason) => {
      window.dispatchEvent(
        new PromiseRejectionEvent("unhandledrejection", { reason, promise: Promise.resolve() }),
      );
    }, message);
  }
  await page.route("**/accounts:signInWithPassword?*", async (route) => {
    if (route.request().method() === "POST") await rejectDuring("auth probe");
    await route.continue();
  });
  await page.route("**/api/auth/session", async (route) => {
    if (route.request().method() === "POST" && new URL(page.url()).pathname === "/login") {
      await rejectDuring("session probe");
    }
    await route.continue();
  });
  await signInOnPage(page, "student", STUDENT);
  await expect
    .poll(() => locations)
    .toEqual([
      "promise (string) · Firebase Auth · App Check warmup not started",
      "promise (string) · session · App Check warmup not started",
    ]);
});
