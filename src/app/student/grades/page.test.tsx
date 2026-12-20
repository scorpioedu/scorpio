import { renderToStaticMarkup } from "react-dom/server";
import StudentGradesPage from "./page";

jest.mock("@/lib/firebase", () => ({ db: {} }));
jest.mock("@/components/markdown-renderer", () => ({ MarkdownRenderer: () => null }));
jest.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { uid: "student" } }) }));
jest.mock("@/contexts/student-portal-context", () => ({
  useRefreshStudentPortalOnOpen: jest.fn(),
  useStudentPortal: () => ({
    courseId: null,
    teacherId: null,
    assignments: [],
    submissions: [],
    dataReady: false,
    enrollmentError: true,
    dataError: false,
    refresh: jest.fn(),
  }),
}));

it("offers a retry when enrollment fails before grades are ready", () => {
  const page = renderToStaticMarkup(<StudentGradesPage />);

  expect(page).toContain('role="alert"');
  expect(page).toContain("Try again");
});
