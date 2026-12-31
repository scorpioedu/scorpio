import Anthropic from "@anthropic-ai/sdk";
import type { AiContent, AiGenerationConfig } from "./config";
import { AiProviderError } from "./errors";

/** Server-side Anthropic Messages transport. config.ts handles privacy and billing. */
export const DEFAULT_CLAUDE_MODEL = "claude-haiku-5-5";

/** The billed and sent maxOutputTokens use the same default and ceiling. */
export function clampMaxTokens(requested: number | undefined): number {
  return Math.min(requested || 2048, 8192);
}

export function isClaudeProvider(env: Record<string, string | undefined> = process.env): boolean {
  return env.AI_PROVIDER === "claude";
}

export function claudeModelName(env: Record<string, string | undefined> = process.env): string {
  const configured = env.AI_MODEL?.trim();
  if (configured && configured !== DEFAULT_CLAUDE_MODEL)
    throw new AiProviderError(`AI_MODEL must be ${DEFAULT_CLAUDE_MODEL}`);
  return DEFAULT_CLAUDE_MODEL;
}

/** ANTHROPIC_API_KEY, else CLAUDE_API_KEY. The message names the variables, never a value. */
export function resolveClaudeApiKey(env: Record<string, string | undefined> = process.env): string {
  if (!isClaudeProvider(env)) throw new AiProviderError("AI_PROVIDER must be claude");
  const key = env.ANTHROPIC_API_KEY?.trim() || env.CLAUDE_API_KEY?.trim();
  if (!key || !/^[!-~]+$/.test(key))
    throw new AiProviderError("Set the server-only ANTHROPIC_API_KEY (or CLAUDE_API_KEY)");
  return key;
}

export type ClaudeFinishReason = "STOP" | "MAX_TOKENS" | "SAFETY";

export interface ClaudeTransportRequest {
  /** Already scrubbed conversation turns. */
  contents: AiContent[];
  /** Already scrubbed system instruction text, if any. */
  systemText?: string;
  generationConfig?: AiGenerationConfig;
}

export interface ClaudeTransportResult {
  text: string;
  /** null when the provider reported no usage; config.ts then settles the input estimate. */
  usage: { input: number; output: number } | null;
  finishReason: ClaudeFinishReason;
}

/** Appended to `system` when the caller asked for JSON (Claude has no JSON mime switch and Haiku 5.5 rejects prefill). */
export const JSON_MODE_SUFFIX =
  "Reply with the JSON only: no code fence, no commentary before or after it.";

const ASSISTANT_PREFIX_LABEL = "Earlier assistant message:";

function partsText(content: AiContent): string {
  if (!content || !Array.isArray(content.parts)) return "";
  return content.parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
}

/**
 * Conversation turns to Claude messages: role "model" becomes "assistant", any other or missing role is
 * "user", consecutive same-role turns are merged (joined by a blank line), empty or whitespace-only
 * turns are dropped (the Messages API rejects text with no non-whitespace character),
 * and leading assistant turns are folded into the first user turn so the conversation starts with a
 * user turn and no text is lost.
 */
export function contentsToMessages(contents: AiContent[]): Anthropic.MessageParam[] {
  const turns: { role: "user" | "assistant"; text: string }[] = [];
  for (const c of contents) {
    const text = partsText(c);
    if (!text.trim()) continue;
    const role = c?.role === "model" || c?.role === "assistant" ? "assistant" : "user";
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.text = `${last.text}\n\n${text}`;
    else turns.push({ role, text });
  }
  if (turns[0]?.role === "assistant") {
    const lead = turns.shift()!;
    const folded = `${ASSISTANT_PREFIX_LABEL}\n${lead.text}`;
    // After merging, the next turn (if any) is a user turn.
    if (turns[0]) turns[0].text = `${folded}\n\n${turns[0].text}`;
    else turns.unshift({ role: "user", text: folded });
  }
  return turns.map((t) => ({ role: t.role, content: t.text }));
}

export function isJsonMode(generationConfig?: AiGenerationConfig): boolean {
  return generationConfig?.responseMimeType === "application/json";
}

/** The system text Claude receives: the caller's instruction plus the JSON-only line in JSON mode. */
export function buildSystem(systemText: string | undefined, jsonMode: boolean): string | undefined {
  const base = systemText || "";
  if (!jsonMode) return base || undefined;
  return base ? `${base}\n\n${JSON_MODE_SUFFIX}` : JSON_MODE_SUFFIX;
}

const FENCED = /^\s*```[\w-]*[^\S\n]*\n([\s\S]*?)\n?[^\S\n]*```\s*$/;

/** Strips one code fence that wraps the whole reply; any other reply is returned unchanged. */
export function stripJsonFence(text: string): string {
  const m = FENCED.exec(text);
  return m ? m[1] : text;
}

export function mapStopReason(stopReason: string | null | undefined): ClaudeFinishReason {
  if (stopReason === "max_tokens") return "MAX_TOKENS";
  if (stopReason === "refusal") return "SAFETY";
  return "STOP";
}

