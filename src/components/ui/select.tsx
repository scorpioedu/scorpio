"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { cn } from "@/lib/utils";

function Select({ ...props }: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup({ ...props }: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue({ ...props }: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

// How the open list was asked for. A list opened with a key skips the stagger of its options.
let openedBy: "pointer" | "key" = "pointer";

function SelectTrigger({
  className,
  size = "default",
  children,
  onPointerDownCapture,
  onKeyDownCapture,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default";
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      onPointerDownCapture={(event) => {
        openedBy = "pointer";
        onPointerDownCapture?.(event);
      }}
      onKeyDownCapture={(event) => {
        openedBy = "key";
        onKeyDownCapture?.(event);
      }}
      className={cn(
        "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 dark:hover:bg-input/50 flex w-fit items-center justify-between gap-2 rounded-xl border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon className="size-4 opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

/**
 * One highlight for the whole list, behind the options (beui.dev/components/motion/select): it
 * glides after the pointer and jumps after a key. It follows Radix's focus, which is the option
 * that is highlighted.
 */
function SelectHighlight() {
  const self = React.useRef<HTMLDivElement>(null);
  const [box, setBox] = React.useState<{ top: number; height: number; glide: boolean } | null>(
    null,
  );

  // Before paint, so the options' stagger never starts for a list opened with a key.
  React.useLayoutEffect(() => {
    self.current?.parentElement?.setAttribute("data-opened-by", openedBy);
  }, []);

  React.useEffect(() => {
    const el = self.current?.parentElement;
    if (!el) return;
    let pointer = false;
    // Read as the panel opens too: the selected option may already have focus.
    const place = (glide: boolean) => {
      const option = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
        "[role=option]",
      );
      setBox((was) =>
        option && el.contains(option)
          ? { top: option.offsetTop, height: option.offsetHeight, glide: glide && was !== null }
          : null,
      );
    };
    const onMove = () => {
      pointer = true;
    };
    const onKey = () => {
      pointer = false;
    };
    const onFocus = () => place(pointer);
    const onBlur = (event: FocusEvent) => {
      const to = event.relatedTarget as HTMLElement | null;
      if (!to?.closest?.("[role=option]")) setBox(null);
    };
    el.addEventListener("pointermove", onMove, true);
    el.addEventListener("keydown", onKey, true);
    el.addEventListener("focusin", onFocus);
    el.addEventListener("focusout", onBlur);
    onFocus();
    return () => {
      el.removeEventListener("pointermove", onMove, true);
      el.removeEventListener("keydown", onKey, true);
      el.removeEventListener("focusin", onFocus);
      el.removeEventListener("focusout", onBlur);
    };
  }, []);

  return (
    <div
      ref={self}
      aria-hidden
      className={cn(
        "bg-accent pointer-events-none absolute inset-x-1 top-0 rounded-lg motion-reduce:transition-none",
        box
          ? box.glide
            ? "opacity-100 transition-[transform,height] duration-150 ease-out"
            : "opacity-100"
          : "opacity-0",
      )}
      style={box ? { transform: `translateY(${box.top}px)`, height: box.height } : undefined}
    />
  );
}

function SelectContent({
  className,
  children,
  // Below the trigger, so the panel opens from the trigger's corner.
  position = "popper",
  align = "start",
  collisionPadding = 8,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "reveal-surface bg-popover text-popover-foreground relative z-50 max-h-(--radix-select-content-available-height) min-w-[8rem] overflow-x-hidden overflow-y-auto rounded-xl border shadow-md",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
          className,
        )}
        position={position}
        align={align}
        collisionPadding={collisionPadding}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)] scroll-my-1",
          )}
        >
          <SelectHighlight />
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("text-muted-foreground px-2 py-1.5 text-xs", className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "reveal-item max-md:min-h-11 pointer-coarse:min-h-11 focus:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2 transition-colors",
        className,
      )}
      {...props}
    >
      <span
        data-slot="select-item-indicator"
        className="absolute right-2 flex size-3.5 items-center justify-center"
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("bg-border pointer-events-none -mx-1 my-1 h-px", className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn("flex cursor-default items-center justify-center py-1", className)}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn("flex cursor-default items-center justify-center py-1", className)}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownButton>
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
