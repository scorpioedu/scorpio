"use client";

import * as React from "react";
import { CopyPlus, GripHorizontal, SlidersHorizontal } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { SparklesIcon as AnimatedSparkles } from "@animateicons/react/lucide/sparkles-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PHYSICS_CONSTANTS, formatCanvasNumber } from "@/lib/canvas/formulas";
import type { EvaluatedNodeResult, SliderCanvasNode, SliderNodeData } from "@/lib/canvas/types";
import { cn } from "@/lib/utils";

interface SliderNodeCardProps {
  node: SliderCanvasNode;
  evaluation: EvaluatedNodeResult | undefined;
  selected: boolean;
  screenshotMode?: boolean;
  connectingFrom: { nodeId: string; port: string } | null;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateData: (patch: Partial<SliderNodeData>, title?: string) => void;
  onDuplicate?: () => void;
  onDelete: () => void;
  onStartConnect: (port: string) => void;
  onPortPointerDown?: (
    kind: "in" | "out",
    port: string,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => void;
  registerPortRef: (kind: "in" | "out", port: string, el: HTMLButtonElement | null) => void;
}

export function SliderNodeCard({
  node,
  evaluation,
  selected,
  screenshotMode = false,
  connectingFrom,
  onSelect,
  onDragStart,
  onUpdateData,
  onDuplicate,
  onDelete,
  onStartConnect,
  onPortPointerDown,
  registerPortRef,
}: SliderNodeCardProps) {
  const sym = node.data.symbol.trim() || "x";
  const outputVal = evaluation?.outputs[sym];
  const isActiveSource = connectingFrom?.nodeId === node.id && connectingFrom?.port === sym;
  const min = Number.isFinite(node.data.min) ? node.data.min : 0;
  const max = Number.isFinite(node.data.max) && node.data.max > min ? node.data.max : min + 100;
  const step = Number.isFinite(node.data.step) && node.data.step > 0 ? node.data.step : 0.5;
  const value = Number.isFinite(node.data.value) ? node.data.value : 0;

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
          <SlidersHorizontal className="size-3.5 shrink-0 text-primary" />
          <input
            type="text"
            value={node.title}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdateData({}, e.target.value)}
            aria-label="Slider tile title"
            className="min-w-0 cursor-text bg-transparent text-xs font-semibold outline-none focus:underline"
          />
        </div>
        {!screenshotMode && (
          <div
            className="flex shrink-0 items-center gap-0.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 cursor-pointer"
                  aria-label="Load physics constant"
                  title="Load physics constant"
                >
                  <ClickIcon icon={AnimatedSparkles} className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
                {PHYSICS_CONSTANTS.slice(0, 12).map((c) => {
                  const num = Number(c.value);
                  return (
                    <DropdownMenuItem
                      key={`${c.symbol}-${c.name}`}
                      onSelect={() => {
                        if (!Number.isFinite(num)) return;
                        onUpdateData(
                          {
                            symbol: c.symbol,
                            value: num,
                            min: 0,
                            max: num > 0 ? num * 2 : 10,
                            step: num > 0 ? Number((num / 100).toPrecision(2)) : 0.1,
                            unit: c.unit ?? "",
                          },
                          c.name,
                        );
                      }}
                      className="flex cursor-pointer items-center justify-between gap-4 text-xs"
                    >
                      <span>
                        <strong className="font-mono">{c.symbol}</strong> {c.name}
                      </span>
                      <span className="font-mono text-muted-foreground">{c.displayValue}</span>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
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
              title="Delete tile"
              onClick={onDelete}
            >
              <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="space-y-2.5 p-3" onPointerDown={(e) => e.stopPropagation()}>
        <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-1.5">
          <Input
            value={node.data.symbol}
            onChange={(e) => onUpdateData({ symbol: e.target.value })}
            placeholder="Symbol"
            aria-label="Variable symbol"
            className="h-7 cursor-text px-2 font-mono text-xs"
          />
          <Input
            value={node.data.unit}
            onChange={(e) => onUpdateData({ unit: e.target.value })}
            placeholder="Unit"
            aria-label="Unit"
            className="h-7 cursor-text px-2 text-xs"
          />
          <Input
            type="number"
            value={value}
            step={step}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isFinite(next)) onUpdateData({ value: next });
            }}
            aria-label="Slider value"
            className="h-7 cursor-text px-2 text-right font-mono text-xs"
          />
        </div>

        <Slider
          value={[Math.max(min, Math.min(max, value))]}
          min={min}
          max={max}
          step={step}
          onValueChange={([v]) => onUpdateData({ value: v })}
          className="py-0.5"
        />

        <div className="grid grid-cols-3 gap-1.5 text-[10px] text-muted-foreground">
          <label className="flex items-center gap-1">
            <span>Min</span>
            <Input
              type="number"
              value={min}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next)) onUpdateData({ min: next });
              }}
              className="h-6 cursor-text px-1.5 font-mono text-[11px] text-foreground"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Max</span>
            <Input
              type="number"
              value={max}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next)) onUpdateData({ max: next });
              }}
              className="h-6 cursor-text px-1.5 font-mono text-[11px] text-foreground"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Step</span>
            <Input
              type="number"
              value={step}
              min={0.0001}
              step="any"
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next) && next > 0) onUpdateData({ step: next });
              }}
              className="h-6 cursor-text px-1.5 font-mono text-[11px] text-foreground"
            />
          </label>
        </div>

        {/* Output Port */}
        <div className="relative flex items-center justify-between rounded-xl border border-primary/25 bg-primary/5 px-3 py-1.5">
          <Badge variant="outline" className="font-mono text-[11px]">
            {sym}
          </Badge>
          <span className="font-mono text-sm font-bold tabular-nums text-primary">
            {formatCanvasNumber(value)}
            {outputVal?.unit ? ` ${outputVal.unit}` : ""}
          </span>
          <button
            ref={(el) => registerPortRef("out", sym, el)}
            type="button"
            data-port-kind="out"
            data-port-node={node.id}
            data-port-key={sym}
            aria-label={`Wire output ${sym}`}
            title={`Click or drag from ${sym} to a square input`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPortPointerDown?.("out", sym, e);
            }}
            onClick={(e) => {
              e.stopPropagation();
              onStartConnect(sym);
            }}
            className={cn(
              "absolute -right-[19px] flex size-3.5 cursor-pointer items-center justify-center rounded-full border-2 bg-background transition-transform after:absolute after:-inset-1.5 after:content-['']",
              screenshotMode && "pointer-events-none opacity-0",
              isActiveSource
                ? "scale-125 border-primary bg-primary ring-2 ring-primary/30"
                : "border-primary hover:scale-125 hover:bg-primary",
            )}
          />
        </div>
      </div>
    </div>
  );
}
