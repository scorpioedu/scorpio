import { NextRequest } from "next/server";

const verifyIdToken = jest.fn();
const listUsers = jest.fn();
const getUserByEmail = jest.fn();
const collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};

function makeQuery(name: string) {
  let fields: string[] | undefined;
  const q: Record<string, unknown> = {
    select: (...selected: string[]) => {
      fields = selected;
      return q;
    },
    where: () => q,
    orderBy: () => q,
    limit: () => q,
    get: async () => ({
      size: (collections[name] ?? []).length,
      docs: (collections[name] ?? []).map(({ id, data }) => ({
        id,
        data: () => (fields ? Object.fromEntries(fields.map((key) => [key, data[key]])) : data),
      })),
    }),
    doc: (id: string) => ({
      get: async () => {
        const hit = (collections[name] ?? []).find((d) => d.id === id);
        return { exists: !!hit, data: () => hit?.data };
      },
    }),
    add: async () => ({ id: "audit-1" }),
  };
  return q;
}

jest.mock("../src/lib/firebase-admin", () => ({
  adminAuth: {
    verifyIdToken: (...a: unknown[]) => verifyIdToken(...a),
    verifySessionCookie: jest.fn(),
    listUsers: (...a: unknown[]) => listUsers(...a),
    getUserByEmail: (...a: unknown[]) => getUserByEmail(...a),
  },
  adminDb: {
    collection: (name: string) => makeQuery(name),
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async () => ({ exists: false, data: () => undefined }),
        set: () => undefined,
        update: () => undefined,
      }),
  },
}));

import { GET as getOverview } from "../src/app/api/admin/overview/route";
import { GET as getTeachers } from "../src/app/api/admin/teachers/route";
import { GET as getPilots } from "../src/app/api/admin/pilots/route";

const headers = { Authorization: "Bearer t" };

beforeEach(() => {
  jest.clearAllMocks();
  verifyIdToken.mockResolvedValue({ uid: "root", admin: true });
  for (const k of Object.keys(collections)) delete collections[k];
});

describe("admin profile routes", () => {
  it("GET /api/admin/teachers sorts null lastActiveAt last, excludes pending_invite, uses legacy name & Auth activity", async () => {
    const recent = new Date(Date.now() - 3600_000).toISOString();
    collections.organizations = [
      { id: "o1", data: { name: "Lincoln HS", planId: "pilot", ownerId: "t2" } },
    ];
    collections.users = [
      {
        id: "t1",
        data: { role: "teacher", displayName: "", name: "Dormant Teacher", organizationId: "o1" },
      },
      {
        id: "t2",
        data: {
          role: "teacher",
          displayName: "Active Teacher",
          avatar: "pixel-07",
          organizationId: "o1",
          lastLoginAt: recent,
        },
      },
      { id: "s1", data: { role: "student", teacherId: "t2" } },
      { id: "csv", data: { role: "student", status: "pending_invite", teacherId: "t1" } },
    ];
    listUsers.mockResolvedValue({
      users: [
        { uid: "t1", email: "t1@x.test", metadata: {}, disabled: false },
        { uid: "t2", email: "t2@x.test", metadata: {}, disabled: false },
      ],
    });

    const res = await getTeachers(
      new NextRequest("https://scorpio.test/api/admin/teachers", { headers }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.teachers.map((t: { uid: string }) => t.uid)).toEqual(["t2", "t1"]);
    expect(body.teachers[1].name).toBe("Dormant Teacher");
    expect(body.teachers[1].avatar).toBeNull();
    expect(body.teachers[0].avatar).toBe("pixel-07");
    expect(body.teachers[1].students).toBe(0);
    expect(body.teachers[0].students).toBe(1);
    expect(body.incomplete).toEqual([]);
  });

  it("GET /api/admin/teachers?email=... inherits student network from teacher", async () => {
    collections.organizations = [{ id: "o1", data: { name: "Lincoln HS", planId: "pro" } }];
    collections.users = [
      { id: "t1", data: { role: "teacher", organizationId: "o1" } },
      { id: "s1", data: { role: "student", teacherId: "t1" } },
    ];
    getUserByEmail.mockResolvedValue({
      uid: "s1",
      metadata: { creationTime: "2026-10-01T00:00:00Z", lastSignInTime: "2026-10-02T00:00:00Z" },
    });

    const res = await getTeachers(
      new NextRequest("https://scorpio.test/api/admin/teachers?email=s1@x.test", { headers }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      status: "other_role",
      role: "student",
      organizationId: "o1",
      networkName: "Lincoln HS",
    });
  });

  it("GET /api/admin/pilots counts students inherited via teacherId and skips pending_invite", async () => {
    collections.organizations = [
      {
        id: "o1",
        data: {
          name: "Pilot HS",
          planId: "pilot",
          pilot: { status: "active", startedAt: "2026-10-01T00:00:00Z", budgetCents: 1000 },
        },
      },
    ];
    collections.users = [
      { id: "t1", data: { role: "teacher", name: "Pilot Teacher", organizationId: "o1" } },
      { id: "s1", data: { role: "student", teacherId: "t1" } },
      {
        id: "csv",
        data: { role: "student", status: "pending_invite", teacherId: "t1", organizationId: "o1" },
      },
    ];

    const res = await getPilots(
      new NextRequest("https://scorpio.test/api/admin/pilots", { headers }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pilots[0]).toMatchObject({
      students: 1,
      teachers: [{ uid: "t1", name: "Pilot Teacher", email: "" }],
    });
  });

  it("GET /api/admin/overview merges Auth activity and excludes pending_invite placeholders", async () => {
    const recent = new Date(Date.now() - 3600_000).toISOString();
    collections.organizations = [{ id: "o1", data: { name: "Lincoln HS", planId: "free" } }];
    collections.users = [
      { id: "t1", data: { role: "teacher", organizationId: "o1" } },
      { id: "csv", data: { role: "student", status: "pending_invite", teacherId: "t1" } },
    ];
    listUsers.mockResolvedValue({
      users: [
        { uid: "t1", email: "t1@x.test", metadata: { lastRefreshTime: recent }, disabled: false },
      ],
    });

    const res = await getOverview(
      new NextRequest("https://scorpio.test/api/admin/overview", { headers }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users).toMatchObject({
      total: 1,
      teachers: 1,
      students: 0,
      activeLast7d: 1,
    });
  });
});
