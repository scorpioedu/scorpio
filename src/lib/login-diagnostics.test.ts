import {
  observeLoginForm,
  reportLocation,
  setAppCheckWarmup,
  type LoginStep,
} from "./login-diagnostics";
import { cleanReport, groupingKey } from "./error-reports";

afterEach(() => setAppCheckWarmup("not started"));

it("leaves other routes and non-promise errors unchanged", () => {
  expect(reportLocation("/login", "window", undefined)).toBe("window");
  expect(reportLocation("/login", "boundary global", null)).toBe("boundary global");
  expect(reportLocation("/student", "promise", "secret")).toBe("promise");
});

it("tracks the form that is mounted even if an older login finishes late", () => {
  const first = { current: "session" as LoginStep };
  const dispose = observeLoginForm(first);
  const second = { current: "form" as LoginStep };
  const unmount = observeLoginForm(second);
  dispose();
  first.current = "redirect";
  expect(reportLocation("/login", "promise", null)).toContain("(null) · form");
  second.current = "Firebase Auth";
  expect(reportLocation("/login", "promise", "private")).toContain("(string) · Firebase Auth");
  unmount();
  expect(reportLocation("/login", "promise", undefined)).toContain("outside form");
});

it("uses only fixed labels and preserves the existing client error group", () => {
  const before = cleanReport({ where: "promise", message: "timeout" }, "client")!;
  const unmount = observeLoginForm({ current: "session" });
  try {
    for (const state of ["pending", "failed", "ready"] as const) {
      setAppCheckWarmup(state);
      const where = reportLocation("/login", "promise", { token: "private" });
      expect(where).toBe(`promise (object) · session · App Check warmup ${state}`);
      const after = cleanReport({ ...before, where }, "client")!;
      expect(after.where).toBe(where);
      expect(groupingKey(after)).toBe(groupingKey(before));
    }
  } finally {
    unmount();
  }
});
