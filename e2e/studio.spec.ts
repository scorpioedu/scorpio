import { expect, test, type Browser } from "@playwright/test";

const STUDENT = { email: "student@demo.test", password: "demo-student-pass" };

async function signInStudent(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  await page.goto("/login", { waitUntil: "networkidle" });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.locator("#student-email").fill(STUDENT.email);
  await page.locator("#student-password").fill(STUDENT.password);
  await page.locator("#student-password").press("Enter");
  await page.waitForURL(/\/student(\?|$)/);
  return { page, errors, context };
}

test("student Studio end-to-end flow: nav, tour, tiles, wiring, undo/redo, options, save & reload", async ({
  browser,
}) => {
  const { page, errors, context } = await signInStudent(browser);

  await test.step("Canvas appears in top-level student sidebar and /student/studio redirects", async () => {
    const canvasLink = page.getByRole("link", { name: "Canvas" }).first();
    await expect(canvasLink).toBeVisible();
    await canvasLink.click();
    await page.waitForURL(/\/student\/canvas$/);

    // Legacy /student/studio redirects to /student/canvas
    await page.goto("/student/studio");
    await page.waitForURL(/\/student\/canvas$/);
  });

  await test.step("First-time Canvas Guide opens and can be stepped through & dismissed", async () => {
    const tourHeading = page.getByRole("heading", { name: "Welcome to Canvas" });
    await expect(tourHeading).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Connect Tiles with Wires" })).toBeVisible();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(tourHeading).toBeHidden();
  });

  await test.step("Starter board renders live circuit SVG, wired formula, and wire removal + Undo/Redo", async () => {
    await expect(page.getByText("Series-Parallel DC Circuit").first()).toBeVisible();
    await expect(page.getByText("24 W").first()).toBeVisible();

    const removeWireBtn = page
      .getByRole("button", { name: /Remove wire from I_total to I/i })
      .first();
    await expect(removeWireBtn).toBeVisible();
    await removeWireBtn.click();
    await expect(removeWireBtn).toBeHidden();

    // Undo restores the wire; Redo removes it again
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(removeWireBtn).toBeVisible();
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(removeWireBtn).toBeHidden();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(removeWireBtn).toBeVisible();
  });

  await test.step("Dock tool switching, adding searchable Formula tile, Auto-Format & Fit", async () => {
    // Switch Draw -> Eraser -> Select & Pan without getting stuck
    await page.getByRole("button", { name: "Draw and sketch" }).click();
    await expect(page.getByRole("button", { name: "Vector arrow" })).toBeVisible();
    await page.getByRole("button", { name: "Eraser" }).click();
    await page.getByRole("button", { name: "Select nodes or drag grid to pan" }).click();

    // Add a Formula tile and search for Ohm's Law
    await page.getByRole("button", { name: "Add formula tile" }).click();
    const formulaCombo = page.getByRole("combobox").last();
    await formulaCombo.click();
    await page.getByPlaceholder(/Search equations/i).fill("Ohm");
    await page.getByRole("button", { name: /Ohm's Law \(Current\)/i }).click();
    await expect(page.getByText("Ohm's Law (Current)").first()).toBeVisible();

    // Auto-format and Fit-to-View run cleanly
    await page.getByRole("button", { name: "Auto-format layout" }).click();
    await page.getByRole("button", { name: "Fit canvas to view" }).click();
  });

  await test.step("Canvas options switches toggle cleanly and Save persists across reload", async () => {
    // In `next dev`, the Next.js dev-tools N badge floats in the top-right corner over the ⋮ button.
    await page.addStyleTag({ content: "nextjs-portal { pointer-events: none !important; }" });
    await page.getByRole("button", { name: "Canvas options" }).click();
    const snapToggle = page.getByRole("menuitemcheckbox", { name: /Snap to grid/i });
    await expect(snapToggle).toHaveAttribute("aria-checked", "false");
    await snapToggle.click();
    await expect(snapToggle).toHaveAttribute("aria-checked", "true");
    await snapToggle.click();
    await expect(snapToggle).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Escape");

    // Rename & save board, then reload and verify persistence
    const boardName = `E2E Studio Board ${Date.now()}`;
    const titleInput = page.getByRole("textbox", { name: "Board title" });
    await titleInput.fill(boardName);
    await page.getByRole("button", { name: "Save unsaved changes", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Saved/i })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("textbox", { name: "Board title" })).toHaveValue(boardName);
    // Tour should NOT reopen after reload
    await expect(page.getByRole("heading", { name: "Welcome to Canvas" })).toBeHidden();
  });

  await test.step("Templates prompt Replace vs Make new board", async () => {
    await page.getByRole("button", { name: "Load a physics template" }).click();
    await page.getByRole("menuitem", { name: /Incline Forces & Kinematics/i }).click();
    await expect(
      page.getByRole("heading", { name: /Load .*Incline Forces & Kinematics/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Replace this board" }).click();
    await expect(page.getByText("Incline Free-Body Diagram").first()).toBeVisible();
  });

  expect(errors, "uncaught errors in the browser").toEqual([]);
  await context.close();
});
