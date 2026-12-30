import { typesetQuantities } from "@/lib/physics-typography";
import { questionRuns, startQuestion, splitProblemFigure } from "@/lib/question-layout";
import { reviewQuestions, responseHref } from "@/lib/student-review";

const prompts = (...items: string[]) => items.map((text, i) => ({ id: "q" + (i + 1), text }));
describe("student workspace", () => {
  test("keeps independent questions separate, including similar topics and charges", () => {
    expect(
      questionRuns(prompts("Find the force.", "Find the force.", "Two charges q1 and q2 repel.")),
    ).toEqual([[0], [1], [2]]);
  });
  test("links only adjacent parts and explicit references, preserving worksheet order", () => {
    expect(
      questionRuns(
        prompts(
          "Start",
          "Part A. First result",
          "Part B. Explain.",
          "Using the previous result, find the speed.",
          "End",
        ),
      ),
    ).toEqual([[0], [1, 2, 3], [4]]);
    expect(
      questionRuns(prompts("Start", "First result", "Estimate", "Use the result from question 2.")),
    ).toEqual([[0], [1, 2, 3]]);
    expect(
      questionRuns(prompts("One", "Two", "Three", "Four"), "Questions 2–3 refer to the diagram."),
    ).toEqual([[0], [1, 2], [3]]);
    expect(
      questionRuns(prompts("1", "2", "3").map((q, i) => ({ ...q, groupId: i ? "cart" : "" }))),
    ).toEqual([[0], [1, 2]]);
  });
  test("starts at the first blank in the recovered draft or the requested question ID", () => {
    const questions = prompts("a", "b", "c");
    expect(startQuestion(questions, { q1: "0", q2: " ", q3: "yes" })).toBe(1);
    expect(startQuestion(questions, {}, "q3")).toBe(2);
    expect(startQuestion(questions, {}, "missing")).toBe(0);
    expect(startQuestion(questions, { q1: "0", q2: "yes", q3: "x" })).toBe(0);
  });
  test("aligns graded results by question ID and never infers a miss from a missing score", () => {
    const assignment = {
      id: "set",
      questions: prompts("a", "b", "c").map((q) => ({ ...q, points: 5 })),
    };
    const rows = reviewQuestions(assignment, [
      { questionId: "q2", score: 0, misconceptions: ["normal-force-equals-weight"] },
      { questionId: "q1", score: 5 },
    ]);
    expect(rows.map((q) => q.result)).toEqual(["correct", "missed", null]);
    expect(rows[1].tag?.id).toBe("normal-force-equals-weight");
    expect(responseHref("set & one", "q#1")).toBe(
      "/student/assignment-view?id=set+%26+one&from=grades&question=q%231",
    );
  });
});

test("typesets plain quantities without touching diagrams, formulas or identifiers", () => {
  expect(typesetQuantities("v = 1.60 m/s.")).toBe("v = $1.60\\,\\mathrm{m/s}$.");
  expect(typesetQuantities("At 9.8 m/s^2")).toContain("\\mathrm{m/s^2}");
  for (const input of ["```dg\n3 m\n```", "$v=2$ and 5 m", "[3 m](link)", "3 meters", "2 mph"])
    expect(typesetQuantities(input)).toBe(input);
});

test("only moves one trailing diagram out of the prompt", () => {
  const diagram = "```dg\nscene\nwall 1 0..2\n```";
  expect(splitProblemFigure("Question\n\n" + diagram)).toEqual({
    stem: "Question",
    diagram: "scene\nwall 1 0..2",
  });
  expect(splitProblemFigure("Question\n" + diagram + "\nSee above.").diagram).toBeNull();
  expect(splitProblemFigure("Question\n" + diagram + "\n" + diagram).diagram).toBeNull();
});
