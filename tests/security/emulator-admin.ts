import { getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

/** The security suites use real Firestore against the emulator and mock only Auth. */
export function emulatorAdmin() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Emulator required");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-scorpio-security" });
  return { adminDb: getFirestore(app), adminFieldWithValue: FieldValue };
}
