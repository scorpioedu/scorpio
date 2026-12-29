import { expect, test } from "@playwright/test";
import { activityPath, library, pdfPath, warmUps } from "../src/data/warm-ups";

test("the public library and the private teacher portal have separate access", async ({
  page,
  request,
}) => {
  const response = await page.goto(library);
  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()).toBeNull();
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const item of warmUps) {
    await expect(page.getByRole("link", { name: item.title })).toHaveAttribute(
      "href",
      activityPath(item),
    );
    expect(sitemap).toContain(`https://scorpioedu.org${activityPath(item)}`);
  }
  for (const path of ["/teacher", "/teacher/print", "/teacher/courses"]) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(new URL(r.headers().location, r.url()).pathname).toBe("/login");
  }
});

for (const item of warmUps) {
  test(`${item.topic} projects a fresh vote and prints only the worksheet`, async ({
    page,
    request,
  }) => {
    const path = activityPath(item);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(response?.request().redirectedFrom()).toBeNull();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://scorpioedu.org${path}`,
    );
    for (const role of ["student", "teacher"] as const) {
      const r = await request.get(pdfPath(item, role), { maxRedirects: 0 });
      expect(r.status()).toBe(200);
      expect(r.headers()["content-type"]).toContain("application/pdf");
    }
    const guide = page.locator("#guide");
    await expect(guide).toBeHidden();
    await page.getByRole("button", { name: "Teacher guide" }).click();
    await expect(guide).toBeVisible();
    await expect(guide.locator("dd")).toHaveCount(3);
    await expect(guide.locator("a[target]")).toHaveAttribute("href", item.lesson);
    await page.emulateMedia({ media: "print" });
    await expect(guide).toBeHidden();
    await expect(page.locator("[data-student-sheet]")).toContainText(item.exit);
    await page.emulateMedia({ media: "screen" });
    const project = page.getByRole("button", { name: "Project question" });
    await project.focus();
    await page.keyboard.press("Enter");
    const screen = page.getByRole("dialog");
    await expect(screen).toBeVisible();
    await expect(screen).toContainText(item.vote);
    await expect(screen).not.toContainText(item.reason);
    await page.keyboard.press("Tab");
    await expect(screen.getByText("Reveal solution")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(screen).toContainText(item.reason);
    await page.keyboard.press("Escape");
    await expect(guide).toBeHidden();
    await expect(project).toBeFocused();
    await project.click();
    await expect(screen).not.toContainText(item.reason);
    await screen.getByRole("button", { name: /Exit/ }).click();

    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
      history.replaceState(null, "", location.pathname + "?extra=1#test");
    });
    await page.getByText("Copy activity link").click();
    const clean = new URL(path, page.url()).href;
    await expect(page.getByRole("textbox")).toHaveValue(clean);
    await page.goto(clean);
    await expect(guide).toBeHidden();
    await expect(screen).toBeHidden();
    await page.goto(item.lesson);
    await expect(page.locator("#guide-try-it")).toHaveCount(1);
    await expect(page.locator(`main a[href="${path}"]`)).toHaveCount(1);
  });
}
