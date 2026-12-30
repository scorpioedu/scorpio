import { renderToStaticMarkup } from "react-dom/server";
import { clearPortalCache, getCached, portalKey, setCached } from "@/lib/portal-cache";

const mockOnSnapshot = jest.fn();
const mockGetDoc = jest.fn();
const mockGetDocs = jest.fn();
const mockDoc = jest.fn((...args: unknown[]) => ({ kind: "doc", args }));
const mockCollection = jest.fn((...args: unknown[]) => ({ kind: "collection", args }));
const mockQuery = jest.fn((...args: unknown[]) => ({ kind: "query", args }));
const mockWhere = jest.fn((...args: unknown[]) => ({ kind: "where", args }));

jest.mock("firebase/firestore", () => ({
  collection: (...args: unknown[]) => mockCollection(...args),
  doc: (...args: unknown[]) => mockDoc(...args),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  query: (...args: unknown[]) => mockQuery(...args),
  where: (...args: unknown[]) => mockWhere(...args),
}));

jest.mock("@/lib/firebase", () => ({
  db: { kind: "mock-db" },
}));

let mockAuthState = {
  user: null as { uid: string } | null,
  profile: null as { role?: string; courseId?: string; teacherId?: string } | null,
  loading: false,
};

jest.mock("@/contexts/auth-context", () => ({
  useAuth: () => mockAuthState,
}));

import {
  StudentPortalProvider,
  invalidateStudentPortalCache,
  invalidateStudentSubmissions,
  routeNeedsPortalData,
  useStudentPortal,
} from "./student-portal-context";
import { StudentAiProvider, useStudentAi } from "./student-ai-context";

function PortalProbe() {
  const portal = useStudentPortal();
  const ai = useStudentAi();
  return (
    <div
      data-enrollment-ready={String(portal.enrollmentReady)}
      data-not-in-class={String(portal.notInClass)}
      data-data-ready={String(portal.dataReady)}
      data-student-ai={String(ai)}
    />
  );
}

function AiOnlyProbe() {
  const ai = useStudentAi();
  return <span data-ai={String(ai)} />;
}

describe("student-portal-context", () => {
  beforeEach(() => {
    clearPortalCache();
    jest.clearAllMocks();
    mockAuthState = { user: null, profile: null, loading: false };
  });

  it("never fires Firestore queries while !user and renders safely inside StudentShell hierarchy", () => {
    const html = renderToStaticMarkup(
      <StudentPortalProvider>
        <StudentAiProvider>
          <PortalProbe />
        </StudentAiProvider>
      </StudentPortalProvider>,
    );

    expect(mockGetDoc).not.toHaveBeenCalled();
    expect(mockGetDocs).not.toHaveBeenCalled();
    expect(mockOnSnapshot).not.toHaveBeenCalled();
    expect(html).toContain('data-enrollment-ready="false"');
    expect(html).toContain('data-student-ai="null"');
  });

  it("StudentAiProvider falls back cleanly when rendered outside StudentPortalProvider", () => {
    mockAuthState = {
      user: { uid: "s1" },
      profile: { role: "student", courseId: "c1" },
      loading: false,
    };

    const html = renderToStaticMarkup(
      <StudentAiProvider>
        <AiOnlyProbe />
      </StudentAiProvider>,
    );

    expect(html).toContain('data-ai="null"');
  });

  it("invalidateStudentPortalCache clears only the targeted student's cached keys", () => {
    const s1Assignments = portalKey("student", "s1", "assignments", "c1");
    const s1Submissions = portalKey("student", "s1", "submissions");
    const s1Teacher = portalKey("student", "s1", "teacherInfo", "t1");
    const s10Assignments = portalKey("student", "s10", "assignments", "c1");

    setCached(s1Assignments, [{ id: "a1" }]);
    setCached(s1Submissions, [{ id: "sub1" }]);
    setCached(s1Teacher, { name: "Prof", avatar: null });
    setCached(s10Assignments, [{ id: "a2" }]);

    invalidateStudentPortalCache("s1");

    expect(getCached(s1Assignments)).toBeNull();
    expect(getCached(s1Submissions)).toBeNull();
    expect(getCached(s1Teacher)).toBeNull();
    expect(getCached(s10Assignments)?.data).toEqual([{ id: "a2" }]);
  });

  it("loads the shared lists only on the pages that show them", () => {
    for (const path of [
      "/student",
      "/student/assignments",
      "/student/grades",
      "/student/assignment-view",
      "/student/study",
      "/student/study/progress",
      "/student/courses/ap-physics-1/unit-1",
    ])
      expect(routeNeedsPortalData(path)).toBe(true);
    for (const path of [
      "/student/study/practice",
      "/student/notebook",
      "/student/tutor",
      "/student/vault",
    ])
      expect(routeNeedsPortalData(path)).toBe(false);
    // Unknown path: keep loading.
    expect(routeNeedsPortalData(null)).toBe(true);
  });

  it("invalidateStudentSubmissions leaves assignments and teacher info cached", () => {
    const submissions = portalKey("student", "u1", "submissions");
    const assignments = portalKey("student", "u1", "assignments", "c1");
    setCached(submissions, [1]);
    setCached(assignments, [2]);
    invalidateStudentSubmissions("u1");
    expect(getCached(submissions, Number.POSITIVE_INFINITY)).toBeNull();
    expect(getCached(assignments, Number.POSITIVE_INFINITY)).not.toBeNull();
  });
});
