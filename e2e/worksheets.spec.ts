import { expect, test, type Browser, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

// Printed worksheets, end to end, against the Firebase emulators (never a real project):
//   1. a teacher prints a course set, changes the worksheet, and counts it as done on paper;
//   2. a class that is part-way through online switches to paper, and back;
//   3. a new paper class starts the course part-way through, and stays locked to worksheets.
// The seed has no course sets, so this file publishes a few small ones for itself.

const TEACHER = { email: "teacher@demo.test", password: "demo-teacher-pass" };
const COURSE = "ap-physics-1";
const ONLINE_CLASS = "ws-online";
const SETS = ["1A", "1B", "1C", "2A", "2B"];
const POOL = 6; // problems in each published set; a worksheet starts with the first 5

function emulatorDb() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Emulators only");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" });
  return getFirestore(app);
}

const setId = (key: string) => `ws-set-${key}`;
const classDoc = async (id: string) =>
  (await emulatorDb().collection("courses").doc(id).get()).data();

test.beforeAll(async () => {
  const db = emulatorDb();
  const teacherId = (await db.collection("courses").doc("demo-course").get()).get("teacherId");
  if (typeof teacherId !== "string") throw new Error("Seed the emulators first");

  // Start clean: this file's classes, their assignments and its published sets.
  const mine = await db.collection("courses").where("teacherId", "==", teacherId).get();
  for (const c of mine.docs) {
    if (c.id !== ONLINE_CLASS && !String(c.get("name")).startsWith("Paper Physics")) continue;
    const work = await db.collection("assignments").where("courseId", "==", c.id).get();
    await Promise.all(work.docs.map((d) => d.ref.delete()));
    if (typeof c.get("code") === "string")
      await db.collection("course_codes").doc(c.get("code")).delete();
    await c.ref.delete();
  }

  for (const key of SETS) {
    const questions = Array.from({ length: POOL }, (_, i) => ({
      id: `q${i + 1}`,
      text: `Set ${key} problem ${i + 1}: a cart moves ${i + 2} m in 2 s. Find its speed in m/s.`,
      type: "short_answer",
      points: 1,
    }));
    await db
      .collection("assignments")
      .doc(setId(key))
      .set({
        teacherId: "scorpio",
        organizationId: "scorpio",
        visibility: "global",
        title: `Worksheet set ${key}`,
        description: "",
        topic: "kinematics",
        gradingType: "auto",
        curriculumId: COURSE,
        curriculumSetKey: key,
        answerKeySeparated: true,
        questions,
        createdAt: new Date(),
      });
    await db
      .collection("assignment_keys")
      .doc(setId(key))
      .set({
        answers: Object.fromEntries(questions.map((q, i) => [q.id, `KEY-${key}-${(i + 2) / 2}`])),
      });
  }

  await db.collection("courses").doc(ONLINE_CLASS).set({
    name: "Worksheet Period 2",
    code: "WS-ONLINE-1",
    teacherId,
    organizationId: "demo-org",
    createdAt: new Date().toISOString(),
    curriculumId: COURSE,
  });
});

async function signIn(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/login");
  await page.getByRole("tab", { name: "Teacher" }).click();
  await page.locator("#teacher-email").fill(TEACHER.email);
  await page.locator("#teacher-password").fill(TEACHER.password);
  await page.locator("#teacher-password").press("Enter");
  await page.waitForURL(/\/teacher(\?|$)/);
  return { page, errors, context };
}

/** Courses for one class, with Unit `unit` open. */
async function openCourse(page: Page, classId: string, unit = "Kinematics") {
  await page.goto(`/teacher/courses?class=${classId}`);
  const row = page.getByRole("button", { name: new RegExp(unit) }).first();
  await expect(row).toBeVisible();
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await expect(
    page
      .getByText("1A", { exact: true })
      .or(page.getByText("2A", { exact: true }))
      .first(),
  ).toBeVisible();
}

const problems = (page: Page) => page.locator("main.worksheet section > ol > li");
/** What the browser does when the print dialog closes. */
const closePrintDialog = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

test.describe.configure({ mode: "serial" });

