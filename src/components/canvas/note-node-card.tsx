"use client";

import * as React from "react";
import { GripHorizontal, StickyNote } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { Button } from "@/components/ui/button";
import { MathInputField } from "@/components/math-input";
import type { NoteCanvasNode, NoteColor, NoteNodeData } from "@/lib/canvas/types";
import { cn } from "@/lib/utils";

const NOTE_TINTS: Record<NoteColor, { card: string; header: string; dot: string }> = {
  default: {
    card: "bg-card border-border/90",
    header: "bg-muted/40 border-border/70",
    dot: "bg-muted-foreground/40",
  },
  amber: {
    card: "bg-amber-50/75 dark:bg-amber-950/25 border-amber-300/70 dark:border-amber-800/60",
    header: "bg-amber-100/70 dark:bg-amber-900/30 border-amber-200/80 dark:border-amber-800/50",
    dot: "bg-amber-400",
  },
  blue: {
    card: "bg-sky-50/75 dark:bg-sky-950/25 border-sky-300/70 dark:border-sky-800/60",
    header: "bg-sky-100/70 dark:bg-sky-900/30 border-sky-200/80 dark:border-sky-800/50",
    dot: "bg-sky-400",
  },
  emerald: {
    card: "bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-300/70 dark:border-emerald-800/60",
    header:
      "bg-emerald-100/70 dark:bg-emerald-900/30 border-emerald-200/80 dark:border-emerald-800/50",
    dot: "bg-emerald-400",
  },
  rose: {
    card: "bg-rose-50/75 dark:bg-rose-950/25 border-rose-300/70 dark:border-rose-800/60",
    header: "bg-rose-100/70 dark:bg-rose-900/30 border-rose-200/80 dark:border-rose-800/50",
    dot: "bg-rose-400",
  },
};

interface NoteNodeCardProps {
  node: NoteCanvasNode;
  selected: boolean;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateData: (patch: Partial<NoteNodeData>, title?: string) => void;
  onDelete: () => void;
}

export function NoteNodeCard({
  node,
  selected,
  onSelect,
  onDragStart,
  onUpdateData,
  onDelete,
}: NoteNodeCardProps) {
  const tint = NOTE_TINTS[node.data.color] ?? NOTE_TINTS.default;

  return (
    <div
      onPointerDown={onSelect}
      className={cn(
        "flex cursor-default flex-col rounded-2xl border text-card-foreground shadow-sm transition-shadow select-none",
        tint.card,
        selected && "ring-2 ring-primary/25 shadow-md",
      )}
      style={{ width: Math.max(node.width, 320) }}
    >
      {/* Header */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect();
          onDragStart(e);
        }}
        className={cn(
          "flex cursor-grab items-center justify-between gap-2 rounded-t-2xl border-b px-3 py-2 active:cursor-grabbing",
          tint.header,
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GripHorizontal className="size-4 shrink-0 text-muted-foreground" />
          <StickyNote className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={node.title}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdateData({}, e.target.value)}
            aria-label="Note title"
            className="min-w-0 cursor-text bg-transparent text-xs font-semibold outline-none focus:underline"
          />
        </div>
        <div
          className="flex shrink-0 items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(Object.keys(NOTE_TINTS) as NoteColor[]).map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Set note color ${color}`}
              onClick={() => onUpdateData({ color })}
              className={cn(
                "size-3 cursor-pointer rounded-full transition-transform",
                NOTE_TINTS[color].dot,
                node.data.color === color && "ring-2 ring-foreground/60 ring-offset-1",
              )}
            />
          ))}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-1 size-7 cursor-pointer text-muted-foreground hover:text-destructive"
            aria-label={`Delete ${node.title}`}
            title="Delete note"
            onClick={onDelete}
          >
            <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Rich Text + Floating Math Formula Editor */}
      <div
        className="cursor-text p-2.5 select-text"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <MathInputField
          value={node.data.content}
          onChange={(next) => onUpdateData({ content: next })}
          placeholder="Write notes & formulas… (focus for math toolbar)"
          ariaLabel={node.title || "Derivation note"}
          compact
          rows={4}
        />
      </div>
    </div>
  );
}
