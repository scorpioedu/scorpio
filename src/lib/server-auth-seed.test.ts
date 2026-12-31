const mockCookieGet = jest.fn();
const mockCookies = jest.fn();
const mockVerifySessionCookie = jest.fn();
const mockDocGet = jest.fn();
const mockDoc = jest.fn<{ get: typeof mockDocGet }, [string]>(() => ({ get: mockDocGet }));
const mockCollection = jest.fn<{ doc: typeof mockDoc }, [string]>(() => ({ doc: mockDoc }));

jest.mock("server-only", () => ({}), { virtual: true });

jest.mock("next/headers", () => ({
  cookies: () => mockCookies(),
}));

jest.mock("./firebase-admin", () => ({
  adminAuth: {
    verifySessionCookie: (token: string, checkRevoked?: boolean) =>
      mockVerifySessionCookie(token, checkRevoked),
  },
  adminDb: {
    collection: (name: string) => mockCollection(name),
  },
}));

import { getServerAuthSeed } from "./server-auth-seed";

describe("getServerAuthSeed", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCookies.mockResolvedValue({ get: mockCookieGet });
  });

  it("returns only the sidebar identity for a valid raw session cookie", async () => {
    mockCookieGet.mockReturnValue({ value: "raw-session-token" });
    mockVerifySessionCookie.mockResolvedValue({ uid: "student-1" });
    mockDocGet.mockResolvedValue({
      exists: true,
      data: () => ({
        uid: "different-document-uid",
        email: "ada@school.edu",
        displayName: "Ada Lovelace",
        role: "student",
        avatar: "owl",
        name: "Legacy name",
        preferences: { welcomeSkipped: true },
        classIds: ["c1"],
        createdAt: { toDate: () => new Date("2026-01-10T00:00:00.000Z") },
        lastLoginAt: { seconds: 1700000000, nanoseconds: 0 },
      }),
    });

    const seed = await getServerAuthSeed("student");

    expect(mockVerifySessionCookie).toHaveBeenCalledWith("raw-session-token", true);
    expect(mockCollection).toHaveBeenCalledWith("users");
    expect(mockDoc).toHaveBeenCalledWith("student-1");
    expect(seed).toEqual({
      uid: "student-1",
      role: "student",
      profile: {
        email: "ada@school.edu",
        displayName: "Ada Lovelace",
        name: "Legacy name",
        avatar: "owl",
      },
    });
  });

  it("parses JSON { token } session cookie format", async () => {
    mockCookieGet.mockReturnValue({
      value: JSON.stringify({ token: "json-session-token", role: "teacher" }),
    });
    mockVerifySessionCookie.mockResolvedValue({ uid: "teacher-1" });
    mockDocGet.mockResolvedValue({
      exists: true,
      data: () => ({
        email: "curie@school.edu",
        displayName: "Marie Curie",
        role: "teacher",
        classIds: [],
      }),
    });

    const seed = await getServerAuthSeed("teacher");

    expect(mockVerifySessionCookie).toHaveBeenCalledWith("json-session-token", true);
    expect(seed).toEqual({
      uid: "teacher-1",
      role: "teacher",
      profile: {
        email: "curie@school.edu",
        displayName: "Marie Curie",
      },
    });
  });

  it("returns null when __session cookie is missing", async () => {
    mockCookieGet.mockReturnValue(undefined);

    expect(await getServerAuthSeed("student")).toBeNull();
    expect(mockVerifySessionCookie).not.toHaveBeenCalled();
  });

  it("returns null when __session JSON is malformed", async () => {
    mockCookieGet.mockReturnValue({ value: "{not-json" });

    expect(await getServerAuthSeed("student")).toBeNull();
    expect(mockVerifySessionCookie).not.toHaveBeenCalled();
  });

  it("returns null on role mismatch", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockVerifySessionCookie.mockResolvedValue({ uid: "teacher-1" });
    mockDocGet.mockResolvedValue({
      exists: true,
      data: () => ({
        uid: "teacher-1",
        email: "t@school.edu",
        displayName: "Teacher",
        role: "teacher",
        classIds: [],
      }),
    });

    expect(await getServerAuthSeed("student")).toBeNull();
  });

  it("returns null when profile has an invalid role", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockVerifySessionCookie.mockResolvedValue({ uid: "u-bad" });
    mockDocGet.mockResolvedValue({
      exists: true,
      data: () => ({
        uid: "u-bad",
        email: "x@school.edu",
        displayName: "Unknown",
        role: "guest",
      }),
    });

    expect(await getServerAuthSeed()).toBeNull();
  });

  it("returns null when user profile document does not exist", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-token" });
    mockVerifySessionCookie.mockResolvedValue({ uid: "missing-user" });
    mockDocGet.mockResolvedValue({ exists: false, data: () => undefined });

    expect(await getServerAuthSeed("student")).toBeNull();
  });

  it("fails closed and returns null when session verification throws", async () => {
    mockCookieGet.mockReturnValue({ value: "revoked-token" });
    mockVerifySessionCookie.mockRejectedValue(new Error("auth/session-cookie-revoked"));

    expect(await getServerAuthSeed("student")).toBeNull();
  });

  it("fails closed and returns null when cookies() throws", async () => {
    mockCookies.mockRejectedValue(new Error("Dynamic server usage"));

    expect(await getServerAuthSeed("student")).toBeNull();
  });
});
