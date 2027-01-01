import { expect, test, type Page } from "@playwright/test";
import { withLoginReport } from "./login-verification";

// The emulator build skips App Check. Replay only its network signals through
// Playwright. The form, password check, cookie and portal use the local app.
const script = "https://www.google.com/recaptcha/enterprise.js?render=PRIVATE";
const exchange =
  "https://content-firebaseappcheck.googleapis.com/v1/projects/demo/apps/demo:exchangeRecaptchaEnterpriseToken?key=PRIVATE";

async function provider(page: Page, status: number) {
  await page.route(script, (route) =>
    route.fulfill({ contentType: "application/javascript", body: "/* test loader */" }),
  );
  await page.route(exchange, (route) =>
    route.fulfill({ status, headers: { "Access-Control-Allow-Origin": "*" }, body: "PRIVATE" }),
  );
  await page.addScriptTag({ url: script });
  await page.evaluate(async (url) => {
    await fetch(url, { method: "POST", body: "PRIVATE" });
  }, exchange);
}

async function submit(page: Page, password: string) {
  await page.locator("#student-email").fill("student@demo.test");
  await page.locator("#student-password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a blocked reCAPTCHA loader records no exchange or sign-in attempt", async ({ page }) => {
  const report = await withLoginReport(page, "student", async () => {
    await page.goto("/login");
    await page.route(script, (route) => route.abort());
    await expect(page.addScriptTag({ url: script })).rejects.toThrow();
  });
  expect(report).toMatchObject({
    recaptcha: [{ status: "failed" }],
    exchange: [],
    signIn: { attempts: [], portal: false, success: false },
  });
});

test("a denied App Check exchange stays visible beside a successful sign-in", async ({ page }) => {
  const report = await withLoginReport(page, "student", async () => {
    await page.goto("/login");
    await provider(page, 403);
    await submit(page, "demo-student-pass");
    await expect(page).toHaveURL(/\/student(\?|$)/);
  });
  expect(report).toMatchObject({
    recaptcha: [{ status: 200 }],
    exchange: [{ status: 403 }],
    signIn: {
      attempts: [{ password: { status: 200 }, session: { status: 200 } }],
      portal: true,
      success: true,
    },
  });
  expect(JSON.stringify(report)).not.toMatch(/PRIVATE|@demo|demo-student-pass|https?:/);
});

test("a successful exchange cannot mask a rejected password", async ({ page }) => {
  const report = await withLoginReport(page, "student", async () => {
    await page.goto("/login");
    await provider(page, 200);
    await submit(page, "not-the-demo-password");
    await expect(page.getByText("Invalid email or password")).toBeVisible();
  });
  expect(report.exchange).toMatchObject([{ status: 200 }]);
  expect(report.signIn).toMatchObject({
    attempts: [{ password: { status: 400 } }],
    portal: false,
    success: false,
  });
  expect(report.signIn.attempts[0].session).toBeUndefined();
});

test("leaving login after exchange headers preserves the HTTP verdict", async ({ page }) => {
  const report = await withLoginReport(page, "student", async () => {
    await page.goto("/login");
    await provider(page, 403);
    // Navigation can interrupt the unread body after fetch has returned.
    await page.goto("about:blank");
  });
  expect(report.exchange).toMatchObject([{ status: 403 }]);
  expect(report.signIn.attempts).toEqual([]);
});
