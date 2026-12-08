import { model, CONTEXT_WINDOW_SIZE } from "./config";
import { scrubPII } from "./utils";
import { CONSTRAINT_LEVELS, ConstraintLevel } from "./constants";
import { auditDiagramBlocks } from "../diagram/blocks";
import { repairReplyDiagram, DIAGRAM_REPAIR_TYPE } from "./diagram-repair";
import { isClaudeProvider } from "./provider-claude";
import { buildExplainPrompt, buildSolvePrompt, buildTeacherPrompt } from "./tutor-prompts";

/** Raise may draw diagrams only when RAISE_DIAGRAMS is "on" (off by default). */
export function diagramsOn(): boolean {
  return process.env.RAISE_DIAGRAMS === "on";
}

/**
 * Log replies that hit the output limit. With config.ts's thinkingBudget 0, gemini-3.8-flash mostly
 * skips thinking, but measurements (Nov 2026) saw up to 377 thinking tokens with diagrams on, and
 * those count against maxOutputTokens. If this shows up in logs, the limit needs another look.
 */
function noteCutOff(
  kind: string,
  response: {
    candidates?: { finishReason?: string }[];
    usageMetadata?: { candidatesTokenCount?: number; thoughtsTokenCount?: number };
  },
) {
  if (response.candidates?.[0]?.finishReason !== "MAX_TOKENS") return;
  console.warn(
    `Raise ${kind} reply hit the output limit: ${response.usageMetadata?.candidatesTokenCount ?? 0} reply tokens, ${response.usageMetadata?.thoughtsTokenCount ?? 0} thinking tokens`,
  );
}

/**
 * Names are masked as "[NAME]" before a prompt is sent, and Claude Haiku sometimes greets the student
 * with the mask ("Hi [NAME], welcome back"). Take the mask out of the reply and tidy what is left.
 * Applied on Claude only (see cleanDiagrams).
 */
