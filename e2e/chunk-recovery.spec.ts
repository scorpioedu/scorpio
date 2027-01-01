import { expect, test, type Page } from "@playwright/test";

const lesson = "/lessons/ap-physics-2/unit-14";
const globalError = /\/_next\/static\/chunks\/app\/global-error-[a-f0-9]+\.js(?:\?|$)/;

async function observe(page: Page) {
  const documents: string[] = [];
  const attempts: URL[] = [];
  const reports: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      documents.push(request.url());
    }
    if (globalError.test(request.url())) attempts.push(new URL(request.url()));
  });
  await page.route("**/api/error-report", (route) => {
    reports.push(route.request().postDataJSON().name);
    return route.fulfill({ status: 204 });
  });
  return { documents, attempts, reports };
}

// The dev server serves unversioned scripts with a different loader. CI runs next build --webpack.
if (process.env.CI || process.env.SCORPIO_BUILD_DIR === ".next-e2e") {
  test("a missing app chunk retries once in place and the lesson becomes interactive", async ({
    page,
  }) => {
    const { documents, attempts, reports } = await observe(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(globalError, (route) => route.fulfill({ status: 404 }), { times: 1 });
    await page.route("**/api/study/problems?*", (route) =>
      route.fulfill({ json: { problems: [], total: 0 } }),
    );
    await page.goto(lesson);
    await expect.poll(() => attempts.length).toBe(2);
    const expected = new URL(attempts[0]);
    expected.searchParams.set("retry", "1");
    expect(attempts[1].href).toBe(expected.href);
    await page.getByRole("button", { name: "Try 5 practice problems" }).click();
    await expect(page.getByText(/No practice problems for this unit/)).toBeVisible();
    expect(documents).toHaveLength(1);
    expect(reports).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("a stale app chunk leaves a manual recovery path and still reports the failure", async ({
    page,
  }) => {
    const { documents, attempts, reports } = await observe(page);
    await page.route(globalError, (route) => route.fulfill({ status: 404 }));
    await page.goto(lesson);
    const notice = page.locator("#chunk-recovery");
    await expect(notice).toContainText("unsaved work");
    await expect.poll(() => reports).toContain("ChunkLoadError");
    expect(attempts).toHaveLength(2);
    expect(documents).toHaveLength(1);
    await page.unroute(globalError);
    await notice.getByRole("button", { name: "Reload page" }).click();
    await expect.poll(() => documents.length).toBe(2);
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("going offline mid-load waits for a manual reload and preserves input", async ({
    page,
    context,
  }) => {
    const { documents, attempts } = await observe(page);
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(globalError, async (route) => {
      await held;
      await route.abort("internetdisconnected");
    });
    try {
      await page.goto(lesson, { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        const draft = document.createElement("textarea");
        draft.value = "Unsaved example";
        document.body.append(draft);
      });
      await context.setOffline(true);
      release();
      const notice = page.locator("#chunk-recovery");
      const reload = notice.getByRole("button", { name: "Reload page" });
      await expect(notice).toContainText("offline");
      await expect(reload).toBeDisabled();
      await context.setOffline(false);
      await expect(reload).toBeEnabled();
      await notice.getByRole("button", { name: "Dismiss" }).click();
      await expect(page.locator("textarea").last()).toHaveValue("Unsaved example");
      expect(attempts).toHaveLength(1);
      expect(documents).toHaveLength(1);
    } finally {
      release();
      await context.setOffline(false);
    }
  });

  test("the login error boundary can reload a missing page module", async ({ page }) => {
    const { reports } = await observe(page);
    const script = /\/_next\/static\/chunks\/app\/login\/page-[a-f0-9]+\.js(?:\?|$)/;
    await page.route(script, (route) => route.fulfill({ status: 404 }));
    await page.goto("/login");
    await expect(page.getByText(/Copy any unsaved work/)).toBeVisible();
    await expect.poll(() => reports).toContain("ChunkLoadError");
    await page.unroute(script);
    await page.getByRole("button", { name: "Reload page" }).click();
    await expect(page.locator("#student-email")).toBeVisible();
  });
}
