"use client";

import { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { ArrowLeftIcon } from "@animateicons/react/lucide/arrow-left-icon";
import { BugIcon } from "@animateicons/react/lucide/bug-icon";
import { BadgeCheckIcon } from "@animateicons/react/lucide/badge-check-icon";
import { ChartColumnIcon } from "@animateicons/react/lucide/chart-column-icon";
import { ClockIcon } from "@animateicons/react/lucide/clock-icon";
import { InboxIcon } from "@animateicons/react/lucide/inbox-icon";
import { LayoutDashboardIcon } from "@animateicons/react/lucide/layout-dashboard-icon";
import { MessageSquareIcon } from "@animateicons/react/lucide/message-square-icon";
import { PresentationIcon } from "@animateicons/react/lucide/presentation-icon";
import { SparklesIcon } from "@animateicons/react/lucide/sparkles-icon";
import { UsersIcon } from "@animateicons/react/lucide/users-icon";
import { AppSidebar, type AppSidebarProps, type NavSection } from "@/components/app-sidebar";
import { CLEAR_CHROME } from "@/components/chrome-look";
import { useAdminOverview } from "@/components/admin/admin-data";

const badge = (n: number | undefined) => (n ? (n > 99 ? "99+" : String(n)) : undefined);

/** Admin navigation sections with live inbox and error badges. Shared by sidebar and top bar. */
export function useAdminNavSections(): NavSection[] {
  const { data } = useAdminOverview();
  const pendingRequests = data?.pendingAccessRequests;
  const openTickets = data?.tickets.open;
  const openErrors = data?.openErrors;

  return useMemo(
    () => [
      { items: [{ href: "/admin", label: "Overview", icon: LayoutDashboardIcon }] },
      {
        label: "Users",
        items: [
          { href: "/admin/users/recent", label: "Recent", icon: ClockIcon },
          { href: "/admin/users/all", label: "All users", icon: UsersIcon },
          { href: "/admin/teachers", label: "Teachers", icon: PresentationIcon },
          { href: "/admin/pilots", label: "Pilots", icon: SparklesIcon },
        ],
      },
      {
        label: "Inbox",
        items: [
          {
            href: "/admin/access",
            label: "Requests",
            icon: InboxIcon,
            badge: badge(pendingRequests),
          },
          {
            href: "/admin/feedback",
            label: "Tickets",
            icon: MessageSquareIcon,
            badge: badge(openTickets),
          },
        ],
      },
      {
        label: "Platform",
        items: [
          { href: "/admin/analytics", label: "Analytics", icon: ChartColumnIcon },
          { href: "/admin/content", label: "Content review", icon: BadgeCheckIcon },
          { href: "/admin/errors", label: "Errors", icon: BugIcon, badge: badge(openErrors) },
        ],
      },
      {
        placement: "bottom",
        items: [{ href: "/", label: "Back to Scorpio", icon: ArrowLeftIcon }],
      },
    ],
    [pendingRequests, openTickets, openErrors],
  );
}

/** The app sidebar with the admin pages in it. Matches the clear student sidebar and top bar. */
export function AdminSidebar(props: Pick<AppSidebarProps, "isCollapsed" | "onToggle">) {
  const navSections = useAdminNavSections();

  return (
    <AppSidebar
      roleLabel="Admin"
      roleIcon={ShieldCheck}
      tag="Admin"
      navSections={navSections}
      collapseInTopBar
      clear={CLEAR_CHROME}
      {...props}
    />
  );
}
