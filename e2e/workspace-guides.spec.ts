import { expect, test } from "@playwright/test";

for (const { role, trigger, title } of [
  { role: "teacher", trigger: "Guide", title: "Teacher guide" },
  { role: "student", trigger: "Help", title: "How Scorpio is laid out" },
]) {
  test(`${role} guide opens on Home again after leaving midway`, async ({ page }) => {
    // Model a returning class member. The first-visit welcome has its own onboarding test
    // and otherwise opens over the guide as enrollment finishes loading.
    if (role === "student") {
      await page.addInitScript(() =>
        localStorage.setItem("scorpio-class-welcomed:demo-course", "1"),
      );
    }
    await page.goto("/login");
    if (role === "teacher") await page.getByRole("tab", { name: "Teacher" }).click();
    await page.locator(`#${role}-email`).fill(`${role}@demo.test`);
    await page.locator(`#${role}-password`).fill(`demo-${role}-pass`);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
    await page.locator(`#${role}-password`).press("Enter");
    await page.waitForURL((url) => url.pathname === "/" + role);

    const open = page.getByRole("button", { name: trigger, exact: true });
    const guide = page.getByRole("dialog", { name: title, exact: true });
    const home = guide.getByRole("heading", { name: "1. Home", exact: true });
    await open.click();
    await expect(home).toBeVisible();
    await guide.getByRole("button", { name: "Next" }).click();
    await expect(guide.getByRole("heading", { name: /^2\./ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(guide).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await expect(home).toBeVisible();
    await expect(guide.getByRole("button", { name: "Previous" })).toBeDisabled();
  });
}
