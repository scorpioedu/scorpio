import { expect, test as base, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { defaultNotebookId } from "../src/lib/notebook-ids";

type Student = {
  uid: string;
  db: Firestore;
  signIn: (page: Page) => Promise<void>;
};

const test = base.extend<{ student: Student }>({
  student: async ({ baseURL }, runTest) => {
    process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:29099";
    if (
      !baseURL?.startsWith("http://localhost:") ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:29099" ||
      process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:28080"
    )
      throw new Error("Isolated local Firebase emulators required");
    const uid = randomUUID();
    const email = uid + "@demo.test";
    const password = randomUUID();
    const app = initializeApp({ projectId: "demo-scorpio" }, uid);
    const db = getFirestore(app);
    const auth = getAuth(app);
    const profile = db.collection("users").doc(uid);
    const errors: string[] = [];
    const signIn = async (page: Page) => {
      page.on("pageerror", (err) => errors.push(err.message));
      page.on("console", (msg) => {
        if (msg.text().includes("Uncaught Error in snapshot listener")) errors.push(msg.text());
      });
      await page.goto("/login");
      await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
      await page.locator("#student-email").fill(email);
      await page.locator("#student-password").fill(password);
      await page.locator("#student-password").press("Enter");
      await page.waitForURL(/\/student$/);
      await expect(page.getByLabel("Class code", { exact: true })).toBeVisible();
    };
    try {
      await auth.createUser({ uid, email, password, emailVerified: true });
      await auth.setCustomUserClaims(uid, { role: "student" });
      await profile.create({
        displayName: "Notebook Test",
        role: "student",
        email,
        createdAt: new Date(),
      });
      await runTest({ uid, db, signIn });
      expect(errors).toEqual([]);
    } finally {
      const notebooks = await db.collection("notebooks").where("studentId", "==", uid).get();
      const cleanup = db.batch();
      for (const doc of notebooks.docs) cleanup.delete(doc.ref);
      cleanup.delete(db.collection("notebooks").doc(uid));
      cleanup.delete(profile);
      await cleanup.commit();
      await auth.deleteUser(uid);
      await deleteApp(app);
    }
  },
});

const editor = (page: Page) => page.locator('.tiptap[contenteditable="true"]');
async function markdown(page: Page) {
  await page.getByRole("combobox", { name: "Editor format" }).click();
  await page.getByRole("option", { name: "Markdown", exact: true }).click();
  return page.getByRole("textbox", { name: "Markdown notes editor" });
}

test("two devices opening legacy notes create one notebook and preserve the source", async ({
  student,
  page,
  browser,
}) => {
  const { db, uid, signIn } = student;
  const legacy = db.collection("notebooks").doc(uid);
  const content = "# Collision notes\n\nImpulse equals change in momentum.";
  await legacy.create({ content, createdAt: new Date(1700000000000) });
  const source = (await legacy.get()).data();
  const second = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await Promise.all([signIn(page), signIn(second)]);
    await Promise.all([page.goto("/student/notebook"), second.goto("/student/notebook")]);
    for (const device of [page, second]) {
      await expect(editor(device)).toContainText("Impulse equals change in momentum.");
      await expect(device.getByText("Notebook unavailable")).toHaveCount(0);
    }
    const current = db.collection("notebooks").doc(defaultNotebookId(uid));
    expect((await current.get()).get("content")).toEqual(content);
    const updated = "Saved after migration";
    await (await markdown(page)).fill(updated);
    await expect(editor(second)).toContainText(updated);
    await second.reload();
    await expect(editor(second)).toContainText(updated);
    expect((await current.get()).get("content")).toBe(updated);
    expect((await db.collection("notebooks").where("studentId", "==", uid).get()).size).toBe(1);
    expect((await legacy.get()).data()).toEqual(source);
  } finally {
    await second.close();
  }
});

test("an empty offline cache offers retry without creating a second notebook", async ({
  student,
  page,
}) => {
  const { db, uid, signIn } = student;
  const content = "Saved on the server before going offline";
  const doc = db.collection("notebooks").doc();
  await doc.create({
    studentId: uid,
    content,
    title: "Motion",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await signIn(page);
  const firestore = (url: URL) => url.port === "28080";
  // Leave the student session online so the portal can open. Drop notebook listens only.
  await page.route(firestore, (route) =>
    route.request().postData()?.includes("notebooks")
      ? route.abort("internetdisconnected")
      : route.continue(),
  );
  await page.getByRole("button", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "Notebook", exact: true }).click();
  await expect(page.getByText("Notebook unavailable")).toBeVisible();
  expect((await db.collection("notebooks").doc(defaultNotebookId(uid)).get()).exists).toBe(false);
  // Keep the outage in place until the click. Otherwise Firestore can reconnect
  // automatically and replace the retry button before Playwright can press it.
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.unroute(firestore);
  await expect(editor(page)).toContainText(content);
  expect((await db.collection("notebooks").where("studentId", "==", uid).get()).size).toBe(1);
});

test("edits made while an offline save is pending survive reconnect and reload", async ({
  student,
  page,
}) => {
  await student.signIn(page);
  await page.goto("/student/notebook");
  await expect(editor(page)).toBeVisible();
  await expect(page.getByLabel("Notebook title")).toHaveValue("My Research Notebook");
  const raw = await markdown(page);
  const latest = "Later changes must survive the first save";
  await page.context().setOffline(true);
  try {
    await raw.fill("First save");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await raw.fill(latest);
  } finally {
    await page.context().setOffline(false);
  }
  const ref = student.db.collection("notebooks").doc(defaultNotebookId(student.uid));
  await expect.poll(async () => (await ref.get()).get("content"), { timeout: 18000 }).toBe(latest);
  await page.reload();
  await expect(editor(page)).toContainText(latest);
});

test("switching notebooks with unsaved changes keeps each edit in its own notebook", async ({
  student,
  page,
}) => {
  const { db, uid, signIn } = student;
  const first = db.collection("notebooks").doc();
  const second = db.collection("notebooks").doc();
  const common = { studentId: uid, createdAt: new Date(1700000000000) };
  await first.create({ ...common, title: "Forces", content: "Force", updatedAt: new Date() });
  await second.create({
    ...common,
    title: "Waves",
    content: "Period",
    updatedAt: common.createdAt,
  });
  await signIn(page);
  await page.goto("/student/notebook");
  await expect(editor(page)).toContainText("Force");
  const raw = await markdown(page);
  await raw.fill("Work and energy");
  await page.getByRole("button", { name: /^Waves/ }).click();
  await expect(raw).toHaveValue("Period");
  await raw.fill("Frequency");
  await page.getByRole("button", { name: /^Forces/ }).click();
  await expect(raw).toHaveValue("Work and energy");
  expect((await first.get()).get("content")).toBe("Work and energy");
  expect((await second.get()).get("content")).toBe("Frequency");
});
