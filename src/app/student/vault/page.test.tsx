import { renderToStaticMarkup } from "react-dom/server";
import Vault from "./page";

const mockPortal = jest.fn();
jest.mock("katex/dist/katex.min.css", () => ({}));
jest.mock("@/contexts/student-portal-context", () => ({
  useStudentPortal: () => mockPortal(),
}));

it("waits for class restrictions before displaying the formula library", () => {
  mockPortal.mockReturnValue({ courseId: "physics", courseReady: false });
  expect(renderToStaticMarkup(<Vault />)).not.toContain("Final velocity");

  mockPortal.mockReturnValue({ courseId: "physics", courseReady: true, courseData: null });
  const failed = renderToStaticMarkup(<Vault />);
  expect(failed).toContain("Try again");
  expect(failed).not.toContain("Final velocity");

  mockPortal.mockReturnValue({
    courseId: "physics",
    courseReady: true,
    courseData: {
      restrictedFormulaIds: ["k1"],
      customFormulas: [
        { id: "custom-1", name: "Spring force", category: "dynamics", latex: "-kx" },
      ],
    },
  });
  const ready = renderToStaticMarkup(<Vault />);
  expect(ready).not.toContain("Final velocity");
  expect(ready).toContain("Spring force");
  expect(ready).toContain("Displacement");
});

it("lets independent learners browse all built-in formulas", () => {
  mockPortal.mockReturnValue({ courseId: null, courseReady: true, courseData: null });
  expect(renderToStaticMarkup(<Vault />)).toContain("Final velocity");
});
