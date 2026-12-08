// Fixes for three things the live Haiku runs showed: the name mask echoed in a reply, a choice key
// that carried an explanation, and diagram syntax rules sent to Claude only.
import { stripNamePlaceholder } from "@/lib/ai/tutor";
import { normaliseChoiceKey, validateAndNormalizeQuestions } from "@/lib/ai/utils";
import { answersAgree, isCheckable, looksLikeScoringGuide } from "@/lib/ai/answer-check";
import {
  tutorDiagramSection,
  landingDiagramSection,
  CLAUDE_DIAGRAM_SYNTAX,
} from "@/lib/diagram/prompt";

jest.mock("@/lib/firebase-admin", () => ({ adminDb: {} }));

describe("stripNamePlaceholder", () => {
  it("leaves a reply without the mask untouched", () => {
    const t = "Hi, welcome back! $a = \\frac{F}{m}$ [1]";
    expect(stripNamePlaceholder(t)).toBe(t);
  });
  it("removes the mask from greetings and sign-offs", () => {
    expect(stripNamePlaceholder("Hi [NAME], welcome back!")).toBe("Hi, welcome back!");
    expect(stripNamePlaceholder("Great work, [NAME]! Keep going.")).toBe("Great work! Keep going.");
    expect(stripNamePlaceholder("[NAME], let's check the setup.")).toBe("Let's check the setup.");
    expect(stripNamePlaceholder("Nice.\n[NAME]: what is the net force?")).toBe(
      "Nice.\nWhat is the net force?",
    );
    expect(stripNamePlaceholder("Thanks [NAME]")).toBe("Thanks");
  });
  it("copes with list markers, emphasis, indentation and possessives", () => {
    expect(stripNamePlaceholder("- [NAME], try this")).toBe("- Try this");
    expect(stripNamePlaceholder("**[NAME]**, nice work")).toBe("Nice work");
    expect(stripNamePlaceholder("  [NAME], what next?")).toBe("  What next?");
    expect(stripNamePlaceholder("[NAME]! Great start.")).toBe("Great start.");
    expect(stripNamePlaceholder("[NAME]'s idea works")).toBe("Your idea works");
    expect(stripNamePlaceholder("I like [NAME]'s idea, **[NAME]**.")).toBe("I like your idea.");
  });
});

describe("normaliseChoiceKey", () => {
  const options = ["speed", "mass", "velocity", "time"];
  it("keeps keys that already work", () => {
    expect(normaliseChoiceKey("multiple-choice", options, "velocity")).toBe("velocity");
    expect(normaliseChoiceKey("multiple-choice", options, "C")).toBe("C");
    expect(normaliseChoiceKey("multiple-choice", options, "C.")).toBe("C.");
    expect(normaliseChoiceKey("short-answer", [], "B. 2.02 s because")).toBe("B. 2.02 s because");
    expect(normaliseChoiceKey("true-false", [], "True")).toBe("True");
    expect(normaliseChoiceKey("multiple-choice", ["A. up", "B. down"], "B. down")).toBe("B. down");
  });
  it("reduces a key with an explanation to the option it names", () => {
    expect(
      normaliseChoiceKey(
        "multiple-choice",
        options,
        "C. Velocity has direction. Scoring: 10 points for C; 0 otherwise.",
      ),
    ).toBe("C");
    expect(normaliseChoiceKey("multiple-choice", options, "(c) velocity, a vector")).toBe("C");
    expect(
      normaliseChoiceKey("multiple-choice", options, "velocity. It has magnitude and direction."),
    ).toBe("velocity");
    expect(normaliseChoiceKey("true-false", [], "False, because mass does not matter.")).toBe(
      "False",
    );
    expect(normaliseChoiceKey("true-false", [], "true. Scoring: 10 points")).toBe("True");
  });
  it("survives options that are not text and does not match inside a number or word", () => {
    expect(normaliseChoiceKey("multiple-choice", [1, 2, 3, 4] as unknown as string[], "2")).toBe(
      "2",
    );
    expect(normaliseChoiceKey("multiple-choice", ["2", "25", "4", "8"], "2.5 m/s, because")).toBe(
      "2.5 m/s, because",
    );
    expect(normaliseChoiceKey("multiple-choice", ["Up", "Down"], "Up-and-down motion")).toBe(
      "Up-and-down motion",
    );
    expect(normaliseChoiceKey("multiple-choice", ["Up", "Down"], "Up. It keeps rising.")).toBe(
      "Up",
    );
  });
  it("does not guess when the letter is out of range or no option is named", () => {
    expect(normaliseChoiceKey("multiple-choice", options, "F. none of these apply")).toBe(
      "F. none of these apply",
    );
    expect(normaliseChoiceKey("multiple-choice", options, "It depends on the frame.")).toBe(
      "It depends on the frame.",
    );
  });
  it("is applied when questions are parsed, so the answer check agrees", () => {
    const [q] = validateAndNormalizeQuestions({
      questions: [
        {
          text: "Which of these quantities is a vector?",
          type: "multiple-choice",
          options,
          correctAnswer: "C. Velocity has direction. Scoring: 10 points for C.",
          points: 10,
        },
      ],
    });
    expect(q.correctAnswer).toBe("C");
    expect(answersAgree(q, "C")).toBe(true);
    expect(answersAgree(q, "A")).toBe(false);
  });
});

describe("scoring guides as short-answer keys", () => {
  const guide =
    "Full credit (10 points) requires: (1) recognizing $v_{0y} = 0$ so vertical motion is $h = \\frac{1}{2}gt^2$ (2 pts); (2) solving for flight time (3 pts).";
  it("are left unchecked instead of flagged", () => {
    expect(looksLikeScoringGuide(guide)).toBe(true);
    expect(
      isCheckable({
        text: "How far does it land?",
        type: "short-answer",
        options: [],
        correctAnswer: guide,
        points: 10,
      }),
    ).toBe(false);
  });
  it("still checks ordinary answers, long or short", () => {
    expect(looksLikeScoringGuide("2.02 s")).toBe(false);
    expect(looksLikeScoringGuide("The ball takes 10 points of data")).toBe(false);
    expect(
      looksLikeScoringGuide(
        "The slope between the 2 points (0, 0) and (3, 6) on the position-time graph is the velocity, which works out to 2 m/s in the positive direction.",
      ),
    ).toBe(false);
    expect(
      isCheckable({
        text: "How long?",
        type: "short-answer",
        options: [],
        correctAnswer: "2.02 s",
        points: 10,
      }),
    ).toBe(true);
  });
});

describe("diagram syntax rules by provider", () => {
  const saved = process.env.AI_PROVIDER;
  afterEach(() => {
    if (saved === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = saved;
  });
  it("sends Gemini the same diagram section as before", () => {
    delete process.env.AI_PROVIDER;
    expect(tutorDiagramSection("solve", "physics-1")).not.toContain("Syntax checks");
    expect(landingDiagramSection()).not.toContain("Syntax checks");
  });
  it("adds the syntax rules for Claude", () => {
    process.env.AI_PROVIDER = "claude";
    expect(tutorDiagramSection("solve", "physics-1")).toContain(CLAUDE_DIAGRAM_SYNTAX);
    expect(tutorDiagramSection("explain")).toContain(CLAUDE_DIAGRAM_SYNTAX);
    expect(landingDiagramSection()).toContain(CLAUDE_DIAGRAM_SYNTAX);
  });
});
