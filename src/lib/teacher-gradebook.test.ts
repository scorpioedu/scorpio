import { clearPortalCache } from "./portal-cache";
import { loadTeacherGradebook } from "./teacher-gradebook";

const mockRead = jest.fn();

jest.mock("@/lib/firebase", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => name,
  where: (_field: string, _op: string, value: string) => value,
  query: (collection: string, value: string) => [collection, value],
  getDocs: ([collection, value]: string[]) => mockRead(collection, value),
}));
jest.mock("./teacher-portal-cache", () => ({
  loadTeacherAssignments: async () => [
    { id: "a", title: "A", courseId: "c1" },
    { id: "b", title: "B", courseId: "c1" },
    { id: "c", title: "C", courseId: "c2" },
  ],
}));

const doc = (id: string, data: Record<string, unknown>) => ({ id, data: () => data });

beforeEach(() => {
  clearPortalCache();
  mockRead.mockReset();
  mockRead.mockImplementation(async (collection: string, id: string) => {
    if (collection === "users") {
      return { docs: [doc("one", { name: "A" }), doc("two", { name: "B" })] };
    }
    const base = { assignmentId: id, studentId: "one", studentName: "A" };
    if (id === "a") {
      return {
        docs: [
          doc("zero", { ...base, score: 0, status: "graded", submittedAt: 100 }),
          doc("draft", { ...base, studentId: "two", status: "draft" }),
          doc("former", { ...base, studentId: "former", score: 95, graded: true }),
        ],
      };
    }
    return {
      docs: [
        doc("pending", {
          ...base,
          score: 80,
          graded: false,
          submittedAt: 150,
          answers: ["private"],
        }),
      ],
    };
  });
});

it("builds sheet cells and summaries from the same reads without exposing drafts or provisional marks", async () => {
  const [one, two] = await loadTeacherGradebook("teacher", "c1", "all");
  expect(mockRead.mock.calls).toEqual([
    ["submissions", "a"],
    ["submissions", "b"],
    ["users", "c1"],
  ]);
  expect(one).toMatchObject({ submissionCount: 2, gradedCount: 1, averageScore: 0 });
  expect(one.cells.get("a")).toEqual({ id: "zero", score: 0, graded: true, submittedAt: 100 });
  expect(one.cells.get("b")).toEqual({
    id: "pending",
    score: null,
    graded: false,
    submittedAt: 150,
  });
  expect(one.pendingSubmissions.map((row) => row.id)).toEqual(["pending"]);
  expect(two.id).toBe("two");
  expect(two.cells.size).toBe(0);
  expect(two.submissionCount).toBe(0);
  expect((await loadTeacherGradebook("teacher", "c1", "all")).map((row) => row.id)).toEqual([
    "one",
    "two",
  ]);
  expect(mockRead).toHaveBeenCalledTimes(3);
});

it("does not reuse cells across assignment filters or show students outside the class", async () => {
  await loadTeacherGradebook("teacher", "c1", "all");
  const rows = await loadTeacherGradebook("teacher", "c1", "a");
  expect(rows.map((row) => row.id)).toEqual(["one", "two"]);
  expect(Array.from(rows[0].cells.keys())).toEqual(["a"]);
  expect(rows[0].pendingSubmissions).toEqual([]);
});
