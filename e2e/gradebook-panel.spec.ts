import { expect, test, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

async function demoClass() {
  if (!/^(?:localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ""))
    throw new Error("Local emulator required");
  const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" }));
  const course = await db.doc("courses/demo-course").get();
  const student = (await db.collection("users").where("email", "==", "student@demo.test").get())
    .docs[0];
  const assignment = db.collection("assignments").doc();
  const classroom = {
    courseId: course.id,
    teacherId: course.get("teacherId"),
    organizationId: course.get("organizationId"),
  };
  return { db, student, assignment, classroom };
}

async function openSheet(page: Page) {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Preparing..." })).toBeHidden();
  await page.getByRole("tab", { name: "Teacher" }).click();
  await page.locator("#teacher-email").fill("teacher@demo.test");
  await page.locator("#teacher-password").fill("demo-teacher-pass");
  await page.locator("#teacher-password").press("Enter");
  await page.waitForURL(/\/teacher(\?|$)/);
  await page.goto("/teacher/grades?class=demo-course&layout=sheet");
}

test("grade, protect edits and reopen a submission without leaving the sheet", async ({ page }) => {
  const { db, student, assignment, classroom } = await demoClass();
  const peer = db.collection("users").doc();
  const title = `Forces ${assignment.id}`;
  const text = "Why is the net force on a book at rest on a table zero?";
  const peerName = "Taylor Example";
  const fixture = db.batch();
  fixture.create(peer, { ...classroom, role: "student", displayName: peerName });
  fixture.create(assignment, {
    ...classroom,
    title,
    visibility: "private",
    gradingType: "manual",
    answerKeySeparated: true,
    createdAt: new Date(),
    questions: [{ id: "forces", type: "text", points: 10, text }],
  });
  function submit(studentId: string, studentName: string, answer: string) {
    const ref = db.doc(`submissions/${studentId}_${assignment.id}`);
    fixture.create(ref, {
      ...classroom,
      assignmentId: assignment.id,
      studentId,
      studentName,
      submittedAt: new Date(),
      graded: false,
      status: "submitted",
      score: null,
      answers: [{ questionId: "forces", questionText: text, answer }],
    });
    return ref;
  }
  const first = submit(student.id, "Demo Student", "The normal force balances the weight.");
  const second = submit(peer.id, peerName, "The book has no acceleration.");
  await fixture.commit();

  try {
    await openSheet(page);
    const cell = (name: string, label: string) =>
      page.getByRole("link", { name: new RegExp(`^${name}.*${title}.*${label}$`) });
    const panel = page.getByRole("dialog").filter({ has: page.locator("#score-forces") });
    const score = panel.locator("#score-forces");
    const feedback = panel.locator("#feedback-forces");
    const note = "Include a free-body diagram.";
    const pending = cell("Demo Student", "Grade");
    await expect(pending).toBeVisible();
    const sheetUrl = page.url();
    await pending.press("Enter");
    await expect(panel).toContainText("The normal force balances the weight.");
    await expect(page).toHaveURL(sheetUrl);
    await score.fill("8");
    await feedback.fill(note);
    await panel.getByRole("button", { name: "Next student", exact: true }).click();
    const discard = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect(discard).toBeHidden();
    await expect(score).toHaveValue("8");
    await expect(feedback).toHaveValue(note);
    await panel.getByRole("button", { name: /^Save grades$/i }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(sheetUrl);
    const graded = cell("Demo Student", "80%");
    await expect(graded).toBeFocused();
    expect((await first.get()).data()).toMatchObject({
      graded: true,
      score: 80,
      answers: [{ score: 8, feedback: note }],
    });

    await graded.click();
    await expect(score).toHaveValue("8");
    await expect(feedback).toHaveValue(note);
    await panel.getByRole("button", { name: "Next student", exact: true }).click();
    await expect(panel).toContainText("The book has no acceleration.");
    await expect(feedback).toHaveValue("");
    await panel.getByRole("button", { name: "Previous student", exact: true }).click();
    await expect(feedback).toHaveValue(note);
    await page.setViewportSize({ width: 667, height: 320 });
    const availableHeight = await panel
      .locator("ol")
      .evaluate((list) => list.parentElement!.closest(".overflow-y-auto")?.clientHeight ?? 0);
    expect(availableHeight).toBeGreaterThan(140);
    await score.fill("9");
    await panel.getByRole("button", { name: "Save and next", exact: true }).click();
    await expect(panel).toContainText("The book has no acceleration.");
    expect((await first.get()).get("score")).toBe(90);
    await score.fill("5");
    await page.keyboard.press("Escape");
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect(discard).toBeHidden();
    await expect(score).toHaveValue("5");
    await page.keyboard.press("Escape");
    await discard.getByRole("button", { name: "Discard changes" }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(sheetUrl);
    await expect(cell("Demo Student", "90%")).toBeVisible();
    await expect(cell(peerName, "Grade")).toBeVisible();
    expect((await second.get()).get("graded")).toBe(false);
  } finally {
    const cleanup = db.batch();
    for (const ref of [first, second, peer, assignment]) cleanup.delete(ref);
    await cleanup.commit();
  }
});

test("reset restores a held draft and only a confirmed save releases scores", async ({ page }) => {
  const { db, student, assignment, classroom } = await demoClass();
  const submission = db.doc(`submissions/${student.id}_${assignment.id}`);
  const draft = db.doc(`submission_drafts/${submission.id}`);
  const questions = [
    { id: "work", type: "text", points: 10, text: "Explain the sign of the work." },
    { id: "energy", type: "numeric", points: 10, text: "Find the change in kinetic energy." },
  ];
  const fixture = db.batch();
  const identity = { assignmentId: assignment.id, studentId: student.id };
  fixture.create(assignment, {
    ...classroom,
    title: "Work and energy",
    visibility: "private",
    gradingType: "manual",
    answerKeySeparated: true,
    createdAt: new Date(),
    questions,
  });
  fixture.create(submission, {
    ...classroom,
    ...identity,
    studentName: "Demo Student",
    submittedAt: new Date(),
    graded: false,
    status: "pending_review",
    score: null,
    answers: [
      {
        questionId: "work",
        answer: "Negative because friction opposes motion.",
        reviewFlag: "Waiting for your teacher",
      },
      { questionId: "energy", answer: "2 J" },
    ],
  });
  const proposed = {
    score: 8,
    feedback: "Include the angle.",
    reasoning: "Correct sign.",
    misconceptions: [],
  };
  fixture.create(draft, { ...identity, answers: { work: proposed } });
  await fixture.commit();
  try {
    await openSheet(page);
    const cell = page.locator(`[data-submission-id="${submission.id}"]`);
    await cell.click();
    await expect(page.locator("#score-work")).toHaveValue("8");
    await page.getByRole("link", { name: "Full page" }).click();
    await expect(page).toHaveURL(/\/teacher\/submission\/grade\?/);
    const score = page.locator("#score-work");
    const feedback = page.locator("#feedback-work");
    await expect(score).toHaveValue("8");
    await expect(feedback).toHaveValue(proposed.feedback);
    await score.fill("9");
    await feedback.fill("Edited");
    await page.getByRole("button", { name: "Reset edits" }).click();
    await expect(score).toHaveValue("8");
    await expect(feedback).toHaveValue(proposed.feedback);
    const save = page.getByRole("button", { name: "Save and release" });
    await save.click();
    await page.getByRole("button", { name: "Continue grading" }).click();
    expect((await submission.get()).get("graded")).toBe(false);
    expect((await draft.get()).exists).toBe(true);
    await page.locator("#score-energy").fill("9");
    await save.click();
    await expect(cell).toHaveText("85%");
    expect((await draft.get()).exists).toBe(false);
    const result = await submission.get();
    expect(result.get("graded")).toBe(true);
    expect(result.get("answers")[0]).toMatchObject(proposed);
    expect(result.get("answers")[0]).not.toHaveProperty("reviewFlag");
  } finally {
    await db.batch().delete(draft).delete(submission).delete(assignment).commit();
  }
});
