import { test, expect } from "@playwright/test";

test("notebook preserves Markdown, math and rapid edits across save and reload", async ({
  page,
}) => {
  if (!/^(?:localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ""))
    throw new Error("Local emulator required");

  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await page.locator("#student-email").fill("student@demo.test");
  await page.locator("#student-password").fill("demo-student-pass");
  await page.locator("#student-password").press("Enter");
  await page.waitForURL(/\/student$/);
  const listenerErrors: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Uncaught Error in snapshot listener"))
      listenerErrors.push(message.text());
  });
  await page.goto("/student/notebook");

  const editor = page.locator('.tiptap[contenteditable="true"]');
  const format = async (name: string) => {
    await page.getByRole("combobox", { name: "Editor format" }).click();
    await page.getByRole("option", { name, exact: true }).click();
  };
  await expect(editor).toBeVisible();
  await format("Markdown");
  const raw = page.getByRole("textbox", { name: "Markdown notes editor" });
  const math = String.raw`$x_1 + x_2 = \frac{a}{b}$`;
  await raw.fill(
    [
      "# Motion notes",
      math,
      "| Trial | Time |\n| --- | --- |\n| A | 5 s |",
      "<b>literal</b>",
      "Result:",
    ].join("\n\n"),
  );
  await format("Rich text");
  await expect(editor.locator("h1")).toHaveText("Motion notes");
  await expect(editor.locator("td").last()).toHaveText("5 s");
  await expect(editor).toContainText("<b>literal</b>");
  await editor.getByText("Result:", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" complete");
  await format("Markdown");
  await expect(raw).toHaveValue(/Result: complete/);
  expect(await raw.inputValue()).toContain(math);
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(editor).toContainText("Result: complete");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.locator(".katex .mfrac").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "5 s" })).toBeVisible();
  expect(listenerErrors).toEqual([]);
});
