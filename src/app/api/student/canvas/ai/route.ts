import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { errorResponse } from "@/lib/api-errors";
import { parseJsonBody } from "@/lib/api-schema";
import { adminDb } from "@/lib/firebase-admin";
import { checkBudget, recordUsage } from "@/lib/usage-limit";
import { studentAiAllowed, studentAiOffResponse } from "@/lib/student-ai-server";
import { model } from "@/lib/ai/config";
import { scrubPII } from "@/lib/ai/utils";
import { render } from "@/lib/diagram";
import { diagramReference } from "@/lib/diagram/prompt";
import { DIAGRAM_PRESET_MAP, DIAGRAM_PRESETS, defaultDiagramParams } from "@/lib/canvas/diagrams";
import { CANVAS_FORMULAS, FORMULA_MAP } from "@/lib/canvas/formulas";
import type { CanvasEdge, CanvasNode, DiagramPresetId } from "@/lib/canvas/types";

const canvasAiBody = z.object({
  studentId: z.string().min(1).max(256),
  mode: z.enum(["problem-to-canvas", "check-canvas"]),
  prompt: z.string().max(4000).optional(),
  canvasSummary: z.string().max(12000).optional(),
});

function extractJsonBlock(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return JSON.parse(candidate.slice(start, end + 1));
}

function sanitizeAiCanvas(raw: unknown): {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  summary: string;
} {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];
  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : "Created a starting node layout for your problem.";

  const stamp = Date.now().toString(36);
  const idMap = new Map<string, string>();
  const nodes: CanvasNode[] = [];

  rawNodes.slice(0, 8).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === "string" ? rec.id : `n${idx + 1}`;
    const id = `ai_${stamp}_${idx}`;
    idMap.set(rawId, id);

    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 60 + col * 420;
    const y = 70 + row * 340;
    const title =
      typeof rec.title === "string" && rec.title.trim()
        ? rec.title.trim().slice(0, 80)
        : `Node ${idx + 1}`;

    if (rec.type === "diagram") {
      const presetId: DiagramPresetId =
        typeof rec.presetId === "string" && rec.presetId in DIAGRAM_PRESET_MAP
          ? (rec.presetId as DiagramPresetId)
          : "fbd-incline";
      const defaults = defaultDiagramParams(presetId);
      const mergedParams: Record<string, number> = { ...defaults };
      if (rec.params && typeof rec.params === "object") {
        for (const [k, v] of Object.entries(rec.params as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            mergedParams[k] = v;
          }
        }
      }

      let mode: "params" | "source" = "params";
      let customSource = "";
      if (typeof rec.dgSource === "string" && rec.dgSource.trim()) {
        const checked = render(rec.dgSource.trim());
        if (checked.ok && checked.svg) {
          mode = "source";
          customSource = rec.dgSource.trim();
        }
      }

      nodes.push({
        id,
        type: "diagram",
        title,
        x,
        y,
        width: 370,
        data: { presetId, mode, params: mergedParams, customSource },
      });
    } else if (rec.type === "formula") {
      const formulaId =
        typeof rec.formulaId === "string" && rec.formulaId in FORMULA_MAP
          ? rec.formulaId
          : "custom";
      const inputs: Record<string, number> = {};
      if (rec.inputs && typeof rec.inputs === "object") {
        for (const [k, v] of Object.entries(rec.inputs as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            inputs[k] = v;
          }
        }
      }
      if (formulaId !== "custom") {
        for (const spec of FORMULA_MAP[formulaId].inputs) {
          if (!(spec.key in inputs)) inputs[spec.key] = spec.defaultValue;
        }
      }
      nodes.push({
        id,
        type: "formula",
        title,
        x,
        y,
        width: 310,
        data: {
          formulaId,
          inputs,
          customExpression:
            typeof rec.customExpression === "string" && rec.customExpression.trim()
              ? rec.customExpression.trim()
              : "m * a",
          customOutputName:
            typeof rec.customOutputName === "string" && rec.customOutputName.trim()
              ? rec.customOutputName.trim().slice(0, 16)
              : "out",
          customOutputUnit:
            typeof rec.customOutputUnit === "string"
              ? rec.customOutputUnit.trim().slice(0, 16)
              : "",
        },
      });
    } else if (rec.type === "note") {
      const content =
        typeof rec.content === "string" && rec.content.trim()
          ? rec.content.trim().slice(0, 2000)
          : "Write your derivation steps here.";
      nodes.push({
        id,
        type: "note",
        title,
        x,
        y,
        width: 310,
        data: { color: "blue", content },
      });
    }
  });

  const edges: CanvasEdge[] = [];
  rawEdges.slice(0, 12).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const fromNodeId = typeof rec.fromNodeId === "string" ? idMap.get(rec.fromNodeId) : undefined;
    const toNodeId = typeof rec.toNodeId === "string" ? idMap.get(rec.toNodeId) : undefined;
    const fromPort = typeof rec.fromPort === "string" ? rec.fromPort.trim() : "";
    const toPort = typeof rec.toPort === "string" ? rec.toPort.trim() : "";
    if (!fromNodeId || !toNodeId || fromNodeId === toNodeId || !fromPort || !toPort) return;
    edges.push({
      id: `ai_edge_${stamp}_${idx}`,
      fromNodeId,
      fromPort,
      toNodeId,
      toPort,
    });
  });

  return { nodes, edges, summary };
}