test("a teacher prints a set, changes the worksheet and counts it as done on paper", async ({
  browser,
}) => {
  const { page, errors } = await signIn(browser);

  await test.step("Print is in the set's menu in Course", async () => {
    await openCourse(page, ONLINE_CLASS);
    await page.getByRole("button", { name: "Actions for 1B" }).click();
    const print = page.getByRole("menuitem", { name: "Print" });
    // The link names the class, so the page that opens asks about this class.
    await expect(print).toHaveAttribute(
      "href",
      `/teacher/print?course=${COURSE}&set=1B&class=${ONLINE_CLASS}`,
    );
    await expect(page.getByRole("menuitem", { name: "Mark done on paper" })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("the worksheet shows the set's first five problems", async () => {
    await page.goto(`/teacher/print?course=${COURSE}&set=1B&class=${ONLINE_CLASS}`);
    await expect(problems(page)).toHaveCount(5);
    await expect(problems(page).first()).toContainText("Set 1B problem 1");
    await expect(page.getByText("Not on this worksheet")).toBeVisible();
  });

  await test.step("the teacher changes it, and the changes survive a reload", async () => {
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(problems(page)).toHaveCount(POOL);
    await problems(page).first().hover();
    await page.getByRole("button", { name: "Take problem 1 off the worksheet" }).click();
    await expect(problems(page)).toHaveCount(POOL - 1);
    await expect(problems(page).first()).toContainText("Set 1B problem 2");
    await problems(page).first().hover();
    await page.getByRole("button", { name: "Move problem 1 down" }).click();
    await expect(problems(page).first()).toContainText("Set 1B problem 3");

    await page.reload();
    await expect(problems(page)).toHaveCount(POOL - 1);
    await expect(problems(page).first()).toContainText("Set 1B problem 3");
    await expect(problems(page).nth(1)).toContainText("Set 1B problem 2");
  });

  await test.step("on paper: no app controls, light page, an answer key that matches", async () => {
    await page.getByRole("button", { name: "Options" }).click();
    await page.getByRole("checkbox", { name: /answer key/i }).check();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Print", exact: true })).toBeHidden();
    await expect(page.getByText("Not on this worksheet")).toBeHidden();
    await expect(page.getByRole("button", { name: "Move problem 1 down" })).toBeHidden();
    await expect(problems(page).first()).toBeVisible();
    const paper = await page.evaluate(
      () => getComputedStyle(document.querySelector("main.worksheet")!).backgroundColor,
    );
    expect(paper).toMatch(/rgba?\(255, 255, 255|rgba\(0, 0, 0, 0\)/);
    // The key follows the worksheet's order: problem 3 first, then 2 (problem 1 was taken off).
    const sheet = page.locator("main.worksheet");
    await expect(sheet.getByText(/KEY-1B-/).first()).toContainText("KEY-1B-2"); // problem 3
    await expect(sheet).toContainText("KEY-1B-1.5"); // problem 2
    await expect(sheet).not.toContainText(/KEY-1B-1(?![.\d])/); // problem 1 is not on the paper
    await page.emulateMedia({ media: "screen" });
  });

  await test.step("the answer key prints by itself, for one copy next to thirty worksheets", async () => {
    await page.evaluate(() => {
      window.print = () => undefined;
    });
    await page.getByRole("button", { name: "Options" }).click();
    await page.getByRole("button", { name: "Print only the answer key" }).click();
    await page.emulateMedia({ media: "print" });
    const sheet = page.locator("main.worksheet");
    await expect(sheet.getByRole("heading", { name: "Answer key" })).toBeVisible();
    await expect(sheet).toContainText("KEY-1B-2");
    await expect(problems(page).first()).toBeHidden();
    await expect(page.getByRole("button", { name: "Print only the answer key" })).toBeHidden();
    // Nothing went to students, so it does not ask to count the set; the worksheet prints again after.
    await closePrintDialog(page);
    await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);
    await expect(problems(page).first()).toBeVisible();
    await page.emulateMedia({ media: "screen" });
    await page.keyboard.press("Escape");
  });

  await test.step("it saves as a PDF, and fits a phone screen", async () => {
    const pdf = await page.pdf({ format: "Letter" });
    expect(pdf.byteLength).toBeGreaterThan(5_000);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow(), "sideways scroll on the print page").toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: "Print", exact: true })).toBeInViewport();
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("after printing, one tap counts the set as done on paper", async () => {
    await closePrintDialog(page);
    const ask = page.getByRole("status").filter({ hasText: "done on paper" });
    await expect(ask).toContainText("Count 1B as done on paper for Worksheet Period 2?");
    await ask.getByRole("button", { name: "Mark done" }).click();
    await expect
      .poll(async () => (await classDoc(ONLINE_CLASS))?.curriculumPlan?.paper)
      .toEqual(["1B"]);
    // It does not ask twice.
    await closePrintDialog(page);
    await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);
  });

  await test.step("Course shows it, and it can be taken back", async () => {
    await openCourse(page, ONLINE_CLASS);
    await expect(page.getByText("Done on paper", { exact: true })).toHaveCount(1);
    await expect(page.getByText("0 of 4 sets assigned · 1 on paper")).toBeVisible();
    await page.getByRole("button", { name: "Actions for 1B" }).click();
    await page.getByRole("menuitem", { name: "Not done on paper" }).click();
    await expect(page.getByText("Done on paper", { exact: true })).toHaveCount(0);
    await expect
      .poll(async () => (await classDoc(ONLINE_CLASS))?.curriculumPlan ?? null)
      .toBeNull();
  });

  await test.step("only what was printed is offered, for the class in the link", async () => {
    await page.goto(`/teacher/print?course=${COURSE}&set=1C&class=${ONLINE_CLASS}`);
    await expect(problems(page)).toHaveCount(5);
    await closePrintDialog(page);
    await expect(page.getByRole("status").filter({ hasText: "done on paper" })).toContainText(
      "Count 1C as done on paper for Worksheet Period 2?",
    );
    // Changing what is on screen withdraws the question: nothing unprinted can be marked.
    await page.getByRole("combobox", { name: "What to print" }).click();
    await page.getByRole("option", { name: /Whole unit/ }).click();
    await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);
  });

  await test.step("a mark made here survives a change made from an older page", async () => {
    // Course is opened first and keeps the plan it loaded.
    const course = await page.context().newPage();
    await openCourse(course, ONLINE_CLASS);
    await expect(course.getByRole("button", { name: "Actions for 1A" })).toBeVisible();
    // Meanwhile 1B is printed and marked in this tab.
    await page.goto(`/teacher/print?course=${COURSE}&set=1B&class=${ONLINE_CLASS}`);
    await expect(problems(page)).toHaveCount(POOL - 1);
    await closePrintDialog(page);
    await page.getByRole("button", { name: "Mark done" }).click();
    await expect
      .poll(async () => (await classDoc(ONLINE_CLASS))?.curriculumPlan?.paper)
      .toEqual(["1B"]);
    // The older page marks 1C: both marks stand.
    await course.getByRole("button", { name: "Actions for 1C" }).click();
    await course.getByRole("menuitem", { name: "Mark done on paper" }).click();
    await expect
      .poll(async () => (await classDoc(ONLINE_CLASS))?.curriculumPlan?.paper)
      .toEqual(["1B", "1C"]);
    await course.close();
    // Put the class back for the next test.
    await emulatorDb().collection("courses").doc(ONLINE_CLASS).update({
      curriculumPlan: FieldValue.delete(),
    });
  });

  await test.step("a cancelled prompt changes nothing", async () => {
    await page.goto(`/teacher/print?course=${COURSE}&set=1C&class=${ONLINE_CLASS}`);
    await expect(problems(page)).toHaveCount(5);
    await closePrintDialog(page);
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);
    expect((await classDoc(ONLINE_CLASS))?.curriculumPlan ?? null).toBeNull();
  });

  expect(errors, "uncaught errors in the browser").toEqual([]);
});

