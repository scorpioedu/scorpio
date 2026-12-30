"use client";

import * as React from "react";
import { CopyPlus, GripHorizontal, Link2Off, AlertTriangle } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DIAGRAM_PRESETS,
  DIAGRAM_PRESET_MAP,
  defaultDiagramParams,
  evaluateDiagramData,
} from "@/lib/canvas/diagrams";
import { formatCanvasNumber, hasUnitMismatch } from "@/lib/canvas/formulas";
import type {
  DiagramCanvasNode,
  DiagramNodeData,
  DiagramPresetId,
  EvaluatedNodeResult,
} from "@/lib/canvas/types";
import { scopeDiagram } from "@/lib/diagram/ink";
import { isSafeSvg } from "@/lib/diagram/safe";
import { cn } from "@/lib/utils";

interface DiagramNodeCardProps {
  node: DiagramCanvasNode;
  evaluation: EvaluatedNodeResult | undefined;
  selected: boolean;
  screenshotMode?: boolean;
  connectingFrom: { nodeId: string; port: string } | null;
  canAcceptConnection?: boolean;
  snappedInputPort?: string | null;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateData: (patch: Partial<DiagramNodeData>, title?: string) => void;
  onDuplicate?: () => void;
  onDelete: () => void;
  onStartConnect: (port: string) => void;
  onCompleteConnect: (port: string) => void;
  onDisconnectInput: (port: string) => void;
  onPortPointerDown?: (
    kind: "in" | "out",
    port: string,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => void;
  registerPortRef: (kind: "in" | "out", port: string, el: HTMLButtonElement | null) => void;
}

export function DiagramNodeCard({
  node,
  evaluation,
  selected,
  screenshotMode = false,
  connectingFrom,
  canAcceptConnection = true,
  snappedInputPort = null,
  onSelect,
  onDragStart,
  onUpdateData,
  onDuplicate,
  onDelete,
  onStartConnect,
  onCompleteConnect,
  onDisconnectInput,
  onPortPointerDown,
  registerPortRef,
}: DiagramNodeCardProps) {
  const diagramId = React.useId();
  const preset = DIAGRAM_PRESET_MAP[node.data.presetId] ?? DIAGRAM_PRESETS[0];
  const resolvedParams = evaluation?.resolvedInputs ?? node.data.params;
  const wiredInputs = evaluation?.wiredInputs ?? {};

  const diagramEval = React.useMemo(
    () => evaluateDiagramData(node.data, resolvedParams),
    [node.data, resolvedParams],
  );

  const outputEntries = Object.entries(evaluation?.outputs ?? diagramEval.outputs);

  const handlePresetChange = (nextId: string) => {
    const id = nextId as DiagramPresetId;
    const nextPreset = DIAGRAM_PRESET_MAP[id];
    if (!nextPreset) return;
    const nextParams = defaultDiagramParams(id);
    onUpdateData(
      {
        presetId: id,
        mode: "params",
        params: nextParams,
        customSource: nextPreset.buildSource(nextParams),
      },
      nextPreset.name,
    );
  };

  const handleParamChange = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    onUpdateData({
      params: { ...node.data.params, [key]: value },
    });
  };

  const isTargetable = Boolean(
    connectingFrom && connectingFrom.nodeId !== node.id && canAcceptConnection,
  );