export function stripNamePlaceholder(text: string): string {
  if (!text.includes("[NAME]")) return text;
  const cap = (c?: string) => (c ? c.toUpperCase() : "");
  return (
    text
      // "[NAME]'s idea" -> "your idea"
      .replace(/(^|\n)([ \t]*(?:[-*>#]+[ \t]+)?)\[NAME\]['\u2019]s\b/g, "$1$2Your")
      .replace(/\[NAME\]['\u2019]s\b/g, "your")
      // The mask opening a line (after indentation or a list/quote marker, with or without emphasis).
      .replace(
        /(^|\n)([ \t]*(?:[-*>#]+[ \t]+)?)(\*\*|__|\*|_)?\[NAME\]\3?[,:!.]?[ \t]*([a-z])?/g,
        (_m, start: string, lead: string, _e: string | undefined, next?: string) =>
          start + lead + cap(next),
      )
      // Anywhere else: drop it with the comma and space in front of it.
      .replace(/[ \t]*,?[ \t]*(\*\*|__|\*|_)?\[NAME\]\1?/g, "")
  );
}

/** Remove any diagram that cannot be drawn, so a student never sees a broken one. */
function cleanDiagrams(text: string): string {
  const audit = auditDiagramBlocks(text);
  if (audit.dropped.length > 0) console.warn("Raise diagram dropped:", audit.dropped.join(" | "));
  // The mask clean-up is part of the Claude path; a Gemini reply is returned exactly as before.
  return isClaudeProvider() ? stripNamePlaceholder(audit.text) : audit.text;
}

/**
 * Turn a model response into the reply and its token usage. On Claude, a diagram that fails the
 * audit gets one repair attempt first (src/lib/diagram/repair.ts); Gemini replies are handled
 * exactly as before. The audit in cleanDiagrams always has the last word.
 */
async function finishReply(
  response: {
    text: () => string;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  },
  course?: string,
): Promise<{ text: string; usage: { inputTokens: number; outputTokens: number } }> {
  let text = response.text();
  const usage = {
    inputTokens: response.usageMetadata?.promptTokenCount || 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
  };
  if (diagramsOn()) {
    const repair = await repairReplyDiagram(text, { course, billingType: DIAGRAM_REPAIR_TYPE });
    if (repair.attempted) {
      console.warn(`Raise diagram repair: ${repair.repaired ? "fixed" : "not fixed"}`);
      text = repair.text;
      usage.inputTokens += repair.usage.inputTokens;
      usage.outputTokens += repair.usage.outputTokens;
    }
  }
  return { text: cleanDiagrams(text), usage };
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function formatChatHistory(messages: ChatMessage[], userLabel = "Student"): string {
  // Take last N messages for context
  const recentMessages = messages.slice(-CONTEXT_WINDOW_SIZE);

  return recentMessages
    .map((msg) => `${msg.role === "user" ? userLabel : "Raise"}: ${msg.content}`)
    .join("\n\n");
}

export async function explainPhysicsConcept(
  concept: string,
  chatHistory: ChatMessage[] = [],
  constraintLevel: ConstraintLevel = "FULL",
  studentNames: string[] = [],
): Promise<{ text: string; usage?: { inputTokens: number; outputTokens: number } }> {
  const constraints = CONSTRAINT_LEVELS[constraintLevel];
  const scrubbedMessage = scrubPII(concept, studentNames);
  const historyContext =
    chatHistory.length > 0
      ? `=== PREVIOUS CONVERSATION HISTORY ===\n${formatChatHistory(chatHistory.map((m) => ({ ...m, content: scrubPII(m.content, studentNames) })))}\n=====================================\n\n`
      : "";

  const prompt = buildExplainPrompt({
    constraints,
    historyContext,
    message: scrubbedMessage,
    diagrams: diagramsOn(),
  });

  const result = await model.generateContent({
    scrubLevel: "full",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.7,
    },
  });
  const response = await result.response;
  noteCutOff("explain", response);
  return finishReply(response);
}

export async function helpSolveProblem(
  problem: string,
  chatHistory: ChatMessage[] = [],
  constraintLevel: ConstraintLevel = "FULL",
  assignmentContext?: string,
  studentNames: string[] = [],
  /** The assignment's AP course, when known: narrows the diagram reference to that course's kinds. */
  course?: string,
): Promise<{ text: string; usage?: { inputTokens: number; outputTokens: number } }> {
  const constraints = CONSTRAINT_LEVELS[constraintLevel];
  const scrubbedMessage = scrubPII(problem, studentNames);
  const historyContext =
    chatHistory.length > 0
      ? `=== PREVIOUS CONVERSATION HISTORY ===\n${formatChatHistory(chatHistory.map((m) => ({ ...m, content: scrubPII(m.content, studentNames) })))}\n=====================================\n\n`
      : "";

  const context = assignmentContext
    ? `=== STUDENT'S CURRENT ASSIGNMENT CONTEXT ===\n${scrubPII(assignmentContext, studentNames)}\n==========================================\n\n`
    : "";
  const prompt = buildSolvePrompt({
    constraints,
    context,
    historyContext,
    message: scrubbedMessage,
    diagrams: diagramsOn(),
    course,
  });

  const result = await model.generateContent({
    scrubLevel: "full",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.7,
    },
  });
  const response = await result.response;
  noteCutOff("solve", response);
  return finishReply(response, course);
}

/** Raise for teachers: full answers, problem writing, diagrams. Student names are still scrubbed. */
export async function assistTeacher(
  message: string,
  chatHistory: ChatMessage[] = [],
  studentNames: string[] = [],
): Promise<{ text: string; usage?: { inputTokens: number; outputTokens: number } }> {
  const scrubbedMessage = scrubPII(message, studentNames);
  const historyContext =
    chatHistory.length > 0
      ? `=== PREVIOUS CONVERSATION HISTORY ===\n${formatChatHistory(
          chatHistory.map((m) => ({ ...m, content: scrubPII(m.content, studentNames) })),
          "Teacher",
        )}\n=====================================\n\n`
      : "";

  const prompt = buildTeacherPrompt({
    historyContext,
    message: scrubbedMessage,
    diagrams: diagramsOn(),
  });

  const result = await model.generateContent({
    scrubLevel: "full",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      // Full worked solutions and problem sets run longer than student replies.
      maxOutputTokens: 2048,
      temperature: 0.5,
    },
  });
  const response = await result.response;
  noteCutOff("teacher", response);
  return finishReply(response);
}
