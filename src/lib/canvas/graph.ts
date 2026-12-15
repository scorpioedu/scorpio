// Topological evaluation engine for Student Canvas nodes & wired edges.
// Propagates computed outputs from source nodes (Diagram or Formula) into target node inputs.

import { evaluateDiagramData } from "./diagrams";
import { evaluateExpression, extractExpressionVariables, FORMULA_MAP } from "./formulas";
import type { CanvasEdge, CanvasNode, EvaluatedNodeResult } from "./types";

export function evaluateCanvasGraph(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): Record<string, EvaluatedNodeResult> {
  const nodeMap = new Map<string, CanvasNode>(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, CanvasEdge[]>();
  const incoming = new Map<string, CanvasEdge[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  }

  for (const e of edges) {
    if (!nodeMap.has(e.fromNodeId) || !nodeMap.has(e.toNodeId)) continue;
    if (e.fromNodeId === e.toNodeId) continue;
    outgoing.get(e.fromNodeId)!.push(e);
    incoming.get(e.toNodeId)!.push(e);
    inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) ?? 0) + 1);
  }

  // Kahn's topological sort (cycles are broken gracefully by appending remaining nodes)
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const order: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const e of outgoing.get(cur) ?? []) {
      const nextDeg = (inDegree.get(e.toNodeId) ?? 1) - 1;
      inDegree.set(e.toNodeId, nextDeg);
      if (nextDeg === 0) queue.push(e.toNodeId);
    }
  }
  for (const n of nodes) {
    if (!order.includes(n.id)) order.push(n.id);
  }

  // Any node still with inDegree > 0 after Kahn's sort is in or downstream of a cycle.
  const cycleNodes = new Set<string>();
  for (const [id, deg] of inDegree.entries()) {
    if (deg > 0) cycleNodes.add(id);
  }

  const results: Record<string, EvaluatedNodeResult> = {};

  for (const nodeId of order) {
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    const wiredInputs: EvaluatedNodeResult["wiredInputs"] = {};
    for (const e of incoming.get(nodeId) ?? []) {
      const srcEval = results[e.fromNodeId];
      const portVal = srcEval?.outputs[e.fromPort];
      if (portVal && Number.isFinite(portVal.value)) {
        wiredInputs[e.toPort] = {
          fromNodeId: e.fromNodeId,
          fromPort: e.fromPort,
          value: portVal.value,
          fromUnit: portVal.unit,
        };
      }
    }

    if (node.type === "diagram") {
      const resolvedInputs: Record<string, number> = { ...node.data.params };
      for (const [port, wired] of Object.entries(wiredInputs)) {
        resolvedInputs[port] = wired.value;
      }
      const diagramEval = evaluateDiagramData(node.data, resolvedInputs);
      const cycleError = cycleNodes.has(nodeId)
        ? "Circular connection detected — remove a looping wire so values can flow"
        : undefined;
      results[nodeId] = {
        resolvedInputs,
        wiredInputs,
        outputs: diagramEval.outputs,
        diagramSource: diagramEval.source,
        error: diagramEval.renderResult.ok
          ? cycleError
          : (diagramEval.renderResult.errors[0]?.msg ?? "Diagram error"),
      };
    } else if (node.type === "formula") {
      if (node.data.formulaId === "custom") {
        const varNames = extractExpressionVariables(node.data.customExpression);
        const resolvedInputs: Record<string, number> = {};
        for (const v of varNames) {
          resolvedInputs[v] = wiredInputs[v]?.value ?? node.data.inputs[v] ?? 1;
        }
        const evaluated = evaluateExpression(node.data.customExpression, resolvedInputs);
        const outKey = node.data.customOutputName.trim() || "out";
        const cycleError = cycleNodes.has(nodeId)
          ? "Circular connection detected — remove a looping wire so values can flow"
          : undefined;
        results[nodeId] = {
          resolvedInputs,
          wiredInputs,
          outputs:
            evaluated.value !== undefined
              ? {
                  [outKey]: {
                    value: evaluated.value,
                    unit: node.data.customOutputUnit.trim(),
                    label: outKey,
                  },
                }
              : {},
          error: evaluated.error ?? cycleError,
        };
      } else {
        const formula = FORMULA_MAP[node.data.formulaId];
        if (!formula) {
          results[nodeId] = {
            resolvedInputs: {},
            wiredInputs,
            outputs: {},
            error: "Unknown formula",
          };
          continue;
        }
        const resolvedInputs: Record<string, number> = {};
        for (const inp of formula.inputs) {
          resolvedInputs[inp.key] =
            wiredInputs[inp.key]?.value ?? node.data.inputs[inp.key] ?? inp.defaultValue;
        }
        const value = formula.compute(resolvedInputs);
        const cycleError = cycleNodes.has(nodeId)
          ? "Circular connection detected — remove a looping wire so values can flow"
          : undefined;
        results[nodeId] = {
          resolvedInputs,
          wiredInputs,
          outputs: Number.isFinite(value)
            ? {
                [formula.outputKey]: {
                  value,
                  unit: formula.outputUnit,
                  label: formula.outputLabel,
                },
              }
            : {},
          error: Number.isFinite(value) ? cycleError : "Undefined result (check domain / division)",
        };
      }
    } else if (node.type === "slider") {
      const sym = node.data.symbol.trim() || "x";
      const val = Number.isFinite(node.data.value) ? node.data.value : 0;
      results[nodeId] = {
        resolvedInputs: {},
        wiredInputs,
        outputs: {
          [sym]: {
            value: val,
            unit: node.data.unit.trim() || undefined,
            label: node.title || sym,
          },
        },
      };
    } else {
      results[nodeId] = {
        resolvedInputs: {},
        wiredInputs,
        outputs: {},
      };
    }
  }

  return results;
}
