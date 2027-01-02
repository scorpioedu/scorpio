"use client";

import {
  DonutChart,
  DonutChartCenter,
  DonutChartLegend,
  DonutChartPlot,
} from "@/components/beui/components/charts/donut-chart";
import Link from "next/link";
import { RouteLoading } from "@/components/route-loading";
import { ArrowUpRight } from "lucide-react";

export function TeacherGradingProgress({
  completedSubmissions: graded,
  pendingSubmissions: waiting,
  dataReady,
  showGradebookLink = true,
}: {
  completedSubmissions: number;
  pendingSubmissions: number;
  dataReady: boolean;
  showGradebookLink?: boolean;
}) {
  const total = graded + waiting;
  const parts = [
    { id: "graded", name: "Graded", value: graded, color: "var(--primary)" },
    {
      id: "waiting",
      name: "Waiting",
      value: waiting,
      color: "color-mix(in srgb, var(--primary) 46%, var(--foreground))",
    },
  ];
  const percent = !total ? 0 : !waiting ? 100 : Math.min(99, Math.round((graded / total) * 100));
  return (
    <section className="min-w-0 border-t pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Grading progress</h2>
        {dataReady && (
          <span className="text-xs text-muted-foreground">
            {total} {total === 1 ? "submission" : "submissions"}
          </span>
        )}
      </div>
      {!dataReady ? (
        <RouteLoading layout="grading" label="Loading review status…" />
      ) : !total ? (
        <p className="py-8 text-sm text-muted-foreground">
          Nothing turned in yet. Student work shows up here as it comes in.
        </p>
      ) : (
        <DonutChart segments={parts} thickness={21} gap={4} label="Grading progress">
          <div className="mt-5 grid grid-cols-[44%_minmax(0,1fr)] items-center gap-3 sm:gap-6">
            <DonutChartPlot className="@container max-w-48">
              <DonutChartCenter>
                {(segment) => (
                  <div className="text-center">
                    <strong className="text-[clamp(20px,21cqi,34px)] leading-tight font-semibold tracking-tight">
                      {segment ? segment.value : percent + "%"}
                    </strong>
                    <div className="text-xs text-muted-foreground">{segment?.name ?? "Graded"}</div>
                  </div>
                )}
              </DonutChartCenter>
            </DonutChartPlot>
            <div className="min-w-0">
              <DonutChartLegend
                className="[&_[data-donut-legend]]:px-1 [&_[data-donut-legend]>span:first-child]:gap-2 max-sm:[&_.text-sm]:text-xs [&_[data-donut-legend]>span:last-child]:hidden"
                renderValue={(segment) => <b>{segment.value}</b>}
              />
              {showGradebookLink && (
                <Link
                  href="/teacher/grades"
                  className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  Open Gradebook <ArrowUpRight className="size-3.5" />
                </Link>
              )}
            </div>
          </div>
        </DonutChart>
      )}
    </section>
  );
}
