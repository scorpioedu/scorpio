import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`homepage class report and vector question at ${width}px`, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const hero = page.locator("#home");
    const report = hero.getByRole("heading", { name: /8 of 22 students/ });
    const open = hero.getByRole("button", { name: "See the question" });
    await expect(report).toBeVisible();
    await expect(hero.getByText("Sample class report")).toHaveCount(0);
    await expect(hero.getByText("What to review")).toHaveCount(0);
    await expect(hero.getByText("8 chose zero")).toBeVisible();
    await expect(hero.getByRole("button", { name: /Switch to/i })).toHaveCount(0);
    await expect(hero.getByText("14 chose inward")).toBeVisible();
    await open.press("Enter");

    const question = hero.getByRole("heading", { name: /far right of the orbit/ });
    await expect(question).toBeFocused();
    await expect(report).toBeHidden();
    const feedback = hero.getByRole("status");
    await expect(feedback).toContainText("Circular orbit at constant speed");
    // macOS WebKit uses Option+Tab to include native buttons in keyboard navigation.
    const allControls = browserName === "webkit" && process.platform === "darwin";
    await page.keyboard.press(allControls ? "Alt+Tab" : "Tab");
    const first = hero.getByRole("button", { name: "Velocity down, acceleration zero" });
    await expect(first).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(feedback).toContainText("direction of motion");
    await hero.getByRole("button", { name: "Velocity left, acceleration left" }).click();
    await expect(feedback).toContainText("Gravity pulls toward Earth");
    await hero.getByRole("button", { name: "Velocity left, acceleration zero" }).click();
    await expect(feedback).toContainText("Trace the orbit clockwise");

    const correct = hero.getByRole("button", { name: "Velocity down, acceleration left" });
    await correct.click();
    await expect(feedback).toContainText("Correct.");
    await expect(correct).toHaveAttribute("aria-pressed", "true");
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await hero.getByRole("button", { name: "Class report" }).click();
    await expect(report).toBeFocused();
    await open.click();
    await expect(feedback).toContainText("Circular orbit at constant speed");
    await expect(correct).toHaveAttribute("aria-pressed", "false");
  });
}

test("hover runs one lap, then the diagram can replay without changing the report", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#home");
  const hero = page.locator("#home");
  const report = hero.getByRole("heading", { name: /8 of 22 students/ });
  const loop = hero.getByRole("img", { name: /satellite orbits Earth clockwise/ });
  await report.hover();
  await expect(loop).toHaveAttribute("data-playing", "true");
  await expect(loop).toHaveAttribute("data-playing", "false");
  await expect(report).toBeVisible();
  await hero.getByRole("button", { name: "Replay satellite orbit" }).press("Enter");
  await expect(loop).toHaveAttribute("data-playing", "true");
});

test.describe("touchscreen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("tap plays the satellite orbit unless motion is reduced", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/#home");
    const hero = page.locator("#home");
    const loop = hero.getByRole("img", { name: /satellite orbits Earth clockwise/ });
    await expect(loop).toHaveAttribute("data-playing", "false");
    const replay = hero.getByRole("button", { name: "Replay satellite orbit" });
    await replay.tap();
    await expect(loop).toHaveAttribute("data-playing", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(replay).toBeHidden();
    await expect(loop).toHaveAttribute("data-playing", "false");
  });
});
