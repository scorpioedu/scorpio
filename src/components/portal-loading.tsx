"use client";

import { StudentHomeSkeleton } from "./student/home-skeleton";
import { TeacherTableLoading } from "./teacher/table-loading";
import { Skeleton } from "./ui/skeleton";
import { usePathname } from "next/navigation";
import { RouteLoading, type LoadingLayout } from "./route-loading";

const layouts: Record<string, LoadingLayout> = {
  teacher: "dashboard",
  student: "study",
  admin: "report",
  "assignment-view": "editor",
  create: "editor",
  submission: "editor",
  assignments: "table",
  grades: "report",
  students: "table",
  uploads: "table",
  courses: "list",
  study: "study",
  practice: "practice",
  progress: "report",
  insights: "report",
  network: "report",
  sustainability: "report",
  vault: "cards",
  waypoints: "list",
  resources: "list",
  notebook: "reader",
  welcome: "practice",
  print: "reader",
  tutor: "chat",
  raise: "chat",
  blend: "editor",
  analytics: "report",
  pilots: "report",
  teachers: "table",
  users: "table",
};

type Portal = "teacher" | "student" | "admin";

export function PortalLoading({
  portal,
  withShell = false,
}: {
  portal: Portal;
  withShell?: boolean;
}) {
  const pathname = usePathname();
  const [, , section, detail] = pathname?.split("/") ?? [];
  const fullscreen =
    portal === "student" && ["assignment-view", "courses", "blend"].includes(section);
  const layout =
    section === "courses" && detail
      ? "reader"
      : portal === "student" && section === "assignments"
        ? "list"
        : (layouts[section === "study" && detail ? detail : section || portal] ?? "list");
  const body =
    portal === "student" && !section ? (
      <StudentHomeSkeleton />
    ) : portal === "teacher" && !detail && (section === "grades" || section === "assignments") ? (
      <TeacherTableLoading gradebook={section === "grades"} />
    ) : (
      <RouteLoading
        label={`Loading ${(section || portal).replaceAll("-", " ")}…`}
        layout={layout}
        heading={!(["chat", "reader"].includes(layout) || portal === "admin")}
        className={fullscreen ? "p-4 sm:p-6" : undefined}
      />
    );

  // Only placeholders are mounted while account access is unresolved.
  if (
    !withShell ||
    fullscreen ||
    layout === "chat" ||
    section === "print" ||
    section === "welcome"
  ) {
    return body;
  }
  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="hidden w-[13.5rem] shrink-0 space-y-6 border-r p-5 md:block"
      >
        <Skeleton className="mb-10 h-7 w-28" />
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="size-5" />
            <Skeleton className={index % 2 ? "h-3 w-20" : "h-3 w-24"} />
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex h-14 items-center justify-between border-b px-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="size-8 rounded-full" />
        </div>
        <div className="mx-auto max-w-7xl px-4 pt-2 sm:px-6 md:pt-6 lg:px-8">{body}</div>
      </div>
    </div>
  );
}
