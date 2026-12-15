"use client";

import * as React from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  ChevronsUpDown,
  CopyPlus,
  GripHorizontal,
  Link2Off,
  Search,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { SparklesIcon as AnimatedSparkles } from "@animateicons/react/lucide/sparkles-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Latex } from "@/components/latex";
import {
  CANVAS_FORMULAS,
  FORMULA_CATEGORIES,
  FORMULA_MAP,
  PHYSICS_CONSTANTS,
  extractExpressionVariables,
  formatCanvasNumber,
  hasUnitMismatch,
} from "@/lib/canvas/formulas";
import type { EvaluatedNodeResult, FormulaCanvasNode, FormulaNodeData } from "@/lib/canvas/types";
import { cn } from "@/lib/utils";

interface FormulaNodeCardProps {
  node: FormulaCanvasNode;
  evaluation: EvaluatedNodeResult | undefined;
  selected: boolean;
  screenshotMode?: boolean;
  connectingFrom: { nodeId: string; port: string } | null;
  canAcceptConnection?: boolean;
  snappedInputPort?: string | null;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateData: (patch: Partial<FormulaNodeData>, title?: string) => void;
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

export function FormulaNodeCard({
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
}: FormulaNodeCardProps) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [equationSearch, setEquationSearch] = React.useState("");
  const listboxId = React.useId();

  const isCustom = node.data.formulaId === "custom";
  const formula = isCustom ? null : (FORMULA_MAP[node.data.formulaId] ?? CANVAS_FORMULAS[0]);
  const resolvedInputs = evaluation?.resolvedInputs ?? node.data.inputs;
  const wiredInputs = evaluation?.wiredInputs ?? {};

