import { NextRequest, NextResponse } from "next/server";
import { POST } from "@/app/api/admin/teacher-lookup/route";
import { runTeacherLookup, type LookupResult } from "@/lib/teacher-lookup";
import { enforceRateLimit } from "@/lib/rate-limit";

const verify = jest.fn();
const audit = jest.fn();
const read = jest.fn();
jest.mock("@/lib/firebase-admin", () => ({
  adminAuth: { verifyIdToken: (...args: unknown[]) => verify(...args) },
  adminDb: {
    collection: (name: string) => {
      if (name === "admin_audit") return { add: audit };
      if (name === "users")
        return { doc: () => ({ get: async () => ({ data: () => undefined }) }) };
      if (name === "accessRequests") return { doc: (id: string) => ({ get: () => read(id) }) };
      throw new Error("Unexpected collection");
    },
  },
}));
jest.mock("@/lib/teacher-lookup", () => ({ runTeacherLookup: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({ enforceRateLimit: jest.fn() }));

const provider = jest.mocked(runTeacherLookup);
const limit = jest.mocked(enforceRateLimit);
const applicant = {
  name: "Alex Rivera",
  institution: "Demo High School",
  role: "high_school_teacher",
};
const record = {
  ...applicant,
  status: "pending",
  email: "private@example.test",
  message: "private",
};
const result: LookupResult = {
  outcome: "inconclusive",
  summary: "No evidence",
  sources: [],
  findings: [],
};
const env = process.env;
let version = 0;
function snapshot(data: unknown) {
  return { data: () => data, updateTime: { seconds: 123, nanoseconds: version } };
}
function post(extra: Record<string, unknown> = {}) {
  return POST(
    new NextRequest("https://scorpio.test/api/admin/teacher-lookup", {
      method: "POST",
      headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ requestId: "r1", refresh: false, ...extra }),
    }),
  );
}
beforeEach(() => {
  process.env = {
    ...env,
    NEXT_PUBLIC_TEACHER_LOOKUP: "mock",
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
    FIREBASE_PROJECT_ID: "demo-scorpio",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-scorpio",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:28080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:29099",
  };
  jest.resetAllMocks();
  verify.mockResolvedValue({ uid: "admin", admin: true });
  version++;
  read.mockResolvedValue(snapshot(record));
  provider.mockResolvedValue(result);
});
afterEach(() => {
  process.env = env;
  jest.useRealTimers();
});

test.each([
  ["NEXT_PUBLIC_TEACHER_LOOKUP", "live"],
  ["NEXT_PUBLIC_TEACHER_LOOKUP", ""],
  ["NEXT_PUBLIC_USE_FIREBASE_EMULATORS", "false"],
  ["NEXT_PUBLIC_FIREBASE_PROJECT_ID", "production"],
  ["FIREBASE_PROJECT_ID", "production"],
  ["FIRESTORE_EMULATOR_HOST", "127.0.0.1.example:8080"],
  ["FIREBASE_AUTH_EMULATOR_HOST", ""],
])("disabled before Firebase access for %s=%s", async (key, value) => {
  process.env[key] = value;
  expect((await post()).status).toBe(404);
  expect(verify).not.toHaveBeenCalled();
  expect(provider).not.toHaveBeenCalled();
});

test("requires authenticated admin, audit and available rate budget before reading a request", async () => {
  verify.mockRejectedValueOnce(new Error("Bad token"));
  expect((await post()).status).toBe(401);
  verify.mockResolvedValueOnce({ uid: "teacher" });
  expect((await post()).status).toBe(403);
  expect(audit).toHaveBeenCalledWith(
    expect.objectContaining({ uid: "teacher", outcome: "denied" }),
  );
  audit.mockRejectedValueOnce(new Error("Unavailable"));
  expect((await post()).status).toBe(500);
  limit.mockResolvedValueOnce(new NextResponse(null, { status: 429 }));
  expect((await post()).status).toBe(429);
  expect(limit).toHaveBeenCalledWith(expect.anything(), "write", "admin");
  expect(read).not.toHaveBeenCalled();
  expect(provider).not.toHaveBeenCalled();
});

test.each([{ requestId: "a/b/c" }, { refresh: "true" }, { name: "Other" }, { action: "approve" }])(
  "rejects invalid fields or inline applicant/decision data %o",
  async (extra) => {
    expect((await post(extra)).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  },
);

test("reads only a pending application and passes only three fields to the mock", async () => {
  const response = await post();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({
    ...result,
    mode: "mock",
    cached: false,
    checkedAt: expect.any(String),
  });
  expect(read).toHaveBeenCalledWith("r1");
  expect(provider).toHaveBeenCalledWith(applicant);
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({ uid: "admin", outcome: "allowed" }));
  for (const status of ["approved", "rejected"]) {
    read.mockResolvedValueOnce(snapshot({ ...record, status }));
    expect((await post()).status).toBe(409);
  }
  read.mockResolvedValueOnce(snapshot({ ...record, name: "" }));
  expect((await post()).status).toBe(409);
  read.mockResolvedValueOnce(snapshot(undefined));
  expect((await post()).status).toBe(404);
  expect(provider).toHaveBeenCalledTimes(1);
});

test("cache is limited by document version, explicit refresh and expiry", async () => {
  jest.useFakeTimers();
  const first = await (await post()).json();
  expect(await (await post()).json()).toEqual({ ...first, cached: true });
  expect(provider).toHaveBeenCalledTimes(1);
  expect(await (await post({ refresh: true })).json()).toMatchObject({ cached: false });
  version++;
  read.mockResolvedValue(snapshot(record));
  expect(await (await post()).json()).toMatchObject({ cached: false });
  jest.advanceTimersByTime(300_001);
  expect(await (await post()).json()).toMatchObject({ cached: false });
  expect(provider).toHaveBeenCalledTimes(4);
});

test("simultaneous refreshes share one run and a failed refresh leaves no cached result", async () => {
  await post();
  provider.mockImplementationOnce(
    () => new Promise((_, reject) => setImmediate(() => reject(new Error("private")))),
  );
  const responses = await Promise.all([post({ refresh: true }), post({ refresh: true })]);
  for (const response of responses) {
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private");
  }
  expect(provider).toHaveBeenCalledTimes(2);
  expect(await (await post()).json()).toMatchObject({ cached: false });
  expect(provider).toHaveBeenCalledTimes(3);
});
