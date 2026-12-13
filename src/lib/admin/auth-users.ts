import { adminAuth } from "@/lib/firebase-admin";
import type { AuthAccount } from "@/lib/admin/directory";

const isoOf = (v: string | undefined | null) => (v ? new Date(v).toISOString() : null);

/** Every Firebase Auth account, keyed by uid. Small app: listUsers pages of 1000 are fine. */
export async function allAuthUsers() {
  const out = new Map<string, AuthAccount>();
  let pageToken: string | undefined;
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    for (const u of page.users) {
      out.set(u.uid, {
        email: u.email ?? "",
        name: u.displayName ?? "",
        photoURL: u.photoURL ?? null,
        createdAt: isoOf(u.metadata.creationTime),
        lastSignInAt: isoOf(u.metadata.lastSignInTime),
        // Refreshes happen while a session is open, so this is the best "last active" signal.
        lastActiveAt: isoOf(u.metadata.lastRefreshTime ?? u.metadata.lastSignInTime),
        disabled: u.disabled,
        isAdmin: u.customClaims?.admin === true,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);
  return out;
}
