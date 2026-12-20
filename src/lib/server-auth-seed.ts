import "server-only";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "./firebase-admin";
import type { UserRole } from "./types";

export interface AuthSeed {
  uid: string;
  role: UserRole;
  profile: {
    displayName?: string;
    name?: string;
    email?: string;
    avatar?: string | null;
  };
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  "teacher",
  "student",
  "school_admin",
  "super_admin",
]);

/**
 * Verifies the `__session` cookie on the server and loads the sidebar identity so
 * portal layouts can hydrate immediately on frame 1.
 *
 * Fails closed and never throws: returns `null` on missing/invalid cookie,
 * revoked session, missing profile, invalid role, or role mismatch.
 */
export async function getServerAuthSeed(expectedRole?: UserRole): Promise<AuthSeed | null> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get("__session")?.value;
    if (!session) return null;

    const token = session.startsWith("{") ? JSON.parse(session)?.token : session;
    if (typeof token !== "string" || !token) return null;

    const decoded = await adminAuth.verifySessionCookie(token, true);
    const snap = await adminDb.collection("users").doc(decoded.uid).get();
    if (!snap.exists) return null;

    const rawProfile = snap.data();
    if (!rawProfile || typeof rawProfile !== "object") return null;

    const role = rawProfile.role;
    if (typeof role !== "string" || !VALID_ROLES.has(role as UserRole)) {
      return null;
    }

    if (expectedRole && role !== expectedRole) {
      return null;
    }

    const { displayName, name, email, avatar } = rawProfile;
    return {
      uid: decoded.uid,
      role: role as UserRole,
      profile: {
        displayName: typeof displayName === "string" ? displayName : undefined,
        name: typeof name === "string" ? name : undefined,
        email: typeof email === "string" ? email : undefined,
        avatar: typeof avatar === "string" || avatar === null ? avatar : undefined,
      },
    };
  } catch {
    return null;
  }
}
