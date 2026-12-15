"use client";

import * as React from "react";
import { Code2, GripHorizontal, Link2Off, AlertTriangle } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { BookOpenIcon as AnimatedBookOpen } from "@animateicons/react/lucide/book-open-icon";
import { CopyIcon as AnimatedCopy } from "@animateicons/react/lucide/copy-icon";
import { DownloadIcon as AnimatedDownload } from "@animateicons/react/lucide/download-icon";
import { SlidersHorizontalIcon as AnimatedSlidersHorizontal } from "@animateicons/react/lucide/sliders-horizontal-icon";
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
import { formatCanvasNumber } from "@/lib/canvas/formulas";
import type {
  DiagramCanvasNode,
  DiagramNodeData,
  DiagramPresetId,
  EvaluatedNodeResult,
} from "@/lib/canvas/types";
import { exportFilename, exportSvg, LIGHT_THEME } from "@/lib/diagram/export";
import { isSafeSvg } from "@/lib/diagram/safe";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";

interface DiagramNodeCardProps {
  node: DiagramCanvasNode;
  evaluation: EvaluatedNodeResult | undefined;
  selected: boolean;
  connectingFrom: { nodeId: string; port: string } | null;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateData: (patch: Partial<DiagramNodeData>, title?: string) => void;
  onDelete: () => void;
  onStartConnect: (port: string) => void;
  onCompleteConnect: (port: string) => void;
  onDisconnectInput: (port: string) => void;
  onSendToNotebook: (heading: string, dgSource: string) => void;
  registerPortRef: (kind: "in" | "out", port: string, el: HTMLButtonElement | null) => void;
}

export function DiagramNodeCard({
  node,
  evaluation,
  selected,
  connectingFrom,
  onSelect,
  onDragStart,
  onUpdateData,
  onDelete,
  onStartConnect,
  onCompleteConnect,
  onDisconnectInput,
  onSendToNotebook,
  registerPortRef,
}: DiagramNodeCardProps) {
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

  const handleToggleMode = () => {
    if (node.data.mode === "params") {
      onUpdateData({
        mode: "source",
        customSource: node.data.customSource.trim() || diagramEval.source,
      });
    } else {
      onUpdateData({ mode: "params" });
    }
  };

  const handleCopyDg = async () => {
    try {
      await navigator.clipboard.writeText(`\`\`\`dg\n${diagramEval.source}\n\`\`\``);
      toast.success("Copied ```dg block");
    } catch {
      toast.error("Could not copy diagram source");
    }
  };

  const handleDownloadSvg = () => {
    if (!diagramEval.renderResult.ok || !diagramEval.renderResult.svg) return;
    const exported = exportSvg(diagramEval.renderResult.svg, LIGHT_THEME);
    if (!exported) return;
    const blob = new Blob([exported.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename(node.title || preset.name, "svg");
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isTargetable = Boolean(connectingFrom && connectingFrom.nodeId !== node.id);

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
        <div
          className="flex shrink-0 items-center gap-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label={
              node.data.mode === "params"
                ? "Edit raw diagram source"
                : "Switch to parameter sliders"
            }
            title={node.data.mode === "params" ? "Edit raw dg source" : "Switch to sliders"}
            onClick={handleToggleMode}
          >
            {node.data.mode === "params" ? (
              <Code2 className="size-3.5" />
            ) : (
              <ClickIcon icon={AnimatedSlidersHorizontal} className="size-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label="Copy diagram source block"
            title="Copy ```dg block"
            onClick={() => void handleCopyDg()}
          >
            <ClickIcon icon={AnimatedCopy} className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label="Download diagram as SVG"
            title="Download SVG"
            onClick={handleDownloadSvg}
          >
            <ClickIcon icon={AnimatedDownload} className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label="Send diagram to Notebook"
            title="Send ```dg block to Notebook"
            onClick={() => onSendToNotebook(node.title, diagramEval.source)}
          >
            <ClickIcon icon={AnimatedBookOpen} className="size-3.5" />
          </Button>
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
              dangerouslySetInnerHTML={{ __html: diagramEval.renderResult.svg }}
            />
          ) : (
            <div className="flex min-h-[110px] flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-destructive">
              <AlertTriangle className="size-4" />
              <span>{diagramEval.renderResult.errors[0]?.msg ?? "Invalid diagram syntax"}</span>
            </div>
          )}
        </div>

        {/* Parameters OR Raw dg Source */}
        {node.data.mode === "params" ? (
          <div className="space-y-2">
            {preset.params.map((spec) => {
              const wired = wiredInputs[spec.key];
              const current = resolvedParams[spec.key] ?? spec.defaultValue;
              return (
                <div key={spec.key} className="relative flex items-center gap-2 text-xs">
                  {/* Input Port Handle */}
                  <button
                    ref={(el) => registerPortRef("in", spec.key, el)}
                    type="button"
                    aria-label={
                      wired
                        ? `Input ${spec.label} wired from ${wired.fromPort}`
                        : `Connect input ${spec.label}`
                    }
                    title={
                      wired
                        ? `Wired from ${wired.fromPort} (${formatCanvasNumber(wired.value)})`
                        : `Connect input: ${spec.label}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isTargetable) onCompleteConnect(spec.key);
                    }}
                    className={cn(
                      "absolute -left-[19px] flex size-3.5 cursor-pointer items-center justify-center rounded-[4px] border-2 bg-background transition-transform",
                      wired
                        ? "border-primary bg-primary"
                        : isTargetable
                          ? "scale-125 border-primary ring-2 ring-primary/30"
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
                          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary">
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
                      aria-label={`Wire output ${portVal.label || portKey}`}
                      title={`Wire output ${portKey}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartConnect(portKey);
                      }}
                      className={cn(
                        "absolute -right-[19px] flex size-3.5 cursor-pointer items-center justify-center rounded-full border-2 bg-background transition-transform",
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
