import { renderToStaticMarkup } from "react-dom/server";

let mockUser: { uid: string } | null = { uid: "u1" };
let mockPath = "/admin";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));
jest.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: mockUser }) }));
// Public layouts import the widget too. Loading this dependency during import
// or render would start Firebase before an invalid share link renders its 404.
jest.mock("@/lib/authenticated-fetch", () => {
  throw new Error("Feedback must load authenticated fetch only on submit");
});

import { FeedbackWidget } from "@/components/feedback-widget";

describe("FeedbackWidget", () => {
  beforeEach(() => {
    mockUser = { uid: "u1" };
    mockPath = "/admin";
  });
  test("renders a labelled Feedback button when signed in on an admin page", () => {
    const html = renderToStaticMarkup(<FeedbackWidget />);
    expect(html).toContain("Feedback");
    expect(html).toContain("<button");
  });
  test("renders nothing when signed out", () => {
    mockUser = null;
    expect(renderToStaticMarkup(<FeedbackWidget />)).toBe("");
  });
  test("renders nothing on teacher and student pages (their help chat takes feedback)", () => {
    for (const path of ["/teacher", "/teacher/grades", "/student", "/student/grades"]) {
      mockPath = path;
      expect(renderToStaticMarkup(<FeedbackWidget />)).toBe("");
    }
  });
  test("renders nothing on public pages", () => {
    mockPath = "/pricing";
    expect(renderToStaticMarkup(<FeedbackWidget />)).toBe("");
  });
});
