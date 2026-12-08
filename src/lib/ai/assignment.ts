import { model, type GeminiModel } from "./config";
import type { AssignmentQuestion } from "../types";
import { AiOutputError } from "./errors";
import { ClientError } from "../client-error";
import { splitIntoQuestions, validateAndNormalizeQuestions } from "./utils";
import {
  checkAnswers,
  dropNearDuplicates,
  type CheckedQuestion,
  type TokenUsage,
} from "./answer-check";

// Helper: Parse a single batch of questions using Gemini
async function parseSingleBatch(
  batchText: string,
  startNumber: number,
  model: GeminiModel,
): Promise<{ questions: unknown[]; usage: { inputTokens: number; outputTokens: number } }> {
  const prompt = `Parse these quiz questions into a JSON array. Return ONLY the JSON array, no markdown, no other text.

QUESTIONS:
${batchText}

Return a JSON array where each object has:
- "text": question text (string)
- "type": "multiple-choice", "true-false", "short-answer", or "text" (string)
- "options": array of option strings (empty array if not multiple choice)
- "correctAnswer": the correct answer (string)

IMPORTANT: 
- Return ONLY the JSON array starting with [ and ending with ]
- Do NOT include markdown code blocks
- Do NOT include any explanatory text
- Ensure the JSON is complete and valid

Example: [{"text":"What is 2+2?","type":"multiple-choice","options":["2","3","4","5"],"correctAnswer":"4"}]

JSON array:`;

  const result = await model.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: 2048,
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });
  const response = await result.response;
  const responseText = response.text().trim();

  // Extract only the array portion for robustness
  const startIdx = responseText.indexOf("[");
  const endIdx = responseText.lastIndexOf("]");

  if (startIdx === -1 || endIdx === -1) {
    throw new AiOutputError(`Failed to extract JSON array from batch starting at ${startNumber}`);
  }

  const cleanJson = responseText.substring(startIdx, endIdx + 1).trim();

  try {
    const parsed = JSON.parse(cleanJson);
    if (!Array.isArray(parsed)) {
      throw new AiOutputError("Parsed result is not an array");
    }
    return {
      questions: parsed,
      usage: {
        inputTokens: response.usageMetadata?.promptTokenCount || 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      },
    };
  } catch (e) {
    throw new AiOutputError(
      `Failed to parse questions in batch starting at ${startNumber}: ${e instanceof Error ? e.name : "invalid JSON"}`,
    );
  }
}

/**
 * Simple rule-based parser that doesn't use AI - faster and more reliable for standard formats
 */
export { parseQuestionsManually } from "../assignment-parser";

/** Most questions asked of the model in one call, so the reply stays inside the output-token cap. */
export const GENERATION_BATCH_SIZE = 10;

export interface GenerationResult {
  questions: CheckedQuestion[];
  usage?: TokenUsage;
  /** Model calls made: generation and answer checks. */
  calls?: number;
  /** Set when fewer questions were made than asked for; says how many. */
  message?: string;
}

