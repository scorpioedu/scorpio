import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`homepage class report and vector question at ${width}px`, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const hero = page.locator("#home");
    const report = hero.getByRole("heading", { name: /8 of 22 students/ });
    const open = hero.getByRole("button", { name: "See the question" });
    await expect(report).toBeVisible();
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText(
      "Assign AP Physics problems. See what to reteach.",
    );
    await expect(hero.getByText("Sample class report")).toBeVisible();
    await expect(hero.locator('a[href="/demos/teacher"]')).toHaveCount(0);
    await expect(page.locator("#warm-ups")).toHaveCount(0);
    if (width === 1440) {
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav.getByRole("link", { name: "Teacher demo" })).toHaveAttribute(
        "href",
        "/demos/teacher",
      );
    }
    await page.evaluate(() => document.fonts.ready);
    const join = hero.getByRole("link", { name: "Join a class" });
    await expect(join).toHaveAttribute("href", "/join");
    const actionsBottom = await join.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(await report.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(
      actionsBottom,
    );
    await expect(open).toBeInViewport({ ratio: 1 });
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
  await page.goto("/");
  await expect(page.locator("#scorpio-intro")).toHaveCount(0);
  const hero = page.locator("#home");
  const report = hero.getByRole("heading", { name: /8 of 22 students/ });
  const loop = hero.getByRole("img", { name: /satellite orbits Earth clockwise/ });
  // The antennas face right at the marked point and left on the far side.
  const antennaDirection = () =>
    loop.locator("[data-satellite]").evaluate((satellite: SVGGElement) => satellite.getCTM()!.a);
  expect(await antennaDirection()).toBeGreaterThan(0);
  await report.hover();
  await expect(loop).toHaveAttribute("data-playing", "true");
  await expect.poll(antennaDirection).toBeLessThan(0);
  await expect(loop).toHaveAttribute("data-playing", "false");
  expect(await antennaDirection()).toBeGreaterThan(0);
  await expect(report).toBeVisible();
  await hero.getByRole("button", { name: "Replay satellite orbit" }).press("Enter");
  await expect(loop).toHaveAttribute("data-playing", "true");
});

test("Earth rotates independently of satellite replay and respects reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#home");
  const hero = page.locator("#home");
  const grid = hero.locator("[data-earth] path").first();
  const replay = hero.getByRole("button", { name: "Replay satellite orbit" });
  const initial = await grid.getAttribute("d");
  await expect.poll(() => grid.getAttribute("d")).not.toBe(initial);
  await expect(hero.getByRole("button", { name: /Earth rotation/ })).toHaveCount(0);
  const beforeReplay = await grid.getAttribute("d");
  await replay.press("Enter");
  await expect(hero.locator("svg[data-playing]")).toHaveAttribute("data-playing", "true");
  await expect.poll(() => grid.getAttribute("d")).not.toBe(beforeReplay);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(replay).toBeHidden();
  const still = await grid.getAttribute("d");
  await hero.getByRole("button", { name: "See the question" }).click();
  await expect(grid).toHaveAttribute("d", still!);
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
