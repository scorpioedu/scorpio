import { expect, test } from "@playwright/test";

test("teachers can filter assignments, reach support and view department billing", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Preparing..." })).toBeHidden();
  await page.getByRole("tab", { name: "Teacher" }).click();
  await page.locator("#teacher-email").fill("teacher@demo.test");
  await page.locator("#teacher-password").fill("demo-teacher-pass");
  await page.locator("#teacher-password").press("Enter");
  await page.waitForURL(/\/teacher(\?|$)/);
  await page.goto("/teacher/assignments?class=all");

  const picker = page.getByRole("combobox", { name: "Class", exact: true });
  await expect(picker).toHaveText("All classes");
  await expect(page.getByText("Quick actions", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await picker.click();
  await page.getByRole("option", { name: "AP Physics 1", exact: true }).click();
  await expect(page).toHaveURL(/class=demo-course/);

  const support = page.getByRole("button", { name: "Support & Help" });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(picker).toHaveText("AP Physics 1");
    await expect(support).toBeInViewport();
    await expect(support).toHaveCSS("position", "fixed");
    await support.click();
    const dialog = page.getByRole("dialog", { name: "Support & Help" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(support).toBeFocused();
  }

  // The demo teacher is a member, not the department owner. No payment request is made.
  await page.goto("/teacher/network");
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await expect(page.getByText("Available balance", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Custom amount (USD)")).toBeDisabled();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/teacher/grades?class=demo-course");
  const sheet = page.getByRole("button", { name: "Sheet", exact: true });
  await expect(sheet).toHaveAttribute("aria-pressed", "true");
  const row = page.getByRole("row").filter({ hasText: "Demo Student" });
  const cells = row.locator("[data-score] [tabindex]");
  await cells.first().focus();
  await page.keyboard.press("End");
  await expect(cells.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(cells.first()).toBeFocused();
  await page.getByRole("button", { name: "Summary", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Graded / submitted" })).toBeVisible();
  await sheet.click();
  await expect(cells.first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export Grades/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^grades-demo-course-.*\.csv$/);
});
