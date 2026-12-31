import { billingContext } from "../billing-context";
import { adminDb } from "../firebase-admin";
import { scrubPII, type ScrubLevel } from "../../../functions/src/pii";
import { AiBudgetError, AiInputError, AiProviderError } from "./errors";
import { reserveBudget, settleBudget, estimateMaximumCost } from "../../../functions/src/metering";
import {
  callClaude,
  classifyClaudeError,
  buildClaudeBody,
  resolveClaudeApiKey,
} from "./provider-claude";

/** Legacy request and result types shared by feature modules. Only Anthropic receives requests. */
export interface AiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  [key: string]: unknown;
}
export interface AiContent {
  role?: string;
  parts: AiPart[];
}
export interface AiGenerationConfig {
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
  responseSchema?: unknown;
  [key: string]: unknown;
}
export interface AiRequest {
  contents?: (string | AiContent)[];
  prompt?: string;
  scrubLevel?: ScrubLevel;
  generationConfig?: AiGenerationConfig;
  safetySettings?: unknown[];
  systemInstruction?: string | AiContent;
  /** A shorter time limit for this call, in milliseconds. */
  timeoutMs?: number;
}
export interface AiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  thoughtsTokenCount?: number;
}
export interface AiCandidate {
  content?: { parts?: AiPart[] };
  finishReason?: string;
}
export interface AiChatOptions {
  history?: AiContent[];
  generationConfig?: AiGenerationConfig;
  safetySettings?: unknown[];
  scrubLevel?: ScrubLevel;
}

// Typed failures live in ./errors (RT-17); AiBudgetError stays importable from here for existing callers.
export { AiBudgetError };

/** Scrubs every text part of a conversation turn; other part kinds and non-content values pass through. */
function scrubParts<T>(content: T, names: string[], level: ScrubLevel): T {
  if (!content || typeof content !== "object") return content;
  const parts = (content as { parts?: unknown }).parts;
  if (!Array.isArray(parts)) return content;
  const scrubbed = parts.map((p: unknown) => {
    const text = (p as { text?: unknown } | null)?.text;
    return typeof text === "string" ? { ...(p as object), text: scrubPII(text, names, level) } : p;
  });
  return { ...content, parts: scrubbed };
}

