"use client";

import { RouteLoading } from "@/components/route-loading";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import Link from "next/link";

interface TeacherGradingProgressProps {
  completedSubmissions: number;
  pendingSubmissions: number;
  totalAssignments: number;
  showGradebookLink?: boolean;
  dataReady: boolean;
}

export function TeacherGradingProgress({
  completedSubmissions,
  pendingSubmissions,
  showGradebookLink = true,
  dataReady,
}: TeacherGradingProgressProps) {
  const totalSubmissions = completedSubmissions + pendingSubmissions;
  const gradedPercentage =
    totalSubmissions > 0 ? Math.round((completedSubmissions / totalSubmissions) * 100) : 0;

  return (
    <Card className="gap-0 py-0 shadow-none overflow-hidden">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-muted/40 px-5 py-3.5">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          Grading & Review Status
        </h2>
        {showGradebookLink && (
          <Link
            href="/teacher/grades"
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Open Gradebook <ClickIcon icon={AnimatedArrowRight} className="size-3.5" />
          </Link>
        )}
      </CardHeader>

      {!dataReady ? (
        <RouteLoading layout="grading" label="Loading review status…" />
      ) : (
        <CardContent className="space-y-3 p-5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium text-muted-foreground">Grading Turnaround</span>
            <span className="font-semibold tabular-nums text-foreground">
              {totalSubmissions > 0
                ? `${gradedPercentage}% graded (${completedSubmissions}/${totalSubmissions})`
                : "—"}
            </span>
          </div>
          <Progress value={gradedPercentage} className="h-2.5 bg-muted" />
          <p className="text-xs text-muted-foreground">
            {pendingSubmissions > 0 ? (
              <>
                <span className="font-medium text-foreground">{pendingSubmissions}</span>{" "}
                {pendingSubmissions === 1 ? "submission" : "submissions"} waiting for grading.
              </>
            ) : totalSubmissions > 0 ? (
              "All student submissions are graded."
            ) : (
              "Nothing turned in yet. Student work shows up here as it comes in."
            )}
          </p>
        </CardContent>
      )}
    </Card>
  );
}