  return (
    <div
      onPointerDown={onSelect}
      className={cn(
        "flex cursor-default flex-col rounded-2xl border bg-card text-card-foreground shadow-sm transition-shadow select-none",
        selected ? "border-primary ring-2 ring-primary/20 shadow-md" : "border-border/90",
      )}
      style={{ width: node.width }}
    >
      {/* Header / Drag Handle */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect();
          onDragStart(e);
        }}
        className="flex cursor-grab items-center justify-between gap-2 rounded-t-2xl border-b border-border/70 bg-muted/40 px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GripHorizontal className="size-4 shrink-0 text-muted-foreground" />
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px] uppercase tracking-wide">
            {preset.kind}
          </Badge>
          <span className="truncate text-xs font-semibold">{node.title}</span>
        </div>
        {!screenshotMode && (
          <div
            className="flex shrink-0 items-center gap-0.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {onDuplicate && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 cursor-pointer"
                aria-label={`Duplicate ${node.title}`}
                title="Duplicate tile (⌘D)"
                onClick={onDuplicate}
              >
                <CopyPlus className="size-3.5" />
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
              aria-label={`Delete ${node.title}`}
              title="Delete node"
              onClick={onDelete}
            >
              <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="space-y-3 p-3" onPointerDown={(e) => e.stopPropagation()}>
        {/* Preset Selector */}
        <Select value={node.data.presetId} onValueChange={handlePresetChange}>
          <SelectTrigger className="h-8 cursor-pointer text-xs">
            <SelectValue placeholder="Choose diagram template" />
          </SelectTrigger>
          <SelectContent>
            {DIAGRAM_PRESETS.map((p) => (
              <SelectItem key={p.id} value={p.id} className="text-xs">
                {p.name} ({p.category})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Live Rendered SVG */}
        <div className="relative overflow-hidden rounded-xl border border-border/80 bg-background p-2 [--dg-accent:var(--primary)] [--dg-bg:var(--background)]">
          {diagramEval.renderResult.ok &&
          diagramEval.renderResult.svg &&
          isSafeSvg(diagramEval.renderResult.svg) ? (
            <div
              className="flex min-h-[140px] max-h-[240px] items-center justify-center [&>svg]:max-h-[224px] [&>svg]:w-auto [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: scopeDiagram(diagramEval.renderResult.svg, diagramId) }}
            />
          ) : (
            <div className="flex min-h-[110px] flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-destructive">
              <AlertTriangle className="size-4" />
              <span>{diagramEval.renderResult.errors[0]?.msg ?? "Invalid diagram syntax"}</span>
            </div>
          )}
        </div>
        {diagramEval.renderResult.ok && evaluation?.error && (
          <div className="rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            {evaluation.error}
          </div>
        )}

        {/* Parameters OR Raw dg Source */}
        {node.data.mode === "params" ? (
          <div className="space-y-2">
            {preset.params.map((spec) => {
              const wired = wiredInputs[spec.key];
              const current = resolvedParams[spec.key] ?? spec.defaultValue;
              const isOpenTarget = isTargetable && !wired;
              const isSnapped = isOpenTarget && snappedInputPort === spec.key;
              return (
                <div key={spec.key} className="relative flex items-center gap-2 text-xs">
                  {/* Input Port Handle */}
                  <button
                    ref={(el) => registerPortRef("in", spec.key, el)}
                    type="button"
                    data-port-kind="in"
                    data-port-node={node.id}
                    data-port-key={spec.key}
                    aria-label={
                      wired
                        ? `Input ${spec.label} wired from ${wired.fromPort}`
                        : `Connect input ${spec.label}`
                    }
                    title={
                      wired
                        ? `Wired from ${wired.fromPort} (${formatCanvasNumber(wired.value)})`
                        : isOpenTarget
                          ? `Connect to ${spec.label}`
                          : connectingFrom
                            ? `Cannot connect here (${connectingFrom.nodeId === node.id ? "same tile" : "would create a loop"})`
                            : `${spec.label} input — click a circle output first to connect`
                    }
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onPortPointerDown?.("in", spec.key, e);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCompleteConnect(spec.key);
                    }}
                    className={cn(
                      "absolute -left-[19px] flex size-3.5 cursor-pointer items-center justify-center rounded-[4px] border-2 bg-background transition-all after:absolute after:-inset-1.5 after:content-['']",
                      screenshotMode && "pointer-events-none opacity-0",
                      isSnapped
                        ? "scale-150 border-primary bg-primary ring-4 ring-primary/60 shadow-[0_0_14px_color-mix(in_oklab,var(--primary)_70%,transparent)]"
                        : isOpenTarget
                          ? "scale-135 border-primary bg-primary/25 ring-4 ring-primary/45 shadow-[0_0_10px_color-mix(in_oklab,var(--primary)_55%,transparent)]"
                          : wired
                            ? "border-primary bg-primary"
                            : connectingFrom
                              ? "border-muted-foreground/30 opacity-40"
                              : "border-muted-foreground/50 hover:border-primary",
                    )}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-muted-foreground">
                        {spec.label}
                      </span>
                      <div className="flex items-center gap-1">
                        {wired ? (
                          (() => {
                            const mismatch = hasUnitMismatch(wired.fromUnit, spec.unit);
                            return (
                              <span
                                title={
                                  mismatch
                                    ? `Unit mismatch: ${wired.fromUnit} wired into ${spec.unit}`
                                    : undefined
                                }
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium",
                                  mismatch
                                    ? "border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    : "bg-primary/10 text-primary",
                                )}
                              >
                                {mismatch && <AlertTriangle className="size-3 shrink-0" />}
                                {formatCanvasNumber(wired.value)}
                                {spec.unit ? ` ${spec.unit}` : ""}
                                <button
                                  type="button"
                                  aria-label={`Disconnect wire from ${spec.label}`}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDisconnectInput(spec.key);
                                  }}
                                  title="Unlink wire"
                                  className="cursor-pointer hover:text-destructive"
                                >
                                  <Link2Off className="size-3" />
                                </button>
                              </span>
                            );
                          })()
                        ) : (
                          <>
                            <Input
                              type="number"
                              value={Number.isFinite(current) ? current : 0}
                              step={spec.step}
                              onChange={(e) => handleParamChange(spec.key, Number(e.target.value))}
                              className="h-6 w-20 cursor-text px-1.5 text-right font-mono text-xs"
                            />
                            {spec.unit && (
                              <span className="w-7 text-[11px] text-muted-foreground">
                                {spec.unit}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                    {!wired && (
                      <Slider
                        value={[Math.max(spec.min, Math.min(spec.max, current))]}
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        onValueChange={([v]) => handleParamChange(spec.key, v)}
                        className="py-0.5"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5">
            {Object.keys(wiredInputs).length > 0 && (
              <div className="rounded-lg bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300">
                Wired inputs only apply in slider mode — switch to sliders to use connected wires.
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">
                Diagram DSL (```dg)
              </span>
              <button
                type="button"
                onClick={() => onUpdateData({ customSource: preset.buildSource(resolvedParams) })}
                className="cursor-pointer text-[11px] text-primary hover:underline"
              >
                Reset from preset
              </button>
            </div>
            <Textarea
              value={node.data.customSource}
              onChange={(e) => onUpdateData({ customSource: e.target.value })}
              rows={6}
              spellCheck={false}
              className="cursor-text font-mono text-xs leading-relaxed"
            />
          </div>
        )}

        {/* Computed Output Ports */}
        {outputEntries.length > 0 && (
          <div className="space-y-1.5 border-t border-border/70 pt-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Computed Outputs (click port to wire)
            </div>
            <div className="space-y-1">
              {outputEntries.map(([portKey, portVal]) => {
                const isActiveSource =
                  connectingFrom?.nodeId === node.id && connectingFrom?.port === portKey;
                return (
                  <div
                    key={portKey}
                    className="relative flex items-center justify-between rounded-lg bg-muted/40 px-2 py-1 text-xs"
                  >
                    <span className="truncate text-muted-foreground">
                      {portVal.label || portKey}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCanvasNumber(portVal.value)}
                      {portVal.unit ? ` ${portVal.unit}` : ""}
                    </span>
                    <button
                      ref={(el) => registerPortRef("out", portKey, el)}
                      type="button"
                      data-port-kind="out"
                      data-port-node={node.id}
                      data-port-key={portKey}
                      aria-label={`Wire output ${portVal.label || portKey}`}
                      title={`Click or drag from ${portKey} to a square input`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onPortPointerDown?.("out", portKey, e);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartConnect(portKey);
                      }}
                      className={cn(
                        "absolute -right-[19px] flex size-3.5 cursor-pointer items-center justify-center rounded-full border-2 bg-background transition-transform after:absolute after:-inset-1.5 after:content-['']",
                        screenshotMode && "pointer-events-none opacity-0",
                        isActiveSource
                          ? "scale-125 border-primary bg-primary ring-2 ring-primary/30"
                          : "border-primary/70 hover:scale-125 hover:bg-primary",
                      )}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
