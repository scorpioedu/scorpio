import { NextRequest } from "next/server";

const verifyIdToken = jest.fn();
const listUsers = jest.fn();
const collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};
const audits: Array<Record<string, unknown>> = [];
jest.mock("../src/lib/firebase-admin", () => ({
  adminAuth: {
    verifyIdToken: (...a: unknown[]) => verifyIdToken(...a),
    verifySessionCookie: jest.fn(),
    listUsers: (...a: unknown[]) => listUsers(...a),
  },
  adminDb: {
    collection: (name: string) => {
      let fields: string[] | undefined;
      const col = {
        add: async (d: Record<string, unknown>) => {
          if (name === "admin_audit") audits.push(d);
          return { id: "x" };
        },
        doc: () => ({ get: async () => ({ data: () => ({}) }) }),
        select: (...selected: string[]) => {
          fields = selected;
          return col;
        },
        get: async () => ({
          docs: (collections[name] ?? []).map(({ id, data }) => ({
            id,
            data: () => (fields ? Object.fromEntries(fields.map((key) => [key, data[key]])) : data),
          })),
        }),
      };
      return col;
    },
  },
}));

import { GET } from "../src/app/api/admin/users/route";
import {
  buildDirectory,
  countSince,
  filterUsers,
  groupRecent,
  sortUsers,
  type AuthAccount,
} from "../src/lib/admin/directory";

const NOW = new Date(2026, 10, 30, 12).getTime();
const at = (daysAgo: number, hour = 9) => new Date(2026, 10, 30 - daysAgo, hour).toISOString();
const account = (over: Partial<AuthAccount> = {}): AuthAccount => ({
  email: "",
  name: "",
  createdAt: null,
  lastSignInAt: null,
  lastActiveAt: null,
  disabled: false,
  isAdmin: false,
  ...over,
});

const users = buildDirectory(
  [
    {
      id: "t1",
      role: "teacher",
      displayName: "Dana Reyes",
      organizationId: "o1",
      createdAt: at(40),
      lastLoginAt: at(0),
    },
    { id: "s1", role: "student", displayName: "Sam", teacherId: "t1", createdAt: at(1) },
    { id: "s2", role: "student", createdAt: at(4) },
    {
      id: "s3",
      role: "student",
      name: "Legacy Name",
      email: "old@x.test",
      teacherId: "t1",
      organizationId: "old-org",
    },
    {
      id: "csv1",
      role: "student",
      status: "pending_invite",
      displayName: "CSV Import",
      email: "csv@x.test",
      teacherId: "t1",
      createdAt: at(0),
    },
    { id: "x", role: "researcher", displayName: "Zed" },
  ],
  [{ id: "o1", name: "Lincoln HS" }],
  new Map([
    [
      "t1",
      account({
        email: "dana@school.test",
        lastActiveAt: at(3),
        isAdmin: true,
      }),
    ],
    [
      "s2",
      account({
        email: "solo@x.test",
        name: "Solo",
        disabled: true,
        lastActiveAt: at(6),
      }),
    ],
    ["s3", account({ email: "new@x.test" })],
    ["new", account({ email: "half@x.test", createdAt: at(0), lastActiveAt: at(0) })],
  ]),
);
const by = (uid: string) => users.find((u) => u.uid === uid)!;
const ids = (list: { uid: string }[]) => list.map((u) => u.uid);

describe("buildDirectory", () => {
  it("gives a student their teacher's network", () => {
    expect(by("s1")).toMatchObject({ networkName: "Lincoln HS", teacherName: "Dana Reyes" });
    expect(by("s2")).toMatchObject({ networkName: null, teacherName: null });
  });
  it("fills gaps in the profile from the Auth account", () => {
    expect(by("s2")).toMatchObject({ name: "Solo", email: "solo@x.test", disabled: true });
    expect(by("t1")).toMatchObject({ email: "dana@school.test", isAdmin: true });
  });
  it("uses the later of profile login and Auth activity", () => {
    expect(by("t1").lastActiveAt).toBe(at(0));
  });
  it("lists Auth accounts with no profile once, as incomplete", () => {
    expect(users).toHaveLength(6);
    expect(by("new")).toMatchObject({ role: "incomplete", joinedAt: at(0) });
    expect(by("x").role).toBe("other");
  });
  it("excludes pending invites, uses legacy name and prefers Auth email and teacher org", () => {
    expect(users.find((u) => u.uid === "csv1")).toBeUndefined();
    expect(by("s3")).toMatchObject({
      name: "Legacy Name",
      email: "new@x.test",
      networkName: "Lincoln HS",
    });
  });
});

