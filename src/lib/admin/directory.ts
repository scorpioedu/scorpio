/**
 * The admin user directory: one row per person, joining their Scorpio profile, network, teacher and
 * Firebase Auth account. Pure, so it is unit tested; GET /api/admin/users does the reads.
 */
import { toMillis, type OrgRow, type UserRow } from "@/lib/admin/summaries";

export interface AuthAccount {
  email: string;
  name: string;
  photoURL?: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
  disabled: boolean;
  isAdmin: boolean;
}

/** "incomplete" is an Auth account that never finished signup (no users/{uid} profile). */
export type DirectoryRole = "teacher" | "student" | "other" | "incomplete";

export interface DirectoryUser {
  uid: string;
  name: string;
  email: string;
  photoURL?: string | null;
  role: DirectoryRole;
  /** Id of the profile picture they picked, if any (src/lib/avatars.ts). */
  avatar: string | null;
  isAdmin: boolean;
  disabled: boolean;
  networkName: string | null;
  /** For students: the teacher they are enrolled with. */
  teacherName: string | null;
  joinedAt: string | null;
  lastActiveAt: string | null;
}

export interface ProfileRow extends UserRow {
  displayName?: unknown;
  name?: unknown;
  email?: unknown;
  avatar?: unknown;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());
const latest = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : Math.max(a, b);

export function buildDirectory(
  profiles: ProfileRow[],
  orgs: OrgRow[],
  auth: Map<string, AuthAccount>,
): DirectoryUser[] {
  // Roster CSV imports write pending_invite placeholders to users/; they are not signed-up accounts.
  const realProfiles = profiles.filter((p) => p.status !== "pending_invite");
  const orgNames = new Map(orgs.map((o) => [o.id, str(o.name) || o.id]));
  const teachers = new Map(realProfiles.filter((p) => p.role === "teacher").map((p) => [p.id, p]));
  const nameOf = (p: ProfileRow) => str(p.displayName) || str(p.name) || auth.get(p.id)?.name || "";
  // Prefer the Auth email so email changes (updateEmail) are reflected even if Firestore lags.
  const emailOf = (p: ProfileRow) => auth.get(p.id)?.email || str(p.email) || "";

  const rows: DirectoryUser[] = realProfiles.map((p) => {
    const a = auth.get(p.id);
    const teacher = p.role === "student" ? teachers.get(str(p.teacherId)) : undefined;
    // Students often carry only teacherId, or stale orgs if their teacher joined one later.
    const orgId = teacher
      ? str(teacher.organizationId) || str(p.organizationId)
      : str(p.organizationId);
    return {
      uid: p.id,
      name: nameOf(p),
      email: emailOf(p),
      // Google photos are deprecated: only admin accounts keep theirs.
      photoURL: a?.isAdmin ? (a.photoURL ?? null) : null,
      role: p.role === "teacher" || p.role === "student" ? p.role : "other",
      avatar: str(p.avatar) || null,
      isAdmin: a?.isAdmin ?? false,
      disabled: a?.disabled ?? false,
      networkName: orgId ? (orgNames.get(orgId) ?? orgId) : null,
      teacherName: teacher ? nameOf(teacher) || emailOf(teacher) || null : null,
      joinedAt: iso(toMillis(p.createdAt) ?? toMillis(a?.createdAt)),
      lastActiveAt: iso(latest(toMillis(p.lastLoginAt), toMillis(a?.lastActiveAt))),
    };
  });

  const known = new Set(realProfiles.map((p) => p.id));
  for (const [uid, a] of auth) {
    if (known.has(uid)) continue;
    rows.push({
      uid,
      name: a.name,
      email: a.email,
      photoURL: a.isAdmin ? (a.photoURL ?? null) : null,
      role: "incomplete",
      avatar: null,
      isAdmin: a.isAdmin,
      disabled: a.disabled,
      networkName: null,
      teacherName: null,
      joinedAt: a.createdAt,
      lastActiveAt: a.lastActiveAt,
    });
  }
  return rows;
}

// ─── Filtering and sorting ───────────────────────────────────────────────────

export type RoleFilter = "everyone" | DirectoryRole;
export type SortKey = "name" | "joinedAt" | "lastActiveAt";

export function filterUsers(users: DirectoryUser[], role: RoleFilter, query = "") {
  const q = query.trim().toLowerCase();
  return users.filter(
    (u) =>
      (role === "everyone" || u.role === role) &&
      (!q ||
        [u.name, u.email, u.networkName, u.teacherName].some((v) => v?.toLowerCase().includes(q))),
  );
}

/** Dates sort newest first and names A to Z unless reversed. Missing values always go last. */
export function sortUsers(users: DirectoryUser[], key: SortKey, reversed = false) {
  const value = (u: DirectoryUser) => (key === "name" ? u.name || u.email : u[key]);
  const ascending = (key === "name") !== reversed;
  return [...users].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (!x || !y) return x ? -1 : y ? 1 : 0;
    // ISO dates of one format compare correctly as text.
    const order = key === "name" ? x.localeCompare(y) : x < y ? -1 : x > y ? 1 : 0;
    return ascending ? order : -order;
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

export interface UserGroup {
  label: "Today" | "Yesterday" | "Earlier this week" | "Earlier this month";
  users: DirectoryUser[];
}

/** People who joined (or were last active) in the past 30 days, newest first, in the viewer's days. */
export function groupRecent(
  users: DirectoryUser[],
  by: "joinedAt" | "lastActiveAt",
  now = Date.now(),
): UserGroup[] {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  // Through setDate, so "yesterday" stays right on the days the clocks change.
  const daysBack = (n: number) => new Date(midnight).setDate(midnight.getDate() - n);
  const buckets: [UserGroup["label"], number][] = [
    ["Today", daysBack(0)],
    ["Yesterday", daysBack(1)],
    ["Earlier this week", daysBack(6)],
    ["Earlier this month", daysBack(29)],
  ];
  const groups: UserGroup[] = buckets.map(([label]) => ({ label, users: [] }));
  for (const u of sortUsers(users, by)) {
    const t = toMillis(u[by]);
    const i = t == null ? -1 : buckets.findIndex(([, from]) => t >= from);
    if (i >= 0) groups[i].users.push(u);
  }
  return groups.filter((g) => g.users.length > 0);
}

export const countSince = (
  users: DirectoryUser[],
  key: "joinedAt" | "lastActiveAt",
  days: number,
  now = Date.now(),
) => users.filter((u) => now - (toMillis(u[key]) ?? -Infinity) <= days * DAY_MS).length;
