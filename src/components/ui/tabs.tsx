"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "framer-motion";

import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

/**
 * The selected tab's background (or underline) glides to the tab picked next, as in
 * beui.dev/components/motion/tabs. Radix still does the tabs; this only adds the indicator.
 */
const TabsContext = React.createContext<{
  value: string | undefined;
  layoutId: string;
  variant: "pill" | "underline";
} | null>(null);

function Tabs({
  className,
  value,
  defaultValue,
  onValueChange,
  variant = "pill",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & {
  /** "pill" slides a background behind the selected tab; "underline" slides a line under it. */
  variant?: "pill" | "underline";
}) {
  const [own, setOwn] = React.useState(defaultValue);
  const current = value ?? own;
  const layoutId = `tabs-${React.useId()}`;
  const context = React.useMemo(
    () => ({ value: current, layoutId, variant }),
    [current, layoutId, variant],
  );
  return (
    <TabsContext.Provider value={context}>
      <TabsPrimitive.Root
        data-slot="tabs"
        value={current}
        onValueChange={(next) => {
          if (value === undefined) setOwn(next);
          onValueChange?.(next);
        }}
        className={cn("flex flex-col gap-2", className)}
        {...props}
      />
    </TabsContext.Provider>
  );
}

function TabsList({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List data-slot="tabs-list" asChild {...props}>
      {/* layoutScroll: a strip that scrolls sideways still glides the indicator from the right place. */}
      <motion.div
        layoutScroll
        className={cn(
          "bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-xl p-[3px]",
          className,
        )}
      >
        {children}
      </motion.div>
    </TabsPrimitive.List>
  );
}

function TabsTrigger({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const tabs = React.useContext(TabsContext);
  const active = tabs?.value === value;
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      value={value}
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Outside a <Tabs> there is no indicator, so the selected tab paints its own background.
        !tabs && "data-[state=active]:bg-background data-[state=active]:shadow-xs",
        className,
      )}
      {...props}
    >
      {active && tabs ? (
        <motion.span
          aria-hidden
          layoutId={tabs.layoutId}
          transition={SPRING_LAYOUT}
          className={cn(
            "pointer-events-none absolute",
            tabs.variant === "underline"
              ? "inset-x-0 -bottom-px h-0.5 rounded-full bg-primary"
              : "-inset-px rounded-[inherit] bg-background shadow-xs",
          )}
        />
      ) : null}
      <span className="relative inline-flex items-center justify-center gap-[inherit]">
        {children}
      </span>
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none data-[state=inactive]:hidden", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
