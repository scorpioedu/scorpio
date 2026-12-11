// A class is online or on paper; a paper class is locked to worksheets (src/lib/class-mode.ts).
import { classOnPaper } from "../src/lib/class-mode";
import { courseBody, updateCourseBody } from "../src/lib/schemas/api-bodies";
import { toTeacherClass } from "../src/contexts/selected-class-context";

jest.mock("../src/lib/firebase", () => ({ db: {} }));
jest.mock("../src/contexts/auth-context", () => ({ useAuth: () => ({ user: null }) }));

describe("paper classes", () => {
  test("only a stored true makes a class a paper class", () => {
    expect(classOnPaper({ onPaper: true })).toBe(true);
    for (const doc of [{}, { onPaper: false }, { onPaper: "true" }, { onPaper: 1 }, null, "x"])
      expect(classOnPaper(doc)).toBe(false);
  });

  test("every class that existed before the setting is online", () => {
    expect(toTeacherClass("c1", { name: "Period 3", code: "ABC123" }).onPaper).toBe(false);
    expect(toTeacherClass("c1", { name: "Period 3", onPaper: true }).onPaper).toBe(true);
  });

  test("the routes take the choice as a boolean", () => {
    const base = { name: "Period 3", code: "ABC123" };
    expect(courseBody.safeParse({ ...base, onPaper: true }).success).toBe(true);
    expect(courseBody.safeParse(base).success).toBe(true);
    expect(courseBody.safeParse({ ...base, onPaper: "yes" }).success).toBe(false);
    expect(updateCourseBody.safeParse({ onPaper: false }).success).toBe(true);
    expect(updateCourseBody.safeParse({ onPaper: null }).success).toBe(false);
  });
});
