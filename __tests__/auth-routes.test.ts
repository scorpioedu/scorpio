import { pathNeedsAuth, portalFor } from "@/lib/auth-routes";

describe("pathNeedsAuth", () => {
  it.each(["/student", "/student/vault", "/teacher", "/teacher/assignments", "/admin", "/login", "/signup", "/join/abc", "/join/class/CODE"])(
    "starts auth on %s",
    (path) => expect(pathNeedsAuth(path)).toBe(true)
  );

  it.each(["/", "/pricing", "/features", "/ai", "/about", "/demos/teacher", "/forgot-password", "/request-access"])(
    "does not start auth on public page %s",
    (path) => expect(pathNeedsAuth(path)).toBe(false)
  );

  it("does not match a sibling that only shares a prefix", () => {
    expect(pathNeedsAuth("/students")).toBe(false);
    expect(pathNeedsAuth("/login-help")).toBe(false);
  });

  it("keeps auth on when the pathname is unknown", () => {
    expect(pathNeedsAuth(null)).toBe(true);
  });
});

describe("portalFor (home page skip)", () => {
  const req = (c: Record<string, string>) => ({
    cookies: { has: (n: string) => n in c, get: (n: string) => (n in c ? { value: c[n] } : undefined) },
  });
  it("keeps visitors on the home page", () => expect(portalFor(req({}))).toBeNull());
  it("ignores a role hint without a session", () => expect(portalFor(req({ scorpio_role: "student" }))).toBeNull());
  it("always sends students to their portal", () =>
    expect(portalFor(req({ __session: "x", scorpio_role: "student", scorpio_portal: "off" }))).toBe("/student"));
  it("sends teachers by default", () => expect(portalFor(req({ __session: "x", scorpio_role: "teacher" }))).toBe("/teacher"));
  it("keeps teachers who turned it off", () =>
    expect(portalFor(req({ __session: "x", scorpio_role: "teacher", scorpio_portal: "off" }))).toBeNull());
});
