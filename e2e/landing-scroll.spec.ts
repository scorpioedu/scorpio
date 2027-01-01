import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test.describe(`walkthrough at ${width}px`, () => {
    test.use({ hasTouch: width === 390 });
    test("scrolling follows all four steps and still allows direct selection", async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/#home");
      const tabs = page.getByRole("tablist", { name: "Steps" });
      await expect(tabs).toHaveAttribute(
        "aria-orientation",
        width === 390 ? "horizontal" : "vertical",
      );
      const stage = tabs.locator("..");
      await expect(stage).toHaveCSS("position", "sticky");
      // On mobile, the server already renders horizontal tabs before scroll handling is ready.
      await expect(stage).toHaveCSS("--step-progress", /.+/);
      await page.evaluate(() => document.fonts.ready);
      const { start, distance } = await stage.evaluate((el) => {
        const track = el.parentElement!;
        return {
          start: track.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(el).top),
          distance: track.clientHeight - el.clientHeight,
        };
      });
      expect(distance).toBeGreaterThan(0);
      for (const index of [0, 1, 2, 3, 1]) {
        await page.evaluate(
          (top) => window.scrollTo({ top, behavior: "instant" }),
          start + (distance * (index + 0.5)) / 4,
        );
        await expect(tabs.getByRole("tab").nth(index)).toHaveAttribute("aria-selected", "true");
        await expect(page.getByRole("tabpanel")).toBeInViewport({ ratio: 0.95 });
        await expect(tabs).toBeInViewport({ ratio: 1 });
      }
      const last = tabs.getByRole("tab").last();
      if (width === 390) await last.tap();
      else await last.click();
      await expect(last).toHaveAttribute("aria-selected", "true");
      await last.press("Home");
      await expect(tabs.getByRole("tab").first()).toBeFocused();
    });
  });
}

test("short screens and reduced motion skip the pinned walkthrough", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#home");
  const stage = page.getByRole("tablist", { name: "Steps" }).locator("..");
  await expect(stage).toHaveCSS("position", "static");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(stage).toHaveCSS("position", "sticky");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(stage).toHaveCSS("position", "static");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(stage).toHaveCSS("position", "static");
  await expect(page.locator("#home h1")).toHaveCSS("animation-name", "none");
  const free = page.locator('#pricing [data-halftone="free"]');
  await free.scrollIntoViewIfNeeded();
  await expect(free).toHaveCSS("opacity", "1");
  await expect(free.locator("> div")).toHaveCSS("animation-name", "none");
  expect(await stage.evaluate((el) => el.parentElement!.clientHeight - el.clientHeight)).toBe(0);
});

test("header and walkthrough work without toggleAttribute", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, "toggleAttribute", {
      configurable: true,
      value: undefined,
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const tabs = page.getByRole("tablist", { name: "Steps" });
  await expect(tabs.locator("..")).toHaveCSS("--step-progress", /.+/);
  await page.evaluate(() => window.scrollTo({ top: 540, behavior: "instant" }));
  await expect(page.locator("html")).toHaveAttribute("data-header-hidden", "");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(page.locator("html")).not.toHaveAttribute("data-header-hidden", "");
  expect(errors).toEqual([]);
});
