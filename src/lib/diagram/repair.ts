// One repair attempt for a tutor reply whose diagram failed the audit (Claude only; see tutor.ts).
// On the same prompts Gemini 3.8 Flash lost none of its diagrams and Claude Haiku 5.5 lost about one
// in five even with the syntax rules in prompt.ts, so a failed block is sent back once with the
// renderer's messages. The audit still has the last word: a repair that fails it is dropped as before.

import { auditDiagramBlocks, failingDiagramBlocks } from "./blocks";
import { CLAUDE_DIAGRAM_SYNTAX, diagramReference } from "./prompt";

/** A model call: system text and one user message in, reply text and token counts out. */
export type RepairCall = (request: {
  system: string;
  prompt: string;
  maxOutputTokens: number;
}) => Promise<{ text: string; inputTokens: number; outputTokens: number }>;

export interface RepairResult {
  /** The reply to audit and show: the original, or the original with the first failed block replaced. */
  text: string;
  /** Whether a repair call was made, and whether its diagram passed the audit. */
  attempted: boolean;
  repaired: boolean;
  usage: { inputTokens: number; outputTokens: number };
}

const REPAIR_MAX_TOKENS = 600;
/** A diagram source longer than this is not worth sending back. */
const MAX_SRC_CHARS = 2000;

function repairSystem(course?: string): string {
  return `You fix one diagram written in the diagram language below. Keep what is right and change only what the renderer's messages point at. Do not add forces, values or labels the original did not have, and do not change what the diagram shows.

Reply with the corrected diagram source only: no code fence, no explanation.

=== DIAGRAM LANGUAGE ===
${diagramReference(course)}

${CLAUDE_DIAGRAM_SYNTAX}
========================`;
}

/** The diagram source in a repair reply, whether or not the model fenced it. */
function sourceFrom(reply: string): string {
  const fenced = reply.match(/```(?:dg)?[^\n]*\n([\s\S]*?)```/);
  return (fenced ? fenced[1] : reply).trim();
}

const kindOf = (src: string) => src.trim().split(/\s+/)[0] ?? "";
const labelsOf = (src: string) => new Set([...src.matchAll(/"([^"]*)"/g)].map((m) => m[1].trim()));
const forceLines = (src: string) => src.split(/\r?\n/).filter((l) => /^\s*f\s/.test(l)).length;

/**
 * A repair may fix syntax, not redraw. It must be the same kind of diagram, add no force arrows and
 * introduce no quoted label the original lacked, so a fix cannot turn a setup sketch into the
 * free-body diagram or the answer the tutor's rules withhold, or carry in new text.
 */
function sameDiagram(original: string, fixed: string): boolean {
  if (kindOf(original) !== kindOf(fixed)) return false;
  if (forceLines(fixed) > forceLines(original)) return false;
  const had = labelsOf(original);
  for (const label of labelsOf(fixed)) if (!had.has(label)) return false;
  return true;
}

/**
 * Tries once to fix the first failed diagram block in `text`. Never throws: on any failure, or when
 * the fix does not pass the audit, the original text comes back and the caller drops the block as
 * it always has. Only one block is repaired; a reply should hold one diagram.
 */
export async function repairFailedDiagram(
  text: string,
  call: RepairCall,
  course?: string,
): Promise<RepairResult> {
  const usage = { inputTokens: 0, outputTokens: 0 };
  const none: RepairResult = { text, attempted: false, repaired: false, usage };
  const [bad] = failingDiagramBlocks(text);
  if (!bad || !bad.src.trim() || bad.src.length > MAX_SRC_CHARS) return none;
  try {
    const reply = await call({
      system: repairSystem(course),
      prompt: `DIAGRAM:\n${bad.src.trimEnd()}\n\nMESSAGES FROM THE RENDERER:\n${bad.report}`,
      maxOutputTokens: REPAIR_MAX_TOKENS,
    });
    usage.inputTokens = reply.inputTokens;
    usage.outputTokens = reply.outputTokens;
    const fixed = sourceFrom(reply.text);
    if (!fixed || fixed.includes("```")) return { ...none, attempted: true };
    // Splice by position so a "$" in the source is never read as a replacement pattern.
    if (!sameDiagram(bad.src, fixed)) return { ...none, attempted: true };
    const at = bad.index;
    const candidate = `${text.slice(0, at)}\`\`\`dg\n${fixed}\n\`\`\`\n${text.slice(at + bad.block.length)}`;
    // Better only if the audit now removes fewer blocks than it would have.
    const better =
      auditDiagramBlocks(candidate).dropped.length < auditDiagramBlocks(text).dropped.length;
    return { text: better ? candidate : text, attempted: true, repaired: better, usage };
  } catch {
    return { ...none, attempted: true };
  }
}