function generationPrompt(
  topic: string,
  count: number,
  difficulty: string,
  questionType: string,
  learningObjectives: string | undefined,
  earlier: string[],
): string {
  return `You are an expert curriculum designer.
    Generate ${count} professional and academic questions about "${topic}" at a ${difficulty} level.

    ${learningObjectives ? `CONTEXT/LEARNING OBJECTIVES:\n"${learningObjectives}"\n` : ""}

    Question type: ${questionType} (if mixed, generate a variety).
${
  earlier.length
    ? `
    ALREADY WRITTEN (write different questions; do not repeat or reword any of these):
${earlier.map((stem) => `    - ${stem.replace(/\s+/g, " ").slice(0, 200)}`).join("\n")}
`
    : ""
}
    INSTRUCTIONS:
    1. Core Principles: Focus on fundamental concepts and accurate representation.
    2. LaTeX Support: ALWAYS use LaTeX for math/physics formulas (e.g., $E=mc^2$).
    3. Rubric Synthesis: Provide a grading guide or correct answer for EVERY question.${
      process.env.AI_PROVIDER === "claude"
        ? `
       For multiple-choice, true-false and short-answer questions, "correctAnswer" is the answer alone: the option's letter, "True" or "False", or the value with its unit (for example "2.02 s"). No explanation and no point breakdown. Only "text" questions get a scoring guide.`
        : ""
    }
    4. Quality: Ensure high academic standards for the ${difficulty} target.

    Return ONLY a valid JSON object. Do not include any comments or extra characters.
    Format:
    {
      "questions": [
        {
          "text": "Question text using LaTeX...",
          "type": "multiple-choice | true-false | short-answer | text",
          "options": ["A", "B", "C", "D"],
          "correctAnswer": "Answer or scoring guide...",
          "points": 10
        }
      ]
    }
    `;
}

/** One model call: up to GENERATION_BATCH_SIZE questions, parsed and normalised. */
async function generateBatch(
  prompt: string,
): Promise<{ questions: AssignmentQuestion[]; usage: TokenUsage }> {
  // Explicitly set generation configuration for JSON response
  const result = await model.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
    },
  });
  const response = await result.response;
  let text = response.text()?.trim() || "";

  // Safety check for empty or blocked response
  if (!text || text.length < 2) {
    const empty = "AI returned an empty response. Please try with a more specific topic.";
    throw new AiOutputError(empty, empty);
  }

  // Aggressive cleanup for JSON results
  // 1. Remove Markdown code blocks if present
  if (text.includes("```")) {
    text = text.replace(/```json\n?|```\n?|```$/g, "").trim();
  }

  // 2. Identify the likely JSON structure (could be an array or an object)
  const jsonStartIdx = text.search(/[\[\{]/);
  const jsonEndIdx = Math.max(text.lastIndexOf("]"), text.lastIndexOf("}"));

  if (jsonStartIdx === -1 || jsonEndIdx === -1) {
    console.error("AI did not return any JSON structure. Raw text:", text);
    const msg = "AI returned a non-JSON response. Please try adjusting the topic context.";
    throw new AiOutputError(msg, msg);
  }

  const cleanJson = text.substring(jsonStartIdx, jsonEndIdx + 1).trim();

  let parsedData: unknown;
  try {
    // No comment stripping: a "//" regex corrupts any string containing a URL. The result is
    // validated by validateAndNormalizeQuestions below.
    parsedData = JSON.parse(cleanJson);
  } catch (parseError) {
    console.error("Error parsing AI JSON:", cleanJson);
    try {
      // Very aggressive recovery for truncated JSON
      let recovery = cleanJson
        .replace(/,\s*\]/g, "]")
        .replace(/,\s*\}/g, "}")
        .replace(/[\n\r]/g, " ");

      // If it's still failing and looks truncated, try to close it
      if (!recovery.endsWith("}") && !recovery.endsWith("]")) {
        // Heuristic: determine if we are inside a string or array
        const openBrackets = (recovery.match(/\[/g) || []).length;
        let closeBrackets = (recovery.match(/\]/g) || []).length;
        const openCurly = (recovery.match(/\{/g) || []).length;
        let closeCurly = (recovery.match(/\}/g) || []).length;

        // If we're inside a string (odd number of unescaped quotes)
        const quotes = (recovery.match(/(^|[^\\])\"/g) || []).length;
        if (quotes % 2 !== 0) {
          // If ends with a partial escape, strip it
          if (recovery.endsWith("\\")) recovery = recovery.slice(0, -1);
          recovery += '\"';
        }

        // Balance the brackets and braces
        while (openCurly > closeCurly) {
          recovery += "}";
          closeCurly++;
        }
        while (openBrackets > closeBrackets) {
          recovery += "]";
          closeBrackets++;
        }
      }

      parsedData = JSON.parse(recovery);
    } catch (e) {
      // Check if truncate reason was tokens
      const isTruncated = response.candidates?.[0]?.finishReason === "MAX_TOKENS";

      const msg = isTruncated
        ? "The assignment was too long for the AI to finish. Try generating fewer questions or a less complex topic."
        : "AI generated an incomplete or invalid question format. This usually happens with very complex topics; try a more specific topic.";
      throw new AiOutputError(msg, msg);
    }
  }

  return {
    questions: validateAndNormalizeQuestions(parsedData),
    usage: {
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
    },
  };
}

/**
 * Generates `count` questions in batches of at most GENERATION_BATCH_SIZE per model call. Later
 * batches are told the earlier stems; near-duplicates are dropped and the list is cut to `count`.
 * When a batch comes back short there is one extra top-up call; if the list is still short (or a
 * later batch fails) the questions made so far are returned with a `message` saying how many.
 * Each batch's answers are then checked by one more call that never sees them (answer-check.ts),
 * run while the next batch generates. A failed check leaves its questions "unchecked".
 */
export async function generateAssignmentQuestions(
  topic: string,
  count: number,
  difficulty: string,
  questionType: string = "mixed",
  learningObjectives?: string,
): Promise<GenerationResult> {
  try {
    const wanted = Math.max(1, Math.floor(Number(count)) || 1);
    const maxCalls = Math.ceil(wanted / GENERATION_BATCH_SIZE) + 1;
    const usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
    const kept: AssignmentQuestion[] = [];
    const checks: ReturnType<typeof checkAnswers>[] = [];
    let calls = 0;

    for (let call = 0; call < maxCalls && kept.length < wanted; call++) {
      const size = Math.min(GENERATION_BATCH_SIZE, wanted - kept.length);
      let batch: Awaited<ReturnType<typeof generateBatch>>;
      try {
        calls++;
        batch = await generateBatch(
          generationPrompt(
            topic,
            size,
            difficulty,
            questionType,
            learningObjectives,
            kept.map((q) => q.text),
          ),
        );
      } catch (error) {
        // The first batch failing is the request failing; a later one keeps what was made.
        if (!kept.length) throw error;
        console.error(
          "A later generation batch failed:",
          error instanceof Error ? error.message : error,
        );
        break;
      }
      usage.inputTokens += batch.usage.inputTokens;
      usage.outputTokens += batch.usage.outputTokens;
      const fresh = dropNearDuplicates(batch.questions, kept).slice(0, size);
      if (!fresh.length) break;
      kept.push(...fresh);
      checks.push(checkAnswers(fresh, model));
    }

    const questions: CheckedQuestion[] = [];
    for (const checked of await Promise.all(checks)) {
      questions.push(...checked.questions);
      usage.inputTokens += checked.usage.inputTokens;
      usage.outputTokens += checked.usage.outputTokens;
      if (checked.called) calls++;
    }
    return {
      questions,
      usage,
      calls,
      ...(questions.length < wanted
        ? { message: `Made ${questions.length} of the ${wanted} questions you asked for.` }
        : {}),
    };
  } catch (error) {
    console.error("Error generating questions:", error);
    if (error instanceof Error) throw error;
    return { questions: [] };
  }
}

/**
 * Parses pasted text (from Google Forms, Word, etc.) and extracts questions
 * using AI to intelligently identify question text, types, and options
 */
export async function parseQuestionsFromText(
  text: string,
): Promise<{
  questions: AssignmentQuestion[];
  usage?: { inputTokens: number; outputTokens: number };
}> {
  try {
    // Split text into individual questions first
    const questionChunks = splitIntoQuestions(text);
    if (questionChunks.length === 0) {
      throw new ClientError("No questions found in the text. Please check the format.");
    }
    // Process in batches of 5 questions to avoid token limits
    const BATCH_SIZE = 5;
    const allQuestions: unknown[] = [];
    let totalPromptTokens = 0;
    let totalCandidateTokens = 0;

    for (let i = 0; i < questionChunks.length; i += BATCH_SIZE) {
      const batch = questionChunks.slice(i, i + BATCH_SIZE);
      const batchText = batch.join("\n\n");
      const { questions: batchQuestions, usage } = await parseSingleBatch(batchText, i + 1, model);

      if (usage) {
        totalPromptTokens += usage.inputTokens;
        totalCandidateTokens += usage.outputTokens;
      }

      allQuestions.push(...batchQuestions);
      // Small delay between batches to avoid rate limits
      if (i + BATCH_SIZE < questionChunks.length) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    return {
      questions: validateAndNormalizeQuestions(allQuestions),
      usage: { inputTokens: totalPromptTokens, outputTokens: totalCandidateTokens },
    };
  } catch (error) {
    console.error("Error parsing questions from text:", error);
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("An unexpected error occurred while parsing questions.");
  }
}
