"use client";

import React, { forwardRef, useImperativeHandle, useState } from "react";
import { Hand } from "lucide-react";
import type { IconHandle } from "@animateicons/react";
import { cn } from "@/lib/utils";

export interface RaiseLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: number;
  className?: string;
  strokeWidth?: number;
  /** Blink when the icon itself is hovered. Set false when a parent trigger calls `startAnimation`. */
  hoverBlink?: boolean;
  /** Increment to trigger a blink externally (used by `RaiseAnimatedIcon`). */
  blinkSignal?: number;
}

// Two vertical rectangles on the palm, drawn on the Hand icon's own 24x24 grid.
const EYES = [11, 15];
const HAS_SIZE_CLASS = /(^|[\s:])(size|w|h)-/;

/** The Lucide Hand with two eyes that glance around, blink periodically, and blink on hover. */
export const RaiseLogo: React.FC<RaiseLogoProps> = ({
  size,
  className = "",
  strokeWidth = 2.25,
  hoverBlink = true,
  blinkSignal = 0,
  onMouseEnter,
  style,
  ...props
}) => {
  const [hoverTick, setHoverTick] = useState(0);
  const blinkCount = blinkSignal + hoverTick;
  const resolvedSize = size ?? (HAS_SIZE_CLASS.test(className) ? undefined : 24);
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true";

  return (
    <div
      className={cn("flex items-center justify-center text-current shrink-0", className)}
      style={
        resolvedSize !== undefined ? { width: resolvedSize, height: resolvedSize, ...style } : style
      }
      role={hidden ? undefined : "img"}
      aria-label={hidden ? undefined : "Raise"}
      onMouseEnter={(e) => {
        if (hoverBlink) setHoverTick((n) => n + 1);
        onMouseEnter?.(e);
      }}
      {...props}
    >
      <Hand className="size-full" strokeWidth={strokeWidth}>
        <g className={hoverBlink ? "raise-eyes-glance" : undefined}>
          <g className={hoverBlink ? "raise-eyes-blink" : undefined}>
            {EYES.map((x) => (
              <rect
                key={`${x}-${blinkCount}`}
                x={x}
                y={13.8}
                width={2}
                height={4.6}
                rx={1}
                fill="currentColor"
                stroke="none"
                className={blinkCount > 0 ? "raise-eye-hover" : undefined}
              />
            ))}
          </g>
        </g>
      </Hand>
    </div>
  );
};

/**
 * RaiseLogo with the same handle as the `@animateicons` icons (see `ClickIcon`, `useIconHover`),
 * blinking the eyes whenever the parent control triggers `startAnimation()`.
 */
export const RaiseAnimatedIcon = forwardRef<
  IconHandle,
  { size?: number; className?: string; strokeWidth?: number }
>(({ strokeWidth = 2, ...props }, ref) => {
  const [blinkTick, setBlinkTick] = useState(0);

  useImperativeHandle(ref, () => ({
    startAnimation: () => setBlinkTick((n) => n + 1),
    stopAnimation: () => {},
  }));

  return (
    <RaiseLogo strokeWidth={strokeWidth} hoverBlink={false} blinkSignal={blinkTick} {...props} />
  );
});
RaiseAnimatedIcon.displayName = "RaiseAnimatedIcon";

export default RaiseLogo;
