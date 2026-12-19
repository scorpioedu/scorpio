"use client";

import { usePathname } from "next/navigation";
import { useDelayedIconHover } from "@/hooks/use-delayed-icon-hover";
import { PanelLeftIcon } from "@animateicons/react/lucide/panel-left-icon";
import { activeNavLabel, type NavSection } from "@/components/app-sidebar";
import { useTopBarSlot } from "@/components/top-bar-slot";
import { CLEAR_CHROME } from "@/components/chrome-look";
import { cn } from "@/lib/utils";

const EXTRA_ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/teacher/sustainability", title: "Green Impact" },
  { prefix: "/student/sustainability", title: "Green Impact" },
];

function extraRouteTitle(path: string | null): string | null {
  if (!path) return null;
  const match = EXTRA_ROUTE_TITLES.find(
    (entry) => path === entry.prefix || path.startsWith(`${entry.prefix}/`),
  );
  return match?.title ?? null;
}

/**
 * The bar across the top of a teacher or student page on desktop, styled as part of the sidebar (same
 * surface, see CLEAR_CHROME; same border; same height as the sidebar's logo row). The page scrolls
 * under it, softened by a light blur. On the left, the button that folds the
 * sidebar to its icon rail; then the page's own title and buttons, which WorkspaceHeader puts
 * here. A page without one gets its name from the nav instead. Phones keep the sidebar's own bar.
 */
export function AppTopBar({
  navSections,
  isCollapsed,
  onToggle,
}: {
  navSections: NavSection[];
  isCollapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const slot = useTopBarSlot();
  const fallbackTitle = slot?.claimed
    ? null
    : (activeNavLabel(navSections, pathname) ?? extraRouteTitle(pathname));
  const { ref, triggerProps } = useDelayedIconHover();

  return (
    <header
      className={cn(
        "sticky top-0 z-20 hidden min-h-15 shrink-0 items-center gap-3 border-b px-4 py-2.5 md:flex",
        CLEAR_CHROME
          ? "border-border/30 bg-background/40 backdrop-blur-md"
          : "border-border/40 bg-card/60 backdrop-blur-xl",
      )}
    >
      <button
        type="button"
        {...triggerProps}
        onClick={onToggle}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!isCollapsed}
        title={`${isCollapsed ? "Expand" : "Collapse"} sidebar (⌘B)`}
        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PanelLeftIcon ref={ref} size={18} />
      </button>
      <div aria-hidden="true" className="h-4 w-px shrink-0 bg-border/40" />
      {fallbackTitle && (
        <p className="truncate text-sm font-semibold text-foreground">{fallbackTitle}</p>
      )}
      <div ref={slot?.setElement} className="flex min-w-0 flex-1 items-center gap-3" />
    </header>
  );
}