describe("filtering and sorting", () => {
  it("searches name, email, network and teacher within a role", () => {
    expect(ids(filterUsers(users, "everyone", "LINCOLN"))).toEqual(["t1", "s1", "s3"]);
    expect(ids(filterUsers(users, "student", "dana"))).toEqual(["s1", "s3"]);
    expect(ids(filterUsers(users, "incomplete"))).toEqual(["new"]);
  });
  it("sorts newest first, A to Z, reversed, and always puts unknowns last", () => {
    expect(ids(sortUsers(users, "joinedAt"))).toEqual(["new", "s1", "s2", "t1", "s3", "x"]);
    expect(ids(sortUsers(users, "joinedAt", true))).toEqual(["t1", "s2", "s1", "new", "s3", "x"]);
    expect(ids(sortUsers(users, "name"))).toEqual(["t1", "new", "s3", "s1", "s2", "x"]);
  });
});

describe("recent users", () => {
  it("groups by the viewer's calendar days and drops older people", () => {
    const groups = groupRecent(users, "joinedAt", NOW).map((g) => [g.label, ids(g.users)]);
    expect(groups).toEqual([
      ["Today", ["new"]],
      ["Yesterday", ["s1"]],
      ["Earlier this week", ["s2"]],
    ]);
  });
  it("treats midnight as the start of the day", () => {
    const [late, early] = [at(1, 23), at(0, 0)];
    const rows = [
      { ...by("s1"), uid: "late", joinedAt: late },
      { ...by("s1"), uid: "early", joinedAt: early },
    ];
    expect(groupRecent(rows, "joinedAt", NOW).map((g) => g.label)).toEqual(["Today", "Yesterday"]);
  });
  it("counts a rolling window and ignores missing dates", () => {
    expect(countSince(users, "joinedAt", 1, NOW)).toBe(1);
    expect(countSince(users, "joinedAt", 7, NOW)).toBe(3);
    expect(countSince(users, "lastActiveAt", 7, NOW)).toBe(3);
  });
});

describe("GET /api/admin/users", () => {
  const get = (headers: Record<string, string> = { Authorization: "Bearer t" }) =>
    GET(new NextRequest("https://scorpio.test/api/admin/users", { headers }));

  beforeEach(() => {
    audits.length = 0;
    collections.users = [{ id: "t1", data: { role: "teacher", displayName: "Dana" } }];
    listUsers.mockReset().mockResolvedValue({ users: [] });
    verifyIdToken.mockReset();
  });

  it("refuses anyone without the admin claim", async () => {
    expect((await get({})).status).toBe(401);
    verifyIdToken.mockResolvedValue({ uid: "t1" });
    expect((await get()).status).toBe(403);
    expect(listUsers).not.toHaveBeenCalled();
  });
  it("returns Scorpio avatar choices and never exposes Auth photos, even for admins", async () => {
    verifyIdToken.mockResolvedValue({ uid: "root", admin: true });
    collections.users = [
      { id: "s1", data: { role: "student", avatar: "pixel-04" } },
      { id: "t1", data: { role: "teacher", avatar: "initials" } },
      { id: "root", data: { role: "teacher" } },
    ];
    listUsers.mockResolvedValue({
      users: ["root", "incomplete"].map((uid) => ({
        uid,
        metadata: {},
        customClaims: { admin: true },
        photoURL: "https://example.test/photo.png",
      })),
    });
    const { users } = await (await get()).json();
    expect(users).toMatchObject([
      { uid: "s1", avatar: "pixel-04" },
      { uid: "t1", avatar: "initials" },
      { uid: "root", avatar: null },
      { uid: "incomplete", avatar: null },
    ]);
    for (const user of users) expect(user).not.toHaveProperty("photoURL");
  });
  it("reads every page of Auth accounts for an admin, and audits the call", async () => {
    verifyIdToken.mockResolvedValue({ uid: "root", admin: true });
    const page = (uid: string) => ({ uid, email: `${uid}@x.test`, metadata: {}, disabled: false });
    listUsers
      .mockResolvedValueOnce({ users: [page("t1")], pageToken: "p2" })
      .mockResolvedValueOnce({ users: [page("u2")] });
    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(ids(body.users)).toEqual(["t1", "u2"]);
    expect(body.users[1].role).toBe("incomplete");
    expect(audits.filter((a) => a.outcome === "allowed")).toHaveLength(1);
  });
});
