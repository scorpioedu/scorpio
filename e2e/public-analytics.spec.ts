import { test, expect, type Page } from "@playwright/test";

// Offline stand-in for Vercel's hosted script. Exercise the installed SDK and its
// actual queue and beforeSend callback. No production analytics service is contacted.
const collector = `
  let filter;
  window.va = (kind, data) => {
    if (kind === "beforeSend") filter = data;
    if (kind === "pageview" || kind === "event") {
      const result = filter({type: kind, url: location.href});
      if (result) fetch("/_vercel/insights/view", {method:"POST",body:JSON.stringify({o:result.url, dp:data.route})});
    }
  };
  for (const args of window.vaq || []) window.va(...args);
`;

async function observe(page: Page) {
  const scripts: string[] = [];
  const views: string[] = [];
  const requests: string[] = [];
  await page.route("**/_vercel/insights/**", async (route) => {
    const req = route.request();
    requests.push(JSON.stringify([req.url(), req.headers().referer, req.postData()]));
    if (req.url().endsWith("/script.js")) {
      scripts.push(req.url());
      return route.fulfill({ contentType: "application/javascript", body: collector });
    }
    views.push(req.postData() ?? "");
    await route.fulfill({ status: 204 });
  });
  return { scripts, views, requests };
}

test("public visits contain only canonical paths across client navigation and back", async ({
  page,
  baseURL,
}) => {
  const { scripts, views, requests } = await observe(page);
  const path = "/teachers/resources/cart-collisions";
  await page.goto(path + "?email=SECRET&teacherInvite=SECRET#SECRET");
  await expect.poll(() => views.length).toBe(1);
  await expect(page.locator('script[src*="/_vercel/insights/"]')).toHaveAttribute(
    "data-disable-auto-track",
    "1",
  );
  await page.getByRole("link", { name: "Request teacher access", exact: true }).click();
  await expect(page.locator("#req-message")).toBeVisible();
  await page.locator("#req-message").fill("SECRET");
  await page.evaluate(() => window.va?.("event", { name: "SECRET" }));
  await page.goBack();
  await expect.poll(() => views.length).toBe(2);
  expect(scripts).toHaveLength(1);
  for (const data of views) expect(JSON.parse(data)).toEqual({ o: baseURL + path, dp: path });
  expect(requests.join(" ")).not.toContain("SECRET");
});

test("direct private, invitation, shared and unknown URLs never load the analytics script", async ({
  page,
}) => {
  const { requests } = await observe(page);
  for (const path of [
    "/request-access",
    "/join",
    "/join/network/SECRET",
    "/study/share/SECRET",
    "/teacher/grades",
    "/student",
    "/admin",
    "/teachers/resources/SECRET",
    "/lessons/SECRET",
  ]) {
    await page.goto(path + "?token=SECRET");
    await page.waitForLoadState("load");
    await expect(page.locator("body")).not.toBeEmpty();
  }
  await page.goto("/login");
  await expect(page.getByRole("link", { name: /Forgot password/i })).toBeVisible();
  expect(requests).toEqual([]);
});

test("detailed referrers and persisted attribution suppress views", async ({ page }) => {
  const { requests } = await observe(page);
  await page.goto("/pricing", { referer: "https://school.test/invite/SECRET?code=SECRET" });
  expect(await page.evaluate(() => document.referrer)).toContain("SECRET");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem("__va_attribution", JSON.stringify({ userId: "SECRET" })),
  );
  await page.goto("/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  expect(requests).toEqual([]);
});
