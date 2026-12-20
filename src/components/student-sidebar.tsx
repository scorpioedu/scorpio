"use client";

import { GraduationCap } from "lucide-react";
import { AppSidebar, NavSection } from "./app-sidebar";
import { NAV_ANIMATED_ICONS } from "./nav-animated-icons";
import { useStudentAi } from "@/contexts/student-ai-context";
import { CLEAR_CHROME } from "./chrome-look";

const prefetchStudentPages = process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" || undefined;

// Five pages, one question each: what now (Home), what's due (Assignments), how did I do
// (Grades), my study tools (Study), help if I want it (Raise, only when the teacher has turned it
// on for the class). `match` lists the routes each
// page groups; Study lists its pages (the Study map first) as children that fold open in the
// sidebar.
export const studentNavSections: NavSection[] = [
  {
    items: [
      { href: "/student", label: "Home", icon: NAV_ANIMATED_ICONS.home },
      {
        href: "/student/assignments",
        label: "Assignments",
        prefetch: prefetchStudentPages,
        icon: NAV_ANIMATED_ICONS.assignments,
        match: ["/student/assignment-view"],
      },
      {
        href: "/student/grades",
        label: "Grades",
        prefetch: prefetchStudentPages,
        icon: NAV_ANIMATED_ICONS.grading,
        match: ["/student/submissions"],
      },
      {
        href: "/student/study",
        label: "Study",
        icon: NAV_ANIMATED_ICONS.study,
        children: [
          // The one map of every course, with review run on it. The lesson reader
          // (/student/courses/…, where a topic's practice also lives), practice runs and progress
          // are all part of it, and old Lessons, Guides and Review links redirect here.
          {
            href: "/student/study",
            label: "Study",
            prefetch: prefetchStudentPages,
            match: ["/student/courses", "/student/lessons", "/student/guides"],
          },
          { href: "/student/notebook", label: "Notebook" },
          { href: "/student/vault", label: "Formula vault" },
          { href: "/student/resources", label: "Resources" },
        ],
      },
    ],
  },
  {
    // Blend and Raise sit at the bottom, apart from the everyday coursework items.
    // Green Impact lives in Settings and in the Raise impact popover.
    placement: "bottom",
    items: [
      {
        href: "/student/blend",
        label: "Blend",
        icon: NAV_ANIMATED_ICONS.blend,
        match: ["/student/canvas", "/student/studio"],
      },
      { href: "/student/tutor", label: "Raise", icon: NAV_ANIMATED_ICONS.raise },
    ],
  },
];

/** The same nav without Raise, for a student whose class has Raise off (Blend stays available). */
export const studentNavSectionsNoAi: NavSection[] = studentNavSections
  .map((section) =>
    section.placement === "bottom"
      ? {
          ...section,
          items: section.items.filter((item) => item.href !== "/student/tutor"),
        }
      : section,
  )
  .filter((section) => section.items.length > 0);

export function StudentSidebar({
  isCollapsed,
  onToggle,
}: {
  isCollapsed: boolean;
  onToggle: () => void;
}) {
  // Hidden until the class is known to have Raise on, so it never flashes for a class without it.
  const aiOn = useStudentAi() === true;
  return (
    <AppSidebar
      roleLabel="Student"
      roleIcon={GraduationCap}
      navSections={aiOn ? studentNavSections : studentNavSectionsNoAi}
      isCollapsed={isCollapsed}
      onToggle={onToggle}
      collapseInTopBar
      clear={CLEAR_CHROME}
    />
  );
}
