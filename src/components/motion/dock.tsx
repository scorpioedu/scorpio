"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface DockContextValue {
  size: number;
  layoutId: string;
  reducedMotion: boolean;
}

const DockContext = React.createContext<DockContextValue>({
  size: 42,
  layoutId: "dock-active-pill",
  reducedMotion: false,
});

export interface DockProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Size of each item in px. Defaults to 42. */
  size?: number;
}

export function Dock({ className, size = 42, children, ...props }: DockProps) {
  const layoutId = React.useId();
  const reducedMotion = useReducedMotion() ?? false;

  return (
    <TooltipProvider delayDuration={100}>
      <DockContext.Provider value={{ size, layoutId: `dock-pill-${layoutId}`, reducedMotion }}>
        <div
          role="toolbar"
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/90 p-1.5 shadow-lg backdrop-blur-xl",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </DockContext.Provider>
    </TooltipProvider>
  );
}

export interface DockItemProps {
  className?: string;
  onClick?: () => void;
  active?: boolean;
  /** Visible popup tooltip label shown above the dock item on hover/focus. */
  label?: string;
  "aria-label"?: string;
  disabled?: boolean;
  children: React.ReactNode;
}

export function DockItem({
  className,
  onClick,
  active = false,
  label,
  "aria-label": ariaLabel,
  disabled = false,
  children,
}: DockItemProps) {
  const { size, layoutId, reducedMotion } = React.useContext(DockContext);
  const popupLabel = label ?? ariaLabel;

  const content = (
    <>
      {active && (
        <motion.span
          layoutId={layoutId}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 420, damping: 32, mass: 0.7 }
          }
          className="pointer-events-none absolute inset-0 rounded-full bg-primary shadow-xs"
        />
      )}
      <span
        className={cn(
          "relative z-10 flex items-center justify-center transition-colors",
          active ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground",
        )}
      >
        {children}
      </span>
    </>
  );

  const sharedClass = cn(
    "group relative flex shrink-0 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
    !active && "hover:bg-accent/70",
    className,
  );

  const element = onClick ? (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
      aria-pressed={active}
      style={{ width: size, height: size }}
      className={cn(sharedClass, "cursor-pointer disabled:pointer-events-none disabled:opacity-40")}
    >
      {content}
    </button>
  ) : (
    <div style={{ width: size, height: size }} className={sharedClass}>
      {content}
    </div>
  );

  if (!popupLabel) return element;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{element}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={10} className="font-medium">
        {popupLabel}
      </TooltipContent>
    </Tooltip>
  );
}

export function DockSeparator({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("mx-1 h-5 w-px shrink-0 rounded-full bg-border/80", className)}
    />
  );
}
