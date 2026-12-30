import { renderToStaticMarkup } from "react-dom/server";
import { gradeReleased, questionGrade } from "@/components/student/grade-state";
import { FeedbackCards } from "@/app/student/assignment-view/feedback-cards";

jest.mock("@/components/markdown-renderer", () => ({ MarkdownRenderer: () => null }));
jest.mock("@/app/student/assignment-view/guide-links", () => ({}));

it("keeps drafts and pending reviews out of student grade summaries even with stale grades", () => {
  expect(gradeReleased({ graded: true, status: "pending_review" })).toBe(false);
  expect(gradeReleased({ graded: true, status: "draft" })).toBe(false);
  expect(gradeReleased({ graded: false, status: "submitted" })).toBe(false);
  expect(gradeReleased({ graded: true, status: "graded" })).toBe(true);
  expect(gradeReleased({ graded: true })).toBe(true);
});

it("uses the saved scale and distinguishes partial credit and a real zero from a missing grade", () => {
  expect(questionGrade({ score: 3, maxPoints: 3 }, 10).result).toBe("right");
  expect(questionGrade({ score: 3 }, 10).result).toBe("partial");
  expect(questionGrade({ score: 0 }, 10).result).toBe("wrong");
  expect(questionGrade({}, 10).result).toBeNull();
  expect(questionGrade({ score: 3 }).result).toBeNull();
  expect(questionGrade({ score: 0, maxPoints: 0 }, 10).result).toBeNull();
});

it("shows the teacher note without reporting a fabricated miss on a scoreless question", () => {
  const html = renderToStaticMarkup(
    <FeedbackCards score={undefined} points={10} answer="2 m/s" note="Show your reasoning." />,
  );
  expect(html).toContain("Show your reasoning.");
  expect(html).not.toContain("Not yet");
  expect(html).not.toContain("0 / 10");
});
