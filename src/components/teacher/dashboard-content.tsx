"use client";
import { RouteLoading } from "@/components/route-loading";
import type { ReactNode } from "react";
import { TeacherGradingProgress } from "@/components/dashboard/teacher-grading-progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SubmissionCalendar } from "./submission-calendar";
import type { SubmissionActivity } from "@/lib/submission-activity";
import { CircleCheck } from "lucide-react";
import { useState } from "react";

export interface TeacherDashboardStats {
  totalAssignments: number;
  totalStudents: number;
  completedSubmissions: number;
  pendingSubmissions: number;
}

interface DashboardPanel {
  id?: string;
  action?: ReactNode;
  rows: ReactNode[];
}

interface TeacherDashboardContentProps {
  uid?: string;
  sample?: SubmissionActivity;
  stats: TeacherDashboardStats;
  dataReady: boolean;
  showGradebookLink?: boolean;
  pending: DashboardPanel;
  assignments: DashboardPanel;
  classes: DashboardPanel;
}

export function SubmissionAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

export function TeacherDashboardContent({
  uid,
  sample,
  stats,
  dataReady,
  showGradebookLink,
  pending,
  assignments,
  classes,
}: TeacherDashboardContentProps) {
  const total = stats.pendingSubmissions + stats.completedSubmissions;
  const [selected, setTab] = useState<string | null>(null);
  const tab = selected ?? (dataReady && !stats.totalAssignments ? "classes" : "assignments");
  const rows = (panel: DashboardPanel, empty: string) =>
    panel.rows.length ? (
      <ul className={panel === classes ? "divide-y divide-border/60" : "space-y-1"}>
        {panel.rows}
      </ul>
    ) : dataReady ? (
      <p className="py-7 text-sm text-muted-foreground">{empty}</p>
    ) : (
      <RouteLoading layout="compact" label="Loading classroom…" />
    );
  return (
    <>
      {(!dataReady || total > 0) && (
        <div className="grid gap-x-10 gap-y-6 rounded-[22px] bg-card/95 px-4 py-6 sm:px-7 lg:grid-cols-[1.23fr_1fr]">
          <section className="min-w-0" id={pending.id}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                To grade{" "}
                {dataReady && stats.pendingSubmissions > 0 && (
                  <span className="rounded-lg bg-accent px-2 py-0.5 text-xs text-accent-foreground">
                    {stats.pendingSubmissions}
                  </span>
                )}
              </h2>
              {pending.action}
            </div>
            {dataReady && !stats.pendingSubmissions ? (
              <div className="flex flex-col items-center justify-center gap-2 py-9 text-center lg:min-h-48">
                <CircleCheck aria-hidden className="size-8 text-accent-foreground" />
                <p className="text-lg font-semibold">All caught up</p>
                <p className="text-sm text-muted-foreground">
                  {total === 1 ? "1 submission graded." : `All ${total} submissions are graded.`}
                </p>
              </div>
            ) : (
              rows(pending, "Open Gradebook to review pending submissions.")
            )}
          </section>
          <TeacherGradingProgress
            {...stats}
            dataReady={dataReady}
            showGradebookLink={showGradebookLink}
          />
        </div>
      )}
      <div
        className={`grid items-start gap-x-10 gap-y-8 pt-3 sm:px-7 ${total ? "lg:grid-cols-[1.23fr_1fr]" : ""}`}
      >
        <Tabs value={tab} onValueChange={setTab} variant="underline" className="min-w-0 gap-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <TabsList className="h-10 gap-4 rounded-none bg-transparent p-0">
              <TabsTrigger
                value="assignments"
                className="px-0 text-[15px] font-semibold sm:text-base"
              >
                <span className="max-[380px]:sr-only">Recent assignments</span>
                <span aria-hidden className="min-[381px]:hidden">
                  Assignments
                </span>
              </TabsTrigger>
              <TabsTrigger value="classes" className="px-0 text-[15px] font-semibold sm:text-base">
                My classes
              </TabsTrigger>
            </TabsList>
            <div className="ml-auto">
              {tab === "assignments" ? assignments.action : classes.action}
            </div>
          </div>
          <TabsContent value="assignments" id={assignments.id}>
            {rows(assignments, "No assignments yet.")}
          </TabsContent>
          <TabsContent value="classes" id={classes.id}>
            {rows(classes, "Create a class to get a code to share with students.")}
          </TabsContent>
        </Tabs>
        {total > 0 && (
          <SubmissionCalendar
            key={JSON.stringify([
              uid,
              stats.totalAssignments,
              stats.completedSubmissions + stats.pendingSubmissions,
            ])}
            uid={uid}
            sample={sample}
            ready={dataReady}
            total={total}
          />
        )}
      </div>
    </>
  );
}