/** Input counts every prompt token, cached or not; output is output_tokens (thinking is disabled). */
export function mapUsage(
  usage: Partial<Anthropic.Usage> | null | undefined,
): { input: number; output: number } | null {
  if (!usage) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
  return {
    input:
      n(usage.input_tokens) +
      n(usage.cache_creation_input_tokens) +
      n(usage.cache_read_input_tokens),
    output: n(usage.output_tokens),
  };
}

/** Text of a Claude response: every text block, in order. */
export function responseText(content: Anthropic.ContentBlock[] | null | undefined): string {
  if (!Array.isArray(content)) return "";
  return content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

export type ClaudeErrorKind =
  | { kind: "status"; status: number }
  | { kind: "connection"; message: string }
  | { kind: "other"; message: string };

/**
 * Classifies a thrown error from the SDK by type only (never by message text). "status" carries no
 * body; "connection" covers network failures, SDK timeouts and the overall deadline, whose SDK
 * messages are fixed strings without provider content.
 */
export function classifyClaudeError(e: unknown): ClaudeErrorKind {
  if (e instanceof Anthropic.APIError && typeof e.status === "number")
    return { kind: "status", status: e.status };
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.APIUserAbortError)
    return { kind: "connection", message: e.message || "connection error" };
  if (e && typeof e === "object" && (e as { name?: unknown }).name === "TimeoutError")
    return { kind: "connection", message: "Request timed out." };
  if (e instanceof Anthropic.APIError) return { kind: "connection", message: "connection error" };
  return { kind: "other", message: e instanceof Error ? e.name : "unknown" };
}

/**
 * Whole-call ceiling. The call is non-streaming, so nothing arrives until the
 * whole reply is generated: one attempt must get the full 60 s. The SDK's
 * per-attempt timeout is therefore set past the deadline, so it never fires and the SDK never
 * restarts a slow generation (it retries its own timeouts). The deadline signal is what stops a slow
 * call, and the SDK does not retry a caller abort. Fast failures (429, 5xx, connection) still get the
 * one retry, inside the same deadline.
 */
export const CLAUDE_DEADLINE_MS = 60000;
export const CLAUDE_ATTEMPT_TIMEOUT_MS = CLAUDE_DEADLINE_MS + 5000;

/** The deadline for one call: the caller's shorter limit when it gives a sane one, else the ceiling. */
export function claudeDeadline(requested?: number): number {
  if (typeof requested !== "number" || !Number.isFinite(requested) || requested < 1000)
    return CLAUDE_DEADLINE_MS;
  return Math.min(Math.floor(requested), CLAUDE_DEADLINE_MS);
}
const CLAUDE_MAX_RETRIES = 1;

let cached: { key: string; client: Anthropic } | null = null;

/** Lazily built client. `fetch` defers to globalThis.fetch at call time so jest spies intercept it. */
function getClaudeClient(apiKey: string): Anthropic {
  if (cached && cached.key === apiKey) return cached.client;
  const client = new Anthropic({
    apiKey,
    // Supplying both explicitly bypasses SDK environment and credential-profile routing.
    baseURL: "https://api.anthropic.com",
    fetchOptions: { redirect: "error" },
    timeout: CLAUDE_ATTEMPT_TIMEOUT_MS,
    maxRetries: CLAUDE_MAX_RETRIES,
    fetch: (url, init) => globalThis.fetch(url, init),
    // Prompts carry student text: keep it out of SDK logs and tracing spans.
    logLevel: "off",
    openTelemetry: false,
  });
  cached = { key: apiKey, client };
  return client;
}

/** Builds the Messages API body. Exported for tests; no sampling params, thinking disabled. */
export function buildClaudeBody(req: ClaudeTransportRequest, model: string = claudeModelName()) {
  const jsonMode = isJsonMode(req.generationConfig);
  const system = buildSystem(req.systemText, jsonMode);
  const body: Anthropic.MessageCreateParamsNonStreaming = {
    model,
    max_tokens: clampMaxTokens(req.generationConfig?.maxOutputTokens),
    messages: contentsToMessages(req.contents),
    thinking: { type: "disabled" },
  };
  if (system) body.system = system;
  return body;
}

/** Sends one request. SDK errors propagate unchanged; config.ts classifies them and settles the budget. */
export async function callClaude(
  req: ClaudeTransportRequest,
  /** A shorter ceiling for this call (a diagram repair); never longer than CLAUDE_DEADLINE_MS. */
  deadlineMs?: number,
): Promise<ClaudeTransportResult> {
  const client = getClaudeClient(resolveClaudeApiKey());
  const body = buildClaudeBody(req);
  const message = await client.messages.create(body, {
    signal: AbortSignal.timeout(claudeDeadline(deadlineMs)),
  });
  const raw = responseText(message.content);
  return {
    text: isJsonMode(req.generationConfig) ? stripJsonFence(raw) : raw,
    usage: mapUsage(message.usage),
    finishReason: mapStopReason(message.stop_reason),
  };
}
