"use client";

import { useEffect, useMemo, useRef } from "react";
import type { IconHandle } from "@animateicons/react";

/** Default hover delay before an icon animation starts, avoiding accidental triggers on cursor sweep. */
export const ICON_HOVER_DELAY_MS = 120;

/**
 * Drop-in replacement for `@animateicons/react`'s `useIconHover` that starts the icon animation
 * after a short hover delay. Leaving cancels a pending delay without interrupting an in-flight
 * animation.
 */
export function useDelayedIconHover(delayMs = ICON_HOVER_DELAY_MS) {
  const ref = useRef<IconHandle | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      if (frame.current !== null) {
        cancelAnimationFrame(frame.current);
      }
    };
  }, []);

  const triggerProps = useMemo(
    () => ({
      onMouseEnter: () => {
        if (timer.current !== null) {
          clearTimeout(timer.current);
        }
        timer.current = setTimeout(() => {
          timer.current = null;
          // Reset to "normal" first so Framer Motion replays on subsequent hovers.
          ref.current?.stopAnimation();
          frame.current = requestAnimationFrame(() => {
            frame.current = null;
            ref.current?.startAnimation();
          });
        }, delayMs);
      },
      onMouseLeave: () => {
        if (timer.current !== null) {
          clearTimeout(timer.current);
          timer.current = null;
        }
      },
    }),
    [delayMs],
  );

  return { ref, triggerProps };
}
