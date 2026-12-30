"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useAdminAccess } from "@/lib/use-admin-access";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { cn } from "@/lib/utils";
import { AdminOverviewProvider } from "@/components/admin/admin-data";
import { AdminSidebar, useAdminNavSections } from "@/components/admin/admin-sidebar";
import { AppTopBar } from "@/components/app-top-bar";
import { PageTransition } from "@/components/page-transition";
import { TopBarSlotProvider } from "@/components/top-bar-slot";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WorkspaceHeader } from "@/components/ui/workspace";

/** The surface of every admin box and table. */
export const ADMIN_PANEL = "rounded-lg border border-border/60 bg-card";

function AdminFrame({ children }: { children: React.ReactNode }) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("admin");
  const navSections = useAdminNavSections();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background md:flex-row">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <AdminSidebar isCollapsed={isCollapsed} onToggle={() => setIsCollapsed(!isCollapsed)} />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="relative min-h-0 flex-1 overflow-auto">
          <AppTopBar
            navSections={navSections}
            isCollapsed={isCollapsed}
            onToggle={() => setIsCollapsed(!isCollapsed)}
          />
          <div
            id="admin-main"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl scroll-mt-16 px-4 pb-24 pt-2 outline-none sm:px-6 md:pt-6 lg:px-8"
          >
            <PageTransition>{children}</PageTransition>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Shared frame for every /admin page: one access check, the clear sidebar and top bar. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const access = useAdminAccess();

  if (access === "loading") return <PortalLoading portal="admin" withShell />;
  if (access !== "admin") {
    const message =
      access === "signed-out"
        ? "Sign in with an administrator account to continue."
        : "This account does not have administrator access.";
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className={cn(ADMIN_PANEL, "w-full max-w-sm space-y-4 p-6 text-center")}>
          <ShieldCheck className="mx-auto size-6 text-primary" />
          <div className="space-y-1">
            <h1 className="font-semibold">Scorpio admin</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
          {access === "signed-out" && (
            <Button className="w-full" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <AdminOverviewProvider>
        <TopBarSlotProvider>
          <AdminFrame>{children}</AdminFrame>
        </TopBarSlotProvider>
      </AdminOverviewProvider>
    </TooltipProvider>
  );
}

/** Page heading used by every admin page: on desktop, title and actions live in AppTopBar. */
export function AdminHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <WorkspaceHeader title={title} description={description}>
        {actions}
      </WorkspaceHeader>
    </div>
  );
}

/** Small number tile. */
export function StatTile({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "warn" | "danger";
  href?: string;
}) {
  const body = (
    <>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "warn" && "text-amber-600 dark:text-amber-400",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </>
  );
  const cls = cn(ADMIN_PANEL, "block p-4");
  return href ? (
    <Link
      href={href}
      className={cn(cls, "transition-colors hover:border-primary/40 hover:bg-accent/60")}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
