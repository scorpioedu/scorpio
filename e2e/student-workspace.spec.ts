import { test, expect } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

test("independent and linked questions keep one draft, review and final submission", async ({
  page,
}) => {
  if (!/^(?:localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ""))
    throw new Error("Local emulator required");
  const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: "demo-scorpio" }));
  const course = await db.doc("courses/demo-course").get();
  const assignment = db.collection("assignments").doc();
  await assignment.set({
    courseId: course.id,
    teacherId: course.get("teacherId"),
    title: "Motion and velocity",
    description: "Use SI units for your answers.",
    dueDate: new Date(Date.now() + 15 * 60_000),
    gradingType: "manual",
    answerKeySeparated: true,
    createdAt: new Date(),
    questions: [
      {
        id: "energy",
        text: "A student in a physics lab uses a photogate to measure the speed of a 0.250 kg dynamics cart moving along a horizontal track. The photogate records a speed of 1.60 m/s. Calculate the translational kinetic energy of the cart.",
        points: 10,
        type: "numeric",
      },
      {
        id: "statement",
        text: "Part A. Constant speed implies constant velocity.",
        points: 10,
        type: "true-false",
      },
      {
        id: "reason",
        text: "Part B. Explain your answer from part (a).",
        points: 10,
        type: "text",
      },
      {
        id: "speed",
        text: "Find the average speed of a runner who covers 50 m in 10 s.",
        points: 10,
        type: "numeric",
      },
    ],
  });
  try {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Preparing..." })).toBeHidden();
    await page.locator("#student-email").fill("student@demo.test");
    await page.locator("#student-password").fill("demo-student-pass");
    await page.locator("#student-password").press("Enter");
    await page.waitForURL(/\/student$/);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    // Test the actual desktop hit target. The cart graphic used to cover the Start link.
    await page.goto("/student/assignments");
    const lead = page.locator("section").filter({ hasText: "Motion and velocity" }).last();
    await expect(lead.getByRole("img", { name: /cart moving toward a photogate/ })).toBeVisible();
    await lead.getByRole("link", { name: "Start Motion and velocity" }).click();
    const answer = (n: number) => page.getByRole("textbox", { name: "Answer to question " + n });
    await expect(answer(1)).toBeVisible();
    const header = page.locator("header").filter({ hasText: "Motion and velocity" });
    await expect(header.getByText("Use SI units for your answers.")).toBeVisible();
    const rail = header.getByRole("navigation", { name: "Questions" });
    const top = (await rail.boundingBox())!.y;
    await button("Next").click();
    await expect(answer(3)).toBeVisible();
    expect((await rail.boundingBox())!.y).toBeCloseTo(top, 0);
    await button("Previous").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(answer(3)).toHaveCount(0);
    await button("Math keyboard").click();
    await button("4").click();
    await button("Done").click();
    await expect(answer(1)).toHaveText("4");
    await answer(1).fill("0.320 J");
    await button("Next").click();
    await expect(page.getByText(/Part A\./)).toBeVisible();
    await expect(answer(3)).toBeVisible();
    await page.getByRole("radio", { name: "False" }).click();
    await answer(3).fill("The direction can change.");
    await button("Save draft").click();
    await expect(page.getByText("Draft saved to account")).toBeVisible();
    await page.reload();
    await expect(answer(4)).toBeVisible();
    await button("Review answers").click();
    await expect(page.getByText("Question 4 is blank.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: /4 Numeric/ }).click();
    await answer(4).fill("5 m/s");
    await button("Review answers").click();
    await button("Submit").click();
    await expect(page.getByText("Assignment submitted", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "View submission" }).click();
    await expect(page.getByText("Submitted, waiting for a grade")).toBeVisible();
    await expect(answer(1)).toHaveAttribute("aria-readonly", "true");
    await expect(button("Submit")).toHaveCount(0);
    const submissions = await db
      .collection("submissions")
      .where("assignmentId", "==", assignment.id)
      .get();
    expect(submissions.size).toBe(1);
    const saved = submissions.docs[0];
    expect(saved.get("graded")).toBe(false);
    expect(saved.get("status")).toBe("submitted");
    expect(saved.get("answers").map((a: { answer: string }) => a.answer)).toEqual([
      "0.320 J",
      "False",
      "The direction can change.",
      "5 m/s",
    ]);
  } finally {
    const docs = await db
      .collection("submissions")
      .where("assignmentId", "==", assignment.id)
      .get();
    await Promise.all(docs.docs.map((s) => s.ref.delete()));
    await assignment.delete();
  }
});