async function generateContent(request: string | AiRequest) {
  // Fail before reserving budget, even for public, research or content requests.
  resolveClaudeApiKey();
  const req: AiRequest = typeof request === "string" ? {} : (request ?? {});
  let contents: AiContent[] = [];
  if (typeof request === "string") {
    contents = [{ parts: [{ text: request }] }];
  } else if (Array.isArray(req?.contents)) {
    contents = req.contents.map((c): AiContent => {
      if (typeof c === "string") return { parts: [{ text: c }] };
      return c;
    });
  } else if (req?.prompt) {
    contents = [{ parts: [{ text: req.prompt }] }];
  }

  // Single choke point for PII: every text part leaves through here (RT-10). Idempotent, so callers
  // that already scrub are unaffected. Names come from billingContext (withScrubNames); with none
  // supplied only pattern PII (email, phone, ids...) is masked.
  const scrubNames = billingContext.getStore()?.scrubNames ?? [];
  // Callers that always scrubbed (student-authored text) opt into 'full'; everything else, notably
  // teacher-authored assignment text, only loses emails and supplied names so dates and long decimals survive.
  const scrubLevel: ScrubLevel = req?.scrubLevel === "full" ? "full" : "contact";
  contents = contents.map((c) => scrubParts(c, scrubNames, scrubLevel));

  // Trusted system instructions stay separate from user turns.
  const system =
    typeof req.systemInstruction === "string"
      ? { parts: [{ text: req.systemInstruction }] }
      : req.systemInstruction;
  const systemText = scrubParts(system, scrubNames, scrubLevel)
    ?.parts?.map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
  const payload = { contents, systemText, generationConfig: { ...req.generationConfig } };
  const body = buildClaudeBody(payload);

  const context = billingContext.getStore();
  // Only the admin-only research and content-pipeline routes are exempt; public landing traffic must
  // always be capped by a budget.
  const isExempt = context?.type === "research" || context?.type === "content";
  if (!context?.organizationId && !isExempt)
    throw new Error("An authenticated network is required for AI");
  const inputBytes = Buffer.byteLength(JSON.stringify(body));
  if (inputBytes > 100000)
    throw new AiInputError("Conversation is too long; start a new conversation");
  let reservation: string | null = null;
  if (context?.organizationId) {
    try {
      reservation = await reserveBudget(
        adminDb,
        context.organizationId,
        context.type,
        context.userId,
        estimateMaximumCost(inputBytes, body.max_tokens),
      );
    } catch (budgetErr) {
      const detail = budgetErr instanceof Error ? budgetErr.message : String(budgetErr);
      if (!isExempt) throw new AiBudgetError(detail);
      console.error(
        `[AI] ${context.type} reservation skipped (exempt type, proceeding uncapped):`,
        detail,
      );
    }
  }
  // Any failure after the hold is taken must release it: charge the input estimate, never leave it pending.
  const settleEstimate = async () => {
    if (!reservation) return;
    try {
      await settleBudget(adminDb, reservation, Math.ceil(inputBytes / 4), 0);
    } catch (settleErr) {
      console.error(
        "[AI] failed to settle reservation after provider failure:",
        settleErr instanceof Error ? settleErr.message : settleErr,
      );
    }
  };

  let result: Awaited<ReturnType<typeof callClaude>>;
  try {
    result = await callClaude(payload, req.timeoutMs);
  } catch (claudeErr) {
    // Credentials or configuration changed during the reservation. No request went out.
    if (claudeErr instanceof AiProviderError) {
      if (reservation) await settleBudget(adminDb, reservation, 0, 0);
      throw claudeErr;
    }
    const kind = classifyClaudeError(claudeErr);
    if (kind.kind === "status") {
      if (reservation) await settleBudget(adminDb, reservation, 0, 0);
      throw new AiProviderError(`AI provider returned ${kind.status}`);
    }
    await settleEstimate();
    if (kind.kind === "connection")
      throw new AiProviderError(`AI provider request failed: ${kind.message}`);
    throw new AiProviderError(`AI provider returned an unreadable body: ${kind.message}`);
  }

  if (!result.usage) {
    if (reservation) {
      console.warn("[AI] provider returned no usage; settling with the input-size estimate");
      await settleEstimate();
    }
  } else if (reservation) {
    await settleBudget(adminDb, reservation, result.usage.input, result.usage.output);
  }

  const text = result.text;
  const usageMetadata: AiUsageMetadata = result.usage
    ? {
        promptTokenCount: result.usage.input,
        candidatesTokenCount: result.usage.output,
        thoughtsTokenCount: 0,
        totalTokenCount: result.usage.input + result.usage.output,
      }
    : { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 };
  const candidates: AiCandidate[] = [
    { content: { parts: [{ text }] }, finishReason: result.finishReason },
  ];

  const responseObj = {
    text: () => text,
    usageMetadata,
    candidates,
  };

  return {
    response: Promise.resolve(responseObj),
  };
}

export const model = {
  generateContent,
  startChat: (options?: AiChatOptions) => {
    const history: AiContent[] = [...(options?.history || [])];
    return {
      async sendMessage(prompt: string | AiContent) {
        const userMsg: AiContent =
          typeof prompt === "string" ? { role: "user", parts: [{ text: prompt }] } : prompt;
        const currentContents = [...history, userMsg];
        const res = await generateContent({
          contents: currentContents,
          generationConfig: options?.generationConfig,
          safetySettings: options?.safetySettings,
          scrubLevel: options?.scrubLevel,
        });
        const respObj = await res.response;
        const modelText = respObj.text();
        history.push(userMsg);
        history.push({ role: "model", parts: [{ text: modelText }] });
        return res;
      },
      getHistory: async () => history,
    };
  },
};

export type AiModel = typeof model;

export const CONTEXT_WINDOW_SIZE = 10;