test("a class part-way through online switches to paper, keeps its work, and switches back", async ({
  browser,
}) => {
  const { page, errors } = await signIn(browser);
  const settings = async () => {
    await page.goto("/teacher/students");
    await page.getByRole("button", { name: "Settings for Worksheet Period 2" }).click();
    await expect(page.getByRole("heading", { name: "How students do the work" })).toBeVisible();
  };

  await test.step("the class already has a set assigned online", async () => {
    await openCourse(page, ONLINE_CLASS);
    await page
      .getByRole("listitem")
      .filter({ has: page.getByText("1A", { exact: true }) })
      .getByRole("button", { name: "Assign", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Worksheet Period 2");
    await expect(dialog).toContainText("5 of 6 problems · 5 points");
    const preview = dialog.getByRole("button", { name: "Preview problems and answers" });
    await expect(preview).toHaveAttribute("aria-expanded", "false");
    await preview.click();
    const first = dialog.getByRole("checkbox", { name: "Give the class problem 1 of 1A" });
    await first.click();
    await expect(dialog).toContainText("4 of 6 problems · 4 points");
    await expect(dialog.locator("#assign-count")).toHaveText("4 selected by hand");
    await first.click();
    await expect(dialog).toContainText("5 of 6 problems · 5 points");
    await dialog.getByRole("button", { name: "Assign set" }).click();
    await expect(page.getByRole("link", { name: /Results/ })).toHaveCount(1);
  });

  await test.step("switching to paper says what it locks, and asks first", async () => {
    await settings();
    await expect(page.getByRole("heading", { name: "Join code" })).toBeVisible();
    await page.getByRole("radio", { name: /On paper/ }).click();
    const ask = page.getByRole("dialog").filter({ hasText: "Switch this class to paper?" });
    await expect(ask).toContainText("locked to worksheets");
    await expect(ask).toContainText("Nothing is deleted");
    await ask.getByRole("button", { name: "Keep it online" }).click();
    expect((await classDoc(ONLINE_CLASS))?.onPaper).toBeUndefined();

    await page.getByRole("radio", { name: /On paper/ }).click();
    await page.getByRole("button", { name: "Switch to paper" }).click();
    await expect.poll(async () => (await classDoc(ONLINE_CLASS))?.onPaper).toBe(true);
    // The online-only settings go away.
    await expect(page.getByRole("heading", { name: "Join code" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Raise for students" })).toHaveCount(0);
    await expect(page.getByText("It is locked to worksheets")).toBeVisible();
  });

  await test.step("Course: Print in place of Assign, and the assigned set is untouched", async () => {
    await openCourse(page, ONLINE_CLASS);
    await expect(page.getByText("Worksheet Period 2 is on paper: worksheets only.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Assign/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Print", exact: true })).toHaveCount(2); // 1B, 1C
    await expect(page.getByRole("link", { name: /Results/ })).toHaveCount(1); // 1A
    // A link that used to open the assign dialog does nothing now.
    await page.goto(`/teacher/courses?class=${ONLINE_CLASS}&assign=1B`);
    await expect(page.getByText("Worksheet Period 2 is on paper: worksheets only.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Assign (?:\d+ )?set/ })).toHaveCount(0);
  });

  await test.step("the server refuses to assign to it, whatever the page shows", async () => {
    const request = page.waitForRequest(
      (r) => r.url().includes("/api/") && !!r.headers()["authorization"],
    );
    await page.goto(`/teacher/print?course=${COURSE}&set=1B&class=${ONLINE_CLASS}`);
    const authorization = (await request).headers()["authorization"];
    const res = await page.request.post("/api/assignments/clone", {
      headers: { authorization, "content-type": "application/json" },
      data: {
        sourceId: setId("1B"),
        courseId: ONLINE_CLASS,
        title: "Worksheet set 1B",
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
    expect(res.status()).toBe(409);
    expect((await res.json()).error).toContain("on paper");
    const copies = await emulatorDb()
      .collection("assignments")
      .where("courseId", "==", ONLINE_CLASS)
      .get();
    expect(copies.size).toBe(1);
  });

  await test.step("a student already in the class still has the work assigned before", async () => {
    const db = emulatorDb();
    const users = await db.collection("users").where("email", "==", "student@demo.test").get();
    const student = users.docs[0];
    const before = student.get("courseId");
    await student.ref.update({ courseId: ONLINE_CLASS });
    try {
      const context = await browser.newContext();
      const theirs = await context.newPage();
      const seen: string[] = [];
      theirs.on("pageerror", (e) => seen.push(e.message));
      await theirs.goto("/login");
      await theirs.locator("#student-email").fill("student@demo.test");
      await theirs.locator("#student-password").fill("demo-student-pass");
      await theirs.locator("#student-password").press("Enter");
      await theirs.waitForURL(/\/student(\?|$)/);
      await theirs.goto("/student/assignments");
      await expect(theirs.getByRole("link", { name: /Worksheet set 1A/ }).first()).toBeVisible();
      // Sets the class does on paper never show up as work the student owes.
      await expect(theirs.getByText("Worksheet set 1B")).toHaveCount(0);
      expect(seen, "uncaught errors on the student's side").toEqual([]);
      await context.close();
    } finally {
      await student.ref.update({ courseId: before });
    }
  });

  await test.step("a student cannot join it with its code", async () => {
    const res = await page.request.get("/join/class/WS-ONLINE-1");
    expect(await res.text()).toContain("works on paper");
  });

  await test.step("switching back is immediate and brings Assign back", async () => {
    await settings();
    await page.getByRole("radio", { name: /On Scorpio/ }).click();
    await expect.poll(async () => (await classDoc(ONLINE_CLASS))?.onPaper).toBe(false);
    await expect(page.getByRole("heading", { name: "Join code" })).toBeVisible();
    await openCourse(page, ONLINE_CLASS);
    await expect(page.getByText("is on paper: worksheets only")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Assign", exact: true })).toHaveCount(2);
  });

  expect(errors, "uncaught errors in the browser").toEqual([]);
});

test("a new paper class starts part-way through the course and is worksheets only", async ({
  browser,
}) => {
  const { page, errors } = await signIn(browser);
  const name = `Paper Physics ${Date.now()}`;

  await test.step("Get started: on paper says it is worksheets only", async () => {
    await page.goto("/teacher/welcome");
    await expect(page.getByText("How will students do the work?")).toBeVisible();
    // Online is the default, with its three steps.
    await expect(page.getByText("3. Invite your students")).toBeVisible();
    await page.getByRole("radio", { name: /On paper/ }).click();
    await expect(page.getByText("Nothing can be assigned online")).toBeVisible();
    await expect(page.getByText("2. Print your first worksheet")).toBeVisible();
    await expect(page.getByText("3. Invite your students")).toHaveCount(0);
    await expect(page.getByText(/2\. Assign/)).toHaveCount(0);
    // The choice and its warning fit a phone screen.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      "sideways scroll on Get started",
    ).toBeLessThanOrEqual(1);
    await expect(page.getByText("Nothing can be assigned online")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("the class starts at Unit 2", async () => {
    await page.getByLabel("Class name").fill(name);
    await page.getByLabel("Where is the class now?").click();
    await page.getByRole("option", { name: /^Unit 2/ }).click();
    await page.getByRole("button", { name: "Create class" }).click();
    const first = page.getByRole("link", { name: "Print worksheet 2A" });
    await expect(first).toHaveAttribute(
      "href",
      new RegExp(`^/teacher/print\\?course=${COURSE}&set=2A&class=.+`),
    );
  });

  let id = "";
  await test.step("it is stored as a paper class with the earlier sets left out", async () => {
    await expect
      .poll(async () => {
        const snap = await emulatorDb().collection("courses").where("name", "==", name).get();
        id = snap.docs[0]?.id ?? "";
        return snap.docs[0]?.data();
      })
      .toMatchObject({ onPaper: true, curriculumId: COURSE });
    const plan = (await classDoc(id))?.curriculumPlan;
    expect(plan.skipped.slice(0, 4)).toEqual(["1A", "1B", "1C", "1D"]);
    expect(plan.skipped).not.toContain("2A");
  });

  await test.step("Course opens on Unit 2 with Print, and no way to assign", async () => {
    await openCourse(page, id, "Force and translational dynamics");
    await expect(page.getByText(`${name} is on paper: worksheets only.`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Print", exact: true })).toHaveCount(2); // 2A, 2B
    await expect(page.getByRole("button", { name: /^Assign/ })).toHaveCount(0);
    await expect(page.getByText("No students yet")).toHaveCount(0);
  });

  await test.step("print 2A, count it, and the unit moves on", async () => {
    await page.goto(`/teacher/print?course=${COURSE}&set=2A&class=${id}`);
    await expect(problems(page)).toHaveCount(5);
    await closePrintDialog(page);
    await page.getByRole("button", { name: "Mark done" }).click();
    await expect.poll(async () => (await classDoc(id))?.curriculumPlan?.paper).toEqual(["2A"]);
    // The earlier sets are still left out: marking one set did not undo the starting point.
    expect((await classDoc(id))?.curriculumPlan?.skipped).toContain("1A");
    await openCourse(page, id, "Force and translational dynamics");
    await expect(page.getByText("Done on paper", { exact: true })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Print", exact: true })).toHaveCount(1); // 2B
  });

  await test.step("the next class the teacher makes starts on paper too", async () => {
    await page.goto("/teacher/students");
    await page.getByRole("button", { name: "New class" }).first().click();
    await expect(page.getByRole("radio", { name: /On paper/ })).toBeChecked();
    await expect(page.getByText("A paper class is worksheets only.")).toBeVisible();
    await page.keyboard.press("Escape");
  });

  expect(errors, "uncaught errors in the browser").toEqual([]);
});
