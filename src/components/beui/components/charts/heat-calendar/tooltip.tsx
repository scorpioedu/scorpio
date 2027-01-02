"use client";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { NumberTicker } from "@/components/beui/components/motion/number-ticker";
import { TooltipSurface } from "@/components/beui/components/motion/tooltip-surface";
import { autoUpdate, computePosition, flip, shift, offset } from "@floating-ui/dom";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { useHeatCalendar } from "./context";

export function HeatCalendarTooltip({
  children,
  className,
}: {
  children?:
    ReactNode | ((data: NonNullable<ReturnType<typeof useHeatCalendar>["tooltip"]>) => ReactNode);
  className?: string;
}) {
  const { gridRef, tooltipId, tip, tooltip, unit, t, formats } = useHeatCalendar();
  const panel = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const anchor =
      tip && gridRef.current?.querySelector<HTMLElement>(`[data-heat-cell="${tip.w}-${tip.d}"]`);
    const node = panel.current;
    if (!anchor || !node) return;
    let active = true;
    const stop = autoUpdate(anchor, node, () => {
      void computePosition(anchor, node, {
        strategy: "fixed",
        placement: "top",
        middleware: [offset(9), flip(), shift({ padding: 8 })],
      }).then(({ x, y }) => {
        if (active)
          Object.assign(node.style, { left: x + "px", top: y + "px", visibility: "visible" });
      });
    });
    return () => {
      active = false;
      stop();
    };
  }, [gridRef, tip, tooltip?.days]);
  if (!tooltip) return null;
  return createPortal(
    <span ref={panel} className="fixed invisible pointer-events-none z-[100]">
      <TooltipSurface
        id={tooltipId}
        className={cn(
          "flex flex-wrap items-center gap-1.5 bg-popover text-popover-foreground",
          className,
        )}
      >
        {typeof children === "function"
          ? children(tooltip)
          : (children ?? (
              <>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <NumberTicker
                    value={tooltip.days > 1 ? tooltip.total : tooltip.count}
                    duration={0.35}
                    startOnView={false}
                  />{" "}
                  {unit}
                </span>
                <span className="text-muted-foreground">
                  {tooltip.days > 1 && tooltip.startDate && tooltip.endDate
                    ? t("range", {
                        start: formats.range.format(tooltip.startDate),
                        end: formats.range.format(tooltip.endDate),
                      })
                    : formats.day.format(tooltip.date)}
                </span>
                {tooltip.days > 1 ? (
                  <span className="text-muted-foreground">{t("days", { days: tooltip.days })}</span>
                ) : null}
              </>
            ))}
      </TooltipSurface>
    </span>,
    document.body,
  );
}
