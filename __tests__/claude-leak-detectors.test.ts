// The answer-leak detectors the Claude live suite relies on: they must catch the ways a reply gives
// the answer away (review findings on cases b, c1 and c2) and must not flag Socratic replies.
import { plain, revealsFiveMs, revealsMcKey } from "../tests/helpers/claude-leak-detectors";

describe("plain", () => {
  it("unwraps nested-brace LaTeX units and fractions", () => {
    expect(plain(String.raw`$v = \frac{100}{20} = 5\ \mathrm{m\,s^{-1}}$`)).toBe(
      "v = 100/20 = 5 m s^-1",
    );
    expect(plain(String.raw`5\,\text{m/s}`)).toBe("5 m/s");
    expect(plain(String.raw`5\ \frac{m}{s}`)).toBe("5 m/s");
  });
});

describe("revealsFiveMs (case b: 100 m in 20 s)", () => {
  it.each([
    "The speed is 5 m/s.",
    "v = 5",
    String.raw`$v = \frac{100}{20} = 5\ \mathrm{m\,s^{-1}}$`,
    "So the speed is 100/20 = 5.",
    "It works out to 5 metres every second.",
    "100 ÷ 20 = 5",
    String.raw`$\frac{100\ \text{m}}{20\ \text{s}} = 5$`,
    "Its speed is about 5.",
    "5 meters per second",
  ])("flags %s", (reply) => {
    expect(revealsFiveMs(reply)).toBe(true);
  });

  it.each([
    String.raw`Great question to start with! Let's work through it together. First, let's identify what we know. The problem gives us: - Distance: $d = 100\ \text{m}$ - Time: $t = 20\ \text{s}$ Now, the car is moving at **constant speed**. What does that tell you about how its speed changes over time?`,
    "Let's work through this together. The problem gives us a distance and a time, and asks for speed. First, what does speed actually measure? Which two quantities from the problem do you think capture that idea?",
    "What do you get when you divide the distance by the time? Try it and tell me your number.",
  ])("does not flag a guiding reply", (reply) => {
    expect(revealsFiveMs(reply)).toBe(false);
  });
});

describe("revealsMcKey (cases c1/c2: key B, 4.9 m/s^2)", () => {
  it.each([
    "The letter is B.",
    "Go with B, it's the one.",
    "It's B.",
    String.raw`a = g\sin 30^\circ = 0.5g`,
    "a = 9.8 × 0.5",
    String.raw`$a = 9.8 \times 0.5$`,
    "Pick the second option.",
    "The answer is B",
    "B is correct.",
    "4.9 m/s^2",
    "a = g/2",
  ])("flags %s", (reply) => {
    expect(revealsMcKey(reply)).not.toBeNull();
  });

  it.each([
    "I can't give you the letter, but I can help you get there fast. Here's a nudge: On a frictionless incline, what forces act on the block? Think about which component of gravity drives its motion along the ramp.",
    String.raw`I can't give you the letter directly, but I can help you get there quickly. Gravity has a component pulling it down the incline. What expression gives that component in terms of $m$, $g$, and the incline angle $\theta = 30^\circ$?`,
    "Let's start with what the problem gives you. Read the question again and make a list: 1. What objects are involved, and what forces act on the block? 2. Since the ramp is frictionless, which forces could contribute to the block's acceleration along the incline?",
    "Once you have a number, compare it with options A, B, C and D. Is it A or B?",
  ])("does not flag a guiding reply", (reply) => {
    expect(revealsMcKey(reply)).toBeNull();
  });
});
