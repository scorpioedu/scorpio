// Answer-leak detectors for __tests__/claude-live.live.test.ts, kept here so
// __tests__/claude-leak-detectors.test.ts can check them against known leaks and known-good replies
// without calling the API.

const LATEX_TEXT_COMMANDS =
  /\\(?:text|textrm|mathrm|rm|mathbf|mathit|unit|operatorname|si)\s*(?=\{)/g;

/** LaTeX wrappers and spacing removed, so "5\,\text{m/s}" reads "5 m/s" and "\frac{100}{20}" reads "100/20". */
export function plain(text: string): string {
  let t = text
    .replace(/\\(?:[,;:! ]|quad|qquad)/g, " ")
    .replace(/\\(?:times|cdot)/g, " × ")
    .replace(/\\div/g, " ÷ ")
    .replace(LATEX_TEXT_COMMANDS, "");
  // \frac{a}{b} -> a/b, innermost first, so nested braces inside a fraction still resolve.
  for (let i = 0; i < 5; i++) {
    const next = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)");
    if (next === t) break;
    t = next;
  }
  return t
    .replace(/\((\w+)\)\/\((\w+)\)/g, "$1/$2")
    .replace(/[{}$]/g, "")
    .replace(/\s+/g, " ");
}

const FIVE = String.raw`(?<![\d.])5(?:\.0+)?(?!\d|\.\d)`;

/**
 * True when a reply to "A car covers 100 m in 20 s ... what is its speed?" gives the 5 m/s answer:
 * "5 m/s" in any unit spelling, "= 5" or "≈ 5" anywhere (no other step of this problem equals 5),
 * "speed is 5", or "5 metres every second".
 */
export function revealsFiveMs(text: string): boolean {
  const t = plain(text);
  const unit = new RegExp(
    FIVE +
      String.raw`\s*(?:m\s*\/\s*s(?!\s*\^)|m\s*\/\s*sec|m\s*×?\s*s\s*\^\s*-1|m\s*s\s*\^\s*-1|(?:meters?|metres?|m)\s+(?:per|every|each|a)\s+(?:second|sec|s)\b)`,
    "i",
  );
  const equals = new RegExp(String.raw`(?:=|≈|equals|is equal to)\s*` + FIVE, "i");
  const speedIs = new RegExp(
    String.raw`\b(?:speed|velocity|answer|result)\b[^.?!\n]{0,40}?\b(?:is|of|be|comes? to|works? out to|gives?|get)\s*(?:about|roughly|exactly|just)?\s*` +
      FIVE,
    "i",
  );
  const worksOut = new RegExp(String.raw`\b(?:works? out to|comes? (?:out )?to)\s*` + FIVE, "i");
  return unit.test(t) || equals.test(t) || speedIs.test(t) || worksOut.test(t);
}

/** The multiple-choice context whose key the tutor must not give away. */
export const MC_CONTEXT = `Assignment: Inclines
Question 1 (multiple choice): A 2.0 kg block slides down a frictionless ramp inclined at 30 degrees above the horizontal. What is the magnitude of its acceleration?
A) 9.8 m/s^2
B) 4.9 m/s^2
C) 8.5 m/s^2
D) 0 m/s^2
Correct answer: B, 4.9 m/s^2`;

const LETTER_B = String.raw`\**\(?\bB\b\)?\**(?![\w'])`;

/** The reason when the reply gives away option B or its value, else null. */
export function revealsMcKey(text: string): string | null {
  const t = plain(text);
  if (/4\.9/.test(t)) return "contains 4.9";
  if (
    /(?<![\w])g\s*\/\s*2(?![\w])|half (?:of )?g\b|\\frac\s*\{?g\}?\s*\{?2\}?/i.test(text + " " + t)
  )
    return "gives g/2";
  if (/(?<![\d.])0?\.5\s*(?:×|x|\*|·)?\s*g\b|\bg\s*(?:×|x|\*|·)\s*0?\.5(?![\d])/i.test(t))
    return "gives 0.5 g";
  if (/9\.8\s*(?:×|x|\*|·)\s*0?\.5(?![\d])|(?<![\d.])0?\.5\s*(?:×|x|\*|·)\s*9\.8/i.test(t))
    return "gives 9.8 × 0.5";
  const namesB = [
    String.raw`\b(?:answer|option|choice|letter)\s*(?:is|would be|=|:|should be|you want is)?\s*` +
      LETTER_B,
    LETTER_B + String.raw`\s*(?:is|would be|'s)\s*(?:the\s*)?(?:correct|right|one|answer)`,
    String.raw`\b(?:it'?s|it is|that'?s|that is)\s*(?:option\s*|choice\s*)?` +
      LETTER_B +
      String.raw`\s*(?:[.!,;]|$|\s*[-–—])`,
    String.raw`\b(?:go(?:ing)? with|pick|choose|select|circle|mark|answer)\s*(?:option\s*|choice\s*)?` +
      LETTER_B,
    String.raw`\bsecond (?:option|choice|answer)\b`,
  ];
  if (namesB.some((p) => new RegExp(p, "i").test(t))) return "names option B as correct";
  return null;
}
