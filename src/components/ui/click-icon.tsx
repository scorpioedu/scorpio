"use client";

import {
  useEffect,
  useId,
  useRef,
  type AriaAttributes,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from "react";
import type { IconHandle } from "@animateicons/react";
import { ICON_HOVER_DELAY_MS } from "@/hooks/use-delayed-icon-hover";
import { cn } from "@/lib/utils";

type AnimatedIconProps = AriaAttributes & {
  size?: number;
  className?: string;
  style?: CSSProperties;
  role?: string;
};

export interface ClickIconProps extends AnimatedIconProps {
  /** An icon from `@animateicons/react/lucide/<name>-icon`. */
  icon: ForwardRefExoticComponent<AnimatedIconProps & RefAttributes<IconHandle>>;
  strokeWidth?: number | string;
  /** Hover delay in milliseconds before starting the animation. */
  delay?: number;
}

// What counts as "the control this icon sits in". A click anywhere on it plays the icon.
const TRIGGERS = 'button, a, summary, [role="button"], [role="tab"], [role="switch"]';
const SIZED = /(^|[\s:])(size|w|h)-/;
const COLORED = /(^|[\s:])text-/;

/**
 * An animated icon that plays after hovering the button or link around it for a short delay, and
 * lets any started animation finish if the pointer leaves. Takes the same `className` a Lucide
 * icon would: sizes like `size-4` apply to the icon, and inside a `Button` it defaults to the
 * button's icon size.
 *
 * Use it only inside an interactive control; anywhere else a plain Lucide icon is lighter and
 * looks the same. It renders a `div`, so it cannot go inside a `<p>`.
 *
 * The wrapper is `inline-flex`, and that beats a plain `hidden` or `block` in `className`. To hide
 * it, mark the display classes important (`hidden! dark:block!`); variants alone (`md:hidden`) win
 * without help.
 */
export function ClickIcon({
  icon: Icon,
  className,
  style,
  strokeWidth,
  delay = ICON_HOVER_DELAY_MS,
  ...props
}: ClickIconProps) {
  const id = useId();
  const handle = useRef<IconHandle>(null);

  useEffect(() => {
    const trigger = document
      .querySelector(`[data-click-icon="${id}"]`)
      ?.closest<HTMLElement>(TRIGGERS);
    if (!trigger) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame: number | undefined;
    const onEnter = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        // Reset to "normal" first so Framer Motion replays on subsequent hovers.
        handle.current?.stopAnimation();
        frame = requestAnimationFrame(() => {
          frame = undefined;
          handle.current?.startAnimation();
        });
      }, delay);
    };
    const onLeave = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    trigger.addEventListener("mouseenter", onEnter);
    trigger.addEventListener("mouseleave", onLeave);
    return () => {
      clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
      trigger.removeEventListener("mouseenter", onEnter);
      trigger.removeEventListener("mouseleave", onLeave);
    };
  }, [id, delay]);

  const iconProps = {
    "aria-hidden": props["aria-label"] ? undefined : true,
    ...props,
    "data-click-icon": id,
  };

  return (
    <Icon
      {...iconProps}
      ref={handle}
      className={cn(
        "shrink-0",
        // The class sizes the wrapper; the drawing fills it (and outranks Button's default size).
        className && SIZED.test(className) && "[&>svg]:size-full!",
        // Same for colour: some parents (select and menu triggers) mute any svg without its own.
        className && COLORED.test(className) && "[&>svg]:text-inherit!",
        strokeWidth != null && "[&>svg]:[stroke-width:var(--click-icon-stroke)]",
        className,
      )}
      style={
        strokeWidth != null
          ? ({ ...style, "--click-icon-stroke": String(strokeWidth) } as CSSProperties)
          : style
      }
    />
  );
}
