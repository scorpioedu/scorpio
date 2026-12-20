"use client";

import { Presentation } from "lucide-react";
import { NAV_ANIMATED_ICONS } from "./nav-animated-icons";
import { CLEAR_CHROME } from "./chrome-look";
import { AppSidebar, type AppSidebarProps, type NavSection } from "./app-sidebar";

const prefetchTeachingPages = process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" || undefined;

// Five pages for the teaching loop; Raise and Department sit at the bottom (Sustainability lives in Settings).
// `match` lists the routes each page groups, so the item stays active on them
// (the in-page tabs for those groups live in components/teacher/section-tabs.tsx).
export const teacherNavSections: NavSection[] = [
  {
    items: [
      { href: "/teacher", label: "Home", icon: NAV_ANIMATED_ICONS.home },
      {
        href: "/teacher/courses",
        label: "Course",
        icon: NAV_ANIMATED_ICONS.course,
        prefetch: prefetchTeachingPages,
      },
      {
        href: "/teacher/assignments",
        label: "Assignments",
        icon: NAV_ANIMATED_ICONS.assignments,
        prefetch: prefetchTeachingPages,
        match: ["/teacher/waypoints", "/teacher/create", "/teacher/assignment-view"],
      },
      {
        href: "/teacher/grades",
        label: "Grading",
        icon: NAV_ANIMATED_ICONS.grading,
        prefetch: prefetchTeachingPages,
        match: ["/teacher/insights", "/teacher/submission"],
      },
      {
        href: "/teacher/students",
        label: "Classes",
        icon: NAV_ANIMATED_ICONS.classes,
        match: ["/teacher/uploads", "/teacher/vault"],
      },
    ],
  },
  {
    // Teachers' Raise (lesson prep) and Department sit at the bottom, apart from the daily teaching loop.
    placement: "bottom",
    items: [
      { href: "/teacher/raise", label: "Raise", icon: NAV_ANIMATED_ICONS.raise },
      { href: "/teacher/network", label: "Department", icon: NAV_ANIMATED_ICONS.department },
    ],
  },
];

export function TeacherSidebar({
  isCollapsed,
  onToggle,
  sample,
  collapseInTopBar,
}: Pick<AppSidebarProps, "isCollapsed" | "onToggle" | "sample" | "collapseInTopBar">) {
  return (
    <AppSidebar
      roleLabel="Teacher"
      roleIcon={Presentation}
      navSections={teacherNavSections}
      isCollapsed={isCollapsed}
      onToggle={onToggle}
      sample={sample}
      collapseInTopBar={collapseInTopBar}
      clear={CLEAR_CHROME && !sample}
    />
  );
}