  const filteredFormulas = React.useMemo(() => {
    const q = equationSearch.trim().toLowerCase();
    if (!q) return CANVAS_FORMULAS;
    return CANVAS_FORMULAS.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.latex.toLowerCase().includes(q) ||
        f.outputKey.toLowerCase().includes(q) ||
        f.inputs.some((i) => i.key.toLowerCase().includes(q) || i.label.toLowerCase().includes(q)),
    );
  }, [equationSearch]);

  const inputSpecs = React.useMemo(() => {
    if (isCustom) {
      return extractExpressionVariables(node.data.customExpression).map((key) => ({
        key,
        label: key,
        unit: "",
        defaultValue: 1,
        step: 0.5,
      }));
    }
    return formula?.inputs ?? [];
  }, [isCustom, node.data.customExpression, formula]);

  const outputKey = isCustom
    ? node.data.customOutputName.trim() || "out"
    : (formula?.outputKey ?? "out");
  const outputVal = evaluation?.outputs[outputKey];
  const isTargetable = Boolean(
    connectingFrom && connectingFrom.nodeId !== node.id && canAcceptConnection,
  );
  const isActiveSource = connectingFrom?.nodeId === node.id && connectingFrom?.port === outputKey;

  const handleFormulaChange = (nextId: string) => {
    setPickerOpen(false);
    setEquationSearch("");
    if (nextId === "custom") {
      onUpdateData({ formulaId: "custom" }, "Custom Formula");
      return;
    }
    const next = FORMULA_MAP[nextId];
    if (!next) return;
    const defaults: Record<string, number> = {};
    for (const inp of next.inputs) {
      defaults[inp.key] = node.data.inputs[inp.key] ?? inp.defaultValue;
    }
    onUpdateData({ formulaId: nextId, inputs: defaults }, next.name);
  };

  const handleInputChange = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    onUpdateData({
      inputs: { ...node.data.inputs, [key]: value },
    });
  };

  return (
    <div
      onPointerDown={onSelect}
      className={cn(
        "flex cursor-default flex-col rounded-2xl border bg-card text-card-foreground shadow-sm transition-shadow select-none",
        selected ? "border-primary ring-2 ring-primary/20 shadow-md" : "border-border/90",
      )}
      style={{ width: node.width }}
    >
      {/* Header */}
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
          <Calculator className="size-3.5 shrink-0 text-primary" />
          <span className="truncate text-xs font-semibold">{node.title}</span>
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
                  aria-label="Insert physics constant"
                  title="Insert physics constant"
                >
                  <ClickIcon icon={AnimatedSparkles} className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
                {PHYSICS_CONSTANTS.slice(0, 12).map((c) => (
                  <DropdownMenuItem
                    key={`${c.symbol}-${c.name}`}
                    onSelect={() => {
                      if (isCustom) {
                        onUpdateData({
                          customExpression: `${node.data.customExpression} * ${c.value}`.trim(),
                        });
                      } else if (inputSpecs[0]) {
                        handleInputChange(inputSpecs[0].key, Number(c.value));
                      }
                    }}
                    className="flex cursor-pointer items-center justify-between gap-4 text-xs"
                  >
                    <span>
                      <strong className="font-mono">{c.symbol}</strong> {c.name}
                    </span>
                    <span className="font-mono text-muted-foreground">{c.displayValue}</span>
                  </DropdownMenuItem>
                ))}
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
        {/* Searchable Equation Picker */}
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              role="combobox"
              aria-expanded={pickerOpen}
              aria-controls={listboxId}
              className="flex h-8 w-full cursor-pointer items-center justify-between rounded-md border border-input bg-transparent px-2.5 text-xs shadow-xs transition-colors hover:bg-accent/50"
            >
              <span className="truncate font-medium">
                {isCustom ? "Custom Expression…" : (formula?.name ?? "Select equation")}
              </span>
              <ChevronsUpDown className="ml-2 size-3.5 shrink-0 opacity-60" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-2" onWheel={(e) => e.stopPropagation()}>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={equationSearch}
                onChange={(e) => setEquationSearch(e.target.value)}
                placeholder="Search equations (e.g. Ohm, KE, Snell)…"
                className="h-8 cursor-text pl-8 text-xs"
                autoFocus
              />
            </div>
            <div
              id={listboxId}
              role="listbox"
              className="max-h-64 space-y-1 overflow-y-auto pr-0.5"
            >
              <button
                type="button"
                onClick={() => handleFormulaChange("custom")}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-medium hover:bg-accent",
                  isCustom && "bg-accent",
                )}
              >
                <span>Custom Expression…</span>
                {isCustom && <Check className="size-3.5 text-primary" />}
              </button>
              {filteredFormulas.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No matching equations found.
                </p>
              ) : (
                FORMULA_CATEGORIES.filter((c) => c.id !== "all").map((cat) => {
                  const items = filteredFormulas.filter((f) => f.category === cat.id);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.id} className="pt-1">
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {cat.name}
                      </div>
                      {items.map((f) => {
                        const active = !isCustom && node.data.formulaId === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => handleFormulaChange(f.id)}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent",
                              active && "bg-accent font-medium",
                            )}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{f.name}</div>
                              <div className="truncate text-[10px] text-muted-foreground">
                                {f.description}
                              </div>
                            </div>
                            {active && <Check className="size-3.5 shrink-0 text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Equation Preview or Custom Expression Input */}
        {isCustom ? (
          <div className="space-y-2 rounded-xl border border-border/80 bg-muted/25 p-2.5">
            <Input
              value={node.data.customExpression}
              onChange={(e) => onUpdateData({ customExpression: e.target.value })}
              placeholder="e.g. 0.5 * m * v^2"
              className="h-7 cursor-text font-mono text-xs"
            />
            <div className="flex gap-1.5">
              <Input
                value={node.data.customOutputName}
                onChange={(e) => onUpdateData({ customOutputName: e.target.value })}
                placeholder="Output name"
                className="h-7 cursor-text font-mono text-xs"
              />
              <Input
                value={node.data.customOutputUnit}
                onChange={(e) => onUpdateData({ customOutputUnit: e.target.value })}
                placeholder="Unit (J, N…)"
                className="h-7 w-24 cursor-text text-xs"
              />
            </div>
          </div>
        ) : (
          formula && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-border/70 bg-muted/25 px-3 py-2 text-center">
              <div className="text-sm">
                <Latex math={formula.latex} />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">{formula.description}</p>
            </div>
          )
        )}

        {/* Input Ports */}
        <div className="space-y-1.5">
          {inputSpecs.map((inp) => {
            const wired = wiredInputs[inp.key];
            const val = resolvedInputs[inp.key] ?? inp.defaultValue;
            const isOpenTarget = isTargetable && !wired;
            const isSnapped = isOpenTarget && snappedInputPort === inp.key;
            return (
              <div
                key={inp.key}
                className="relative flex items-center justify-between gap-2 text-xs"
              >
                <button
                  ref={(el) => registerPortRef("in", inp.key, el)}
                  type="button"
                  data-port-kind="in"
                  data-port-node={node.id}
                  data-port-key={inp.key}
                  aria-label={
                    wired
                      ? `Input ${inp.key} wired from ${wired.fromPort}`
                      : `Connect input ${inp.key}`
                  }
                  title={
                    wired
                      ? `Wired from ${wired.fromPort}`
                      : isOpenTarget
                        ? `Connect to ${inp.key}`
                        : connectingFrom
                          ? `Cannot connect here (${connectingFrom.nodeId === node.id ? "same tile" : "would create a loop"})`
                          : `${inp.key} input — click a circle output first to connect`
                  }
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPortPointerDown?.("in", inp.key, e);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCompleteConnect(inp.key);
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
                <span className="truncate text-muted-foreground">
                  <strong className="font-mono text-foreground">{inp.key}</strong>{" "}
                  {inp.label !== inp.key ? `(${inp.label})` : ""}
                </span>
                {wired ? (
                  (() => {
                    const mismatch = hasUnitMismatch(wired.fromUnit, inp.unit);
                    return (
                      <span
                        title={
                          mismatch
                            ? `Unit mismatch: ${wired.fromUnit} wired into ${inp.unit}`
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
                        {inp.unit ? ` ${inp.unit}` : ""}
                        <button
                          type="button"
                          aria-label={`Disconnect wire from ${inp.key}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDisconnectInput(inp.key);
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
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={Number.isFinite(val) ? val : 0}
                      step={inp.step ?? "any"}
                      onChange={(e) => handleInputChange(inp.key, Number(e.target.value))}
                      className="h-7 w-24 cursor-text px-2 text-right font-mono text-xs"
                    />
                    {inp.unit && (
                      <span className="w-8 text-[11px] text-muted-foreground">{inp.unit}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Error or Output Port */}
        {evaluation?.error ? (
          <div className="rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            {evaluation.error}
          </div>
        ) : (
          <div className="relative flex items-center justify-between rounded-xl border border-primary/25 bg-primary/5 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-[11px]">
                {outputKey}
              </Badge>
              <span className="text-xs text-muted-foreground">{outputVal?.label ?? "Output"}</span>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-primary">
              {outputVal ? formatCanvasNumber(outputVal.value) : "—"}
              {outputVal?.unit ? ` ${outputVal.unit}` : ""}
            </span>
            <button
              ref={(el) => registerPortRef("out", outputKey, el)}
              type="button"
              data-port-kind="out"
              data-port-node={node.id}
              data-port-key={outputKey}
              aria-label={`Wire output ${outputKey}`}
              title={`Click or drag from ${outputKey} to a square input`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPortPointerDown?.("out", outputKey, e);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onStartConnect(outputKey);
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
        )}
      </div>
    </div>
  );
}