async function handlePost(req: NextRequest, { requestId }: AuthorizedContext) {
  if (!adminDb) {
    return NextResponse.json({ error: "Database not initialized" }, { status: 500 });
  }

  try {
    const parsed = await parseJsonBody(req, canvasAiBody, {
      message: "Missing or invalid canvas AI parameters",
    });
    if (!parsed.ok) return parsed.response;

    const { studentId, mode, prompt = "", canvasSummary = "" } = parsed.data;

    const studentDoc = await adminDb.collection("users").doc(studentId).get();
    if (!studentDoc.exists) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }
    const studentData = studentDoc.data();

    // Enforce class Raise policy on the server
    if (!(await studentAiAllowed(studentData))) {
      return studentAiOffResponse();
    }

    let organizationId = studentData?.organizationId as string | undefined;
    if (!organizationId && studentData?.teacherId) {
      const teacherDoc = await adminDb.collection("users").doc(studentData.teacherId).get();
      organizationId = teacherDoc.data()?.organizationId as string | undefined;
    }
    if (!organizationId) {
      return NextResponse.json(
        { error: "You must be enrolled in an active Scorpio Network to use Raise in Canvas." },
        { status: 403 },
      );
    }

    const budgetCheck = await checkBudget(organizationId, "notebook", studentId);
    if (!budgetCheck.allowed) {
      return NextResponse.json({ error: budgetCheck.error }, { status: 403 });
    }

    const piiNames = [studentData?.displayName || ""];
    const cleanPrompt = scrubPII(prompt, piiNames);
    const cleanCanvas = scrubPII(canvasSummary, piiNames);

    if (mode === "problem-to-canvas") {
      if (!cleanPrompt.trim()) {
        return NextResponse.json({ error: "Enter a physics problem first." }, { status: 400 });
      }
      const presetList = DIAGRAM_PRESETS.map(
        (p) => `- ${p.id} (params: ${p.params.map((x) => x.key).join(", ")})`,
      ).join("\n");
      const formulaList = CANVAS_FORMULAS.map(
        (f) =>
          `- ${f.id}: ${f.name} (${f.outputKey} from ${f.inputs.map((x) => x.key).join(", ")})`,
      ).join("\n");

      const instruction = `You are Raise, a physics study coach helping a student set up a visual node canvas for a word problem.
Return ONLY valid JSON (no prose outside JSON) with this exact shape:
{
  "summary": "1-2 sentence explanation of the setup without giving away the final numerical answer",
  "nodes": [
    { "id": "n1", "type": "diagram", "title": "...", "presetId": "<presetId>", "params": { ... }, "dgSource": "optional custom dg block if no preset fits" },
    { "id": "n2", "type": "formula", "title": "...", "formulaId": "<formulaId or custom>", "inputs": { ... }, "customExpression": "...", "customOutputName": "...", "customOutputUnit": "..." },
    { "id": "n3", "type": "note", "title": "Plan & Givens", "content": "Markdown + KaTeX ($...$) listing givens and the next step for the student" }
  ],
  "edges": [
    { "fromNodeId": "n1", "fromPort": "...", "toNodeId": "n2", "toPort": "..." }
  ]
}

Available diagram presets (prefer these with numeric params when they fit):
${presetList}

Available formula IDs:
${formulaList}

Diagram language reference (only if using dgSource):
${diagramReference()}

Rules:
- Include 2 to 4 helpful nodes (usually 1 diagram, 1-2 formula nodes, and 1 note node).
- Wire edges ONLY when output port names match real outputs (for fbd-incline: F_g, F_N, f_k, F_net, a; for circuit-series-parallel: R_eq, I_total, V_term, P_total; for ray-lens: d_i, h_i, M; for ray-refract: theta_2, theta_c; for pv-cycle: W_net; for rigid-rod: tau_net, F_net_y; for levels-atom: dE, lambda_nm, f_Hz; for plot-kinematics: v_f, dx; for formula nodes: the formula's outputKey).
- Coach the student: set up the model cleanly so they can explore and verify.`;

      const result = await model.generateContent({
        scrubLevel: "full",
        systemInstruction: instruction,
        contents: [{ role: "user", parts: [{ text: `Word problem:\n${cleanPrompt}` }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1400,
          responseMimeType: "application/json",
        },
      });
      const response = await result.response;
      const rawText = response.text();

      if (response.usageMetadata) {
        await recordUsage(
          organizationId,
          "notebook",
          response.usageMetadata.promptTokenCount || 0,
          response.usageMetadata.candidatesTokenCount || 0,
          studentId,
        );
      }

      const parsedJson = extractJsonBlock(rawText);
      const sanitized = sanitizeAiCanvas(parsedJson);
      return NextResponse.json(sanitized);
    }

    // mode === "check-canvas"
    const checkInstruction = `You are Raise, a concise Socratic physics coach reviewing a student's interactive physics canvas.
Look at their nodes (diagrams, formulas, parameters, wired connections, and notes).
Give brief, encouraging feedback in Markdown + KaTeX ($...$):
1. Note what is set up well.
2. Flag any physical or unit/sign/wiring mismatch you spot (if any).
3. Suggest ONE concrete next step or question to move forward.
Keep it under 150 words.`;

    const userMsg = [
      `Current canvas state:\n${cleanCanvas || "(empty canvas)"}`,
      cleanPrompt.trim() ? `\nStudent question:\n${cleanPrompt.trim()}` : "",
    ].join("\n");

    const result = await model.generateContent({
      scrubLevel: "full",
      systemInstruction: checkInstruction,
      contents: [{ role: "user", parts: [{ text: userMsg }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 600,
      },
    });
    const response = await result.response;
    const feedback = response.text();

    if (response.usageMetadata) {
      await recordUsage(
        organizationId,
        "notebook",
        response.usageMetadata.promptTokenCount || 0,
        response.usageMetadata.candidatesTokenCount || 0,
        studentId,
      );
    }

    return NextResponse.json({ feedback });
  } catch (error: unknown) {
    return errorResponse(error, "student-canvas-ai", requestId);
  }
}

export const POST = withAuthorizedRequest(handlePost, {
  identityField: "studentId",
  teacher: false,
  feature: "notebook",
  rateLimit: "notebook",
});
