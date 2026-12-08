import type { AssignmentQuestion } from "../types";

export { scrubPII } from "../../../functions/src/pii";

// Helper: Split text into question chunks (robust, skips section headers, requires min text length)
export function splitIntoQuestions(text: string): string[] {
  const lines = text.split("\n");
  const chunks: string[] = [];
  let currentChunk = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // Skip empty lines
    if (!line) {
      if (currentChunk) {
        currentChunk += "\n";
      }
      continue;
    }
    // Check if this is a new question (number at start followed by period or paren, then text)
    // Must have at least 10 characters after the number to be a real question
    const isNewQuestion = /^\s*\d+[\.)]\s+.{10,}/.test(line);
    if (isNewQuestion) {
      // Save previous chunk
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }
      currentChunk = line;
    } else {
      // Add to current chunk
      if (currentChunk) {
        currentChunk += "\n" + line;
      } else {
        currentChunk = line;
      }
    }
  }
  // Save last chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }
  return chunks.filter((c) => c.length > 10);
}

// Helper: Repair incomplete JSON
export function repairIncompleteJson(json: string): string {
  const lastCompleteObject = json.lastIndexOf("}");
  if (lastCompleteObject !== -1) {
    json = json.substring(0, lastCompleteObject + 1);
  }
  if (!json.endsWith("]")) {
    json += "]";
  }
  json = json.replace(/,\s*\]/, "]");
  return json;
}

/**
 * A choice question is graded by comparing the student's option with the key, so the key must be
 * one option and nothing else. Models sometimes write "B. Because the velocity is constant...
 * Scoring: 10 points for B" or "True, since...". Reduce such a key to the option it names; leave
 * any key that is already an option, a bare letter, or that names no option.
 */
export function normaliseChoiceKey(
  type: AssignmentQuestion["type"],
  options: string[],
  key: string,
): string {
  const k = key.trim();
  if (type === "true-false") {
    const m = k.match(/^(true|false)\b(?=\s*[.,:;(\u2014-]|\s+(?:because|since|as)\b)/i);
    return m && k.length > m[1].length ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : key;
  }
  if (type !== "multiple-choice") return key;
  // A model can return numbers as options; anything that is not text is left for the caller.
  options = options.filter((o): o is string => typeof o === "string");
  if (options.length < 2) return key;
  const lower = k.toLowerCase();
  if (options.some((o) => o.trim().toLowerCase() === lower)) return key;
  const lettered = k.match(/^(?:option\s+)?\(?([A-Ja-j])[.):]\s+\S/);
  if (lettered) {
    const letter = lettered[1].toUpperCase();
    if (letter.charCodeAt(0) - 65 < options.length) return letter;
  }
  // The option's own text followed by an explanation: the longest option the key starts with.
  const starts = options
    .map((o) => o.trim())
    .filter(
      (o) =>
        o &&
        lower.startsWith(o.toLowerCase()) &&
        /^(?:[.,:;]?\s|\s*[(\u2014])/.test(k.slice(o.length)),
    )
    .sort((a, b) => b.length - a.length);
  return starts[0] ?? key;
}

export function validateAndNormalizeQuestions(data: unknown): AssignmentQuestion[] {
  let questions: Record<string, unknown>[] = [];

  // 1. Resolve to an array
  if (Array.isArray(data)) {
    questions = data;
  } else if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    // If it's an object with a 'questions' or 'items' key
    if (Array.isArray(obj.questions)) {
      questions = obj.questions;
    } else if (Array.isArray(obj.items)) {
      questions = obj.items;
    } else {
      // If it's a single question object, wrap it
      if (obj.text || obj.question) {
        questions = [obj];
      } else {
        console.error("No array found in AI JSON response:", data);
        throw new Error("AI returned a JSON object but no list of questions was found.");
      }
    }
  }

  if (questions.length === 0) {
    throw new Error("AI returned an empty result or invalid structure.");
  }

  // 2. Validate and normalize questions
  const validatedQuestions = questions
    .map((q, index): AssignmentQuestion | null => {
      // Attempt to salvage question even if text is in a different property
      const qText = q.text || q.question || q.problem || "";
      if (!qText || typeof qText !== "string") {
        console.warn(`Question ${index + 1} has no text:`, q);
        return null;
      }

      const validTypes = ["multiple-choice", "true-false", "short-answer", "text"];
      const type = validTypes.includes(q.type as string)
        ? (q.type as AssignmentQuestion["type"])
        : "text";

      const options = Array.isArray(q.options) ? (q.options.filter(Boolean) as string[]) : [];
      const rawKey = q.correctAnswer || q.answer || "";
      return {
        text: qText.trim(),
        type,
        options,
        correctAnswer: (typeof rawKey === "string"
          ? normaliseChoiceKey(type, options, rawKey)
          : rawKey) as string,
        points: Number(q.points) || 10,
      };
    })
    .filter((q): q is AssignmentQuestion => q !== null);

  if (validatedQuestions.length === 0) {
    throw new Error("No valid questions could be extracted from the AI response.");
  }

  console.log(`Successfully parsed ${validatedQuestions.length} questions`);
  return validatedQuestions;
}

export function classifyQuestion(question: string): "declarative" | "problem-solving" {
  const declarativeKeywords = [
    "what is",
    "define",
    "explain",
    "describe",
    "formula for",
    "equation for",
    "law of",
    "tell me about",
    "how does",
    "why does",
  ];

  const problemKeywords = [
    "calculate",
    "find",
    "solve",
    "what's the answer",
    "determine",
    "compute",
    "how much",
    "how fast",
    // Check for numbers in question
    /\d+\s*(kg|m|s|N|J)/,
  ];

  const lowerQ = question.toLowerCase();

  if (declarativeKeywords.some((kw) => lowerQ.includes(kw))) {
    return "declarative";
  }

  if (
    problemKeywords.some((kw) => (typeof kw === "string" ? lowerQ.includes(kw) : kw.test(question)))
  ) {
    return "problem-solving";
  }

  // Default to declarative if ambiguous
  return "declarative";
}
