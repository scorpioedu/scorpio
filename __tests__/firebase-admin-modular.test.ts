import { deleteApp, getApps } from "firebase-admin/app";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb, adminFieldWithValue } from "../src/lib/firebase-admin";

// Construct handles only. No reads, writes or requests to the emulators or production.
test("Admin services initialize lazily and share one app after loading the modular SDK", async () => {
  const env = jest.replaceProperty(process, "env", {
    ...process.env,
    FIREBASE_PROJECT_ID: "demo-scorpio",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  });
  try {
    expect(getApps()).toHaveLength(0);
    const collection = adminDb.collection;
    expect(collection("users").doc("fixture").path).toBe("users/fixture");
    expect(adminAuth.app.options.projectId).toBe("demo-scorpio");
    expect(adminFieldWithValue.serverTimestamp()).toBeInstanceOf(FieldValue);
    expect(getApps()).toEqual([adminAuth.app]);
  } finally {
    await Promise.all(getApps().map(deleteApp));
    env.restore();
  }
});
