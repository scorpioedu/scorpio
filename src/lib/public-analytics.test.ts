import { publicAnalyticsPath, publicPageView, safeAnalyticsReferrer } from "./public-analytics";
import { warmUps, activityPath } from "@/data/warm-ups";

test("only known public content can emit views", () => {
  for (const path of [
    "/",
    "/pricing",
    "/lessons",
    "/teachers/resources",
    "/demos",
    "/demos/teacher",
    "/privacy",
    ...warmUps.map(activityPath),
  ])
    expect(publicAnalyticsPath(path)).toBe(true);
  const lesson = "/lessons/ap-physics-1/unit-3";
  expect(publicAnalyticsPath(lesson, lesson)).toBe(true);
  expect(publicAnalyticsPath(lesson)).toBe(false);
  expect(publicAnalyticsPath(lesson, "/lessons/ap-physics-1/unit-4")).toBe(false);
  expect(publicAnalyticsPath("/student", "/student")).toBe(false);
});

test.each([
  "/login",
  "/signup",
  "/forgot-password",
  "/request-access",
  "/join",
  "/join/class/code",
  "/join/network/key",
  "/join/token",
  "/study",
  "/study/share/token",
  "/student",
  "/student/assignment-view",
  "/teacher",
  "/teacher/grades",
  "/admin/access",
  "/teachers/resources/unknown",
  "/teachers/resources/cart-collisions/private",
  "/demos/teacher/key",
  "/unlisted",
  "/lessons/unknown",
  "/api/auth",
  "/pricing?email=demo",
])("deny by default on %s", (path) => {
  expect(publicAnalyticsPath(path)).toBe(false);
});

test("reject referrers with a path, credentials, query, hash or a non-web origin", () => {
  for (const value of ["", "https://school.test/", "http://localhost:3210/"])
    expect(safeAnalyticsReferrer(value)).toBe(true);
  for (const value of [
    "https://school.test/join/secret",
    "https://school.test/?secret",
    "https://school.test/#secret",
    "https://name@school.test/",
    "file:///",
    "not a url",
  ])
    expect(safeAnalyticsReferrer(value)).toBe(false);
});

test("construct a fresh view without parameters, fragments or extra fields and reject stale views", () => {
  const origin = "https://scorpioedu.org";
  const current = { origin, pathname: "/pricing" } as Location;
  const view = {
    type: "pageview" as const,
    url: origin + "/pricing?email=demo#code",
    payload: { name: "secret" },
  };
  expect(publicPageView(view, "/pricing", current)).toEqual({
    type: "pageview",
    url: origin + "/pricing",
  });
  expect(publicPageView({ ...view, type: "event" }, "/pricing", current)).toBeNull();
  expect(publicPageView(view, "/pricing", { ...current, pathname: "/teacher" })).toBeNull();
  for (const url of ["bad", origin + "/join/code", "https://other.test/pricing"])
    expect(publicPageView({ ...view, url }, "/pricing", current)).toBeNull();
});
