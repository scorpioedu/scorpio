"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useAdminAccess } from "@/lib/use-admin-access";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { cn } from "@/lib/utils";
import { AdminOverviewProvider } from "@/components/admin/admin-data";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { StarField } from "@/components/landing/line-art";
import { PageTransition } from "@/components/page-transition";
import { Button } from "@/components/ui/button";
import { SpaceBackground } from "@/components/ui/space-background";
import { TooltipProvider } from "@/components/ui/tooltip";

/** The surface of every admin box and table: solid enough to read over the starfield. */
export const ADMIN_PANEL = "rounded-lg border border-border/60 bg-card/80";

/** Shared frame for every /admin page: one access check, the app sidebar and the starfield. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const access = useAdminAccess();
  const { isCollapsed, setIsCollapsed } = useSidebarState("admin");

  if (access !== "admin") {
    const message =
      access === "loading"
        ? "Checking your account…"
        : access === "signed-out"
          ? "Sign in with an administrator account to continue."
          : "This account does not have administrator access.";
    return (
      <>
        <SpaceBackground />
        <div className="flex min-h-dvh items-center justify-center p-6">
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
      </>
    );
  }

  return (
    <TooltipProvider>
      <AdminOverviewProvider>
        <SpaceBackground />
        <div className="flex h-dvh flex-col md:flex-row">
          <AdminSidebar isCollapsed={isCollapsed} onToggle={() => setIsCollapsed(!isCollapsed)} />
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-background/50">
            <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6 md:px-8 md:pt-8">
              <PageTransition>{children}</PageTransition>
            </div>
          </main>
        </div>
      </AdminOverviewProvider>
    </TooltipProvider>
  );
}

/** Page heading used by every admin page: a band of sky with Scorpius, and the accent as its glow. */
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
    <div className={cn(ADMIN_PANEL, "relative isolate mb-8 overflow-hidden")}>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(60%_140%_at_100%_0%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_70%)]"
      />
      <StarField
        constellation
        count={60}
        className="absolute -top-12 right-0 -z-10 sm:right-28 h-[26rem] w-[50rem] max-w-none text-foreground/70 [mask-image:linear-gradient(to_right,transparent_5%,black_60%)] max-sm:hidden"
      />
      <div className="flex flex-col gap-4 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-7 sm:py-7">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="max-w-xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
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
