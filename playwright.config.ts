import { defineConfig, devices } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// End-to-end smoke test. Run it with `npm run test:e2e`, which starts the Firebase emulators on
// their own ports (firebase.e2e.json), seeds the demo accounts and then runs this config.
// It never talks to the real project: every Firebase variable below points at the emulators.
const PORT = Number(process.env.E2E_PORT || 3210);
const EMULATOR = { auth: "29099", firestore: "28080", storage: "29199" };

// The tests read the emulator's Firestore too (never a real project).
process.env.FIRESTORE_EMULATOR_HOST ??= `127.0.0.1:${EMULATOR.firestore}`;

// The Auth emulator's mail sink is Next's stdout. Workers inherit this path.
// Keep synthetic codes out of CI logs and uploaded Playwright artifacts.
const reuseServer = !process.env.CI && !!process.env.SCORPIO_E2E_LOG;
if (!process.env.SCORPIO_E2E_LOG) {
  const dir = mkdtempSync(join(tmpdir(), "scorpio-e2e-"));
  process.env.SCORPIO_E2E_LOG = join(dir, "server.log");
  process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
}

export default defineConfig({
  testDir: "e2e",
  // One flow, in order. Locally it runs against the dev server; in CI against a production build,
  // which is what ships and does not compile pages on demand on a slow runner.
  workers: 1,
  fullyParallel: false,
  timeout: process.env.CI ? 120_000 : 240_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 120_000,
    actionTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.CI
      ? `npx next build --webpack && npx next start -p ${PORT} >> "$SCORPIO_E2E_LOG"`
      : `npx next dev --webpack -p ${PORT} >> "$SCORPIO_E2E_LOG"`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: reuseServer,
    timeout: 900_000,
    env: {
      NEXT_PUBLIC_TEACHER_LOOKUP: "mock",
      AI_PROVIDER: "claude",
      NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
      NEXT_PUBLIC_PORTAL_FRONTLOADING: "on",
      NEXT_PUBLIC_FIREBASE_API_KEY: "demo-api-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-scorpio.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-scorpio",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-scorpio.appspot.com",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:000000000000:web:demo",
      NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT: EMULATOR.auth,
      NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_PORT: EMULATOR.firestore,
      NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_PORT: EMULATOR.storage,
      FIREBASE_PROJECT_ID: "demo-scorpio",
      FIRESTORE_EMULATOR_HOST: `127.0.0.1:${EMULATOR.firestore}`,
      FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${EMULATOR.auth}`,
      FIREBASE_STORAGE_EMULATOR_HOST: `127.0.0.1:${EMULATOR.storage}`,
      SCORPIO_BUILD_DIR: ".next-e2e",
    },
  },
});
