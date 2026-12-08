// The diagram repair as Raise and the Try AI page use it: Claude only, one short metered call.
// The repair logic itself is in src/lib/diagram/repair.ts.

import { model } from "./config";
import { isClaudeProvider } from "./provider-claude";
import { billingContext } from "../billing-context";
import { repairFailedDiagram, type RepairCall, type RepairResult } from "../diagram/repair";

/** Billing type for a tutor's diagram repair: metered, never counted as a student hint. */
export const DIAGRAM_REPAIR_TYPE = "diagram-repair";

/**
 * A repair writes a few lines of diagram source and normally returns in a couple of seconds. The
 * person is already waiting on the first reply, so a slow repair is given up on: the diagram is
 * then dropped, as it would have been without a repair.
 */
export const DIAGRAM_REPAIR_TIMEOUT_MS = 15000;

async function callRepair(system: string, prompt: string, maxOutputTokens: number) {
  const result = await model.generateContent({
    // The diagram came from the model's own reply, built from an already scrubbed prompt; the
    // lighter level keeps its coordinates and decimals intact.
    scrubLevel: "contact",
    systemInstruction: system,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens },
    timeoutMs: DIAGRAM_REPAIR_TIMEOUT_MS,
  });
  const response = await result.response;
  return {
    text: response.text(),
    inputTokens: response.usageMetadata?.promptTokenCount || 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
  };
}

/**
 * One repair attempt for the first failed diagram in a reply, on Claude only; on Gemini the text
 * comes back untouched and no call is made. Never throws. The caller still runs the audit.
 *
 * `billingType` is the type the repair call is metered under. Raise passes DIAGRAM_REPAIR_TYPE so
 * reserveBudget does not count a second hint against the student's monthly allowance (only "tutor"
 * and "notebook" are counted). Without it the call keeps the caller's own type, as the Try AI page
 * does: its spend stays on the landing budget, and its visitor limits are counted per request, not
 * per model call.
 */
export async function repairReplyDiagram(
  text: string,
  options: { course?: string; billingType?: string } = {},
): Promise<RepairResult> {
  if (!isClaudeProvider())
    return { text, attempted: false, repaired: false, usage: { inputTokens: 0, outputTokens: 0 } };
  const call: RepairCall = ({ system, prompt, maxOutputTokens }) => {
    const store = billingContext.getStore();
    const run = () => callRepair(system, prompt, maxOutputTokens);
    return store && options.billingType
      ? billingContext.run({ ...store, type: options.billingType }, run)
      : run();
  };
  return repairFailedDiagram(text, call, options.course);
}
