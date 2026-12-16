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

test("student Blend end-to-end flow: nav, tour, tiles, wiring, export, multi-board & persistence", async ({
  browser,
}) => {
  const { page, errors, context } = await signInStudent(browser);

  await test.step("Blend appears in top-level student sidebar and legacy routes redirect", async () => {
    const welcomeDismissBtn = page.getByRole("button", { name: /^(Got it|Show me)$/i });
    try {
      await welcomeDismissBtn.waitFor({ state: "visible", timeout: 5000 });
      await welcomeDismissBtn.click();
      await welcomeDismissBtn.waitFor({ state: "hidden" });
    } catch {
      // Welcome dialog did not appear
    }

    const blendLink = page.getByRole("link", { name: "Blend" }).first();
    await expect(blendLink).toBeVisible();
    await blendLink.click();
    await page.waitForURL(/\/student\/blend$/);

    // Legacy /student/canvas and /student/studio redirect to /student/blend
    await page.goto("/student/canvas");
    await page.waitForURL(/\/student\/blend$/);
    await page.goto("/student/studio");
    await page.waitForURL(/\/student\/blend$/);
  });

  await test.step("First-time Blend Guide opens and can be stepped through & dismissed", async () => {
    const tourHeading = page.getByRole("heading", { name: "Welcome to Blend" });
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

    // Add a Slider tile, set its symbol to V and value to 24, and wire it into Ohm's Law input V
    await page.getByRole("button", { name: "Add slider variable tile" }).click();
    const symbolInput = page.getByRole("textbox", { name: "Variable symbol" }).last();
    await symbolInput.fill("V");
    const sliderNumInput = page.getByRole("spinbutton", { name: "Slider value" }).last();
    await sliderNumInput.fill("24");
    await page.getByRole("button", { name: "Wire output V" }).last().click();
    await page.getByRole("button", { name: "Connect input V" }).last().click();
    await expect(page.getByRole("button", { name: "Input V wired from V" }).last()).toBeVisible();

    // Add a Note tile and write content
    await page.getByRole("button", { name: "Add note tile" }).click();
    const noteBody = page.locator('[aria-label="Derivation Note"]').last();
    await noteBody.click();
    await page.keyboard.type("E2E note: V = I * R");

    // Auto-format and Fit-to-View run cleanly
    await page.getByRole("button", { name: "Auto-format layout" }).click();
    await page.getByRole("button", { name: "Fit canvas to view" }).click();
  });

  await test.step("Blend options, SVG export, and Save persist across reload", async () => {
    // In `next dev`, the Next.js dev-tools N badge floats in the top-right corner over the ⋮ button.
    await page.addStyleTag({ content: "nextjs-portal { pointer-events: none !important; }" });
    await page.getByRole("button", { name: "Blend options" }).click();
    const snapToggle = page.getByRole("menuitemcheckbox", { name: /Snap to grid/i });
    await expect(snapToggle).toHaveAttribute("aria-checked", "false");
    await snapToggle.click();
    await expect(snapToggle).toHaveAttribute("aria-checked", "true");
    await snapToggle.click();
    await expect(snapToggle).toHaveAttribute("aria-checked", "false");

    // Export diagram as SVG triggers a download cleanly
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Save diagram as SVG" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.svg$/);

    // Rename & save blend, then reload and verify persistence (including note content)
    const blendName = `E2E Blend ${Date.now()}`;
    const titleInput = page.getByRole("textbox", { name: "Blend title" });
    await titleInput.fill(blendName);
    await page.getByRole("button", { name: "Save unsaved changes", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Saved/i })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("textbox", { name: "Blend title" })).toHaveValue(blendName);
    await expect(page.getByText("E2E note: V = I * R").last()).toBeVisible();
    // Tour should NOT reopen after reload
    await expect(page.getByRole("heading", { name: "Welcome to Blend" })).toBeHidden();
  });

  await test.step("Templates create a new blend and Saved Blends manager can switch and delete", async () => {
    await page.getByRole("button", { name: "Load a physics template" }).click();
    await page.getByRole("menuitem", { name: /Incline Forces & Kinematics/i }).click();
    await expect(
      page.getByRole("heading", { name: /Load .*Incline Forces & Kinematics/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: "New blend" }).click();
    await expect(page.getByText("Incline Free-Body Diagram").first()).toBeVisible();

    // Save the second blend, then open Saved Blends manager and delete it
    await page.getByRole("button", { name: "Save unsaved changes", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Saved/i })).toBeVisible();

    await page.getByRole("button", { name: "Switch or manage saved blends" }).click();
    await expect(page.getByText("Incline Forces & Kinematics").first()).toBeVisible();
    await page
      .getByRole("button", { name: "Delete saved blend Incline Forces & Kinematics" })
      .first()
      .click();
    await page.keyboard.press("Escape");
  });

  expect(errors, "uncaught errors in the browser").toEqual([]);
  await context.close();
});
