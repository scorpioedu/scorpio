"use client";

import { ActivitySkeleton } from "./home-skeleton";
import { useEffect, useState } from "react";
import {
  HeatCalendar,
  HeatCalendarGrid,
  HeatCalendarTooltip,
  HeatCalendarLegend,
} from "@/components/beui/components/charts/heat-calendar";
import { WEEKS, submissionActivity, type SubmissionActivity } from "@/lib/submission-activity";
import { fetchCached, portalKey } from "@/lib/portal-cache";

type Result = SubmissionActivity | { limited: true };
function Calendar({ activity }: { activity: SubmissionActivity }) {
  const max = Math.max(1, ...activity.counts);
  const values = Array.from({ length: WEEKS }, (_, w) =>
    activity.counts.slice(w * 7, w * 7 + 7).map((n) => n / max),
  );
  return (
    <HeatCalendar
      className="mt-5 w-full"
      color="var(--primary)"
      unit="submissions"
      weeks={WEEKS}
      endDate={new Date(activity.end)}
      maxCount={max}
      values={values}
    >
      <HeatCalendarGrid className="!w-full">
        <HeatCalendarTooltip />
      </HeatCalendarGrid>
      <HeatCalendarLegend />
    </HeatCalendar>
  );
}
export function SubmissionCalendar({
  uid,
  sample,
  total,
  ready,
}: {
  uid?: string;
  sample?: SubmissionActivity;
  total: number;
  ready: boolean;
}) {
  const [data, setData] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!uid || !ready) return;
    let active = true;
    fetchCached<Result>(
      portalKey("teacher", uid, "activity", String(total)),
      async () => {
        if (!total) return submissionActivity([], Date.now());
        const { authenticatedFetch } = await import("@/lib/authenticated-fetch");
        const res = await authenticatedFetch("/api/teacher/activity");
        if (!res.ok) throw new Error("Activity unavailable");
        return res.json();
      },
      { staleTimeMs: 300000 },
    )
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [uid, ready, total, retry]);
  const result = sample ?? data;
  return (
    <section data-days className="min-w-0 lg:pl-8">
      <div className="flex justify-between items-center gap-2">
        <h2 className="font-semibold text-lg tracking-tight">Submission activity</h2>
        <span className="text-xs text-muted-foreground">{WEEKS} weeks</span>
      </div>
      {failed ? (
        <button
          className="my-5 text-sm underline"
          onClick={() => {
            setFailed(false);
            setRetry((r) => r + 1);
          }}
        >
          Activity unavailable. Retry
        </button>
      ) : !result || !ready ? (
        <div role="status" aria-label="Loading submission activity">
          <ActivitySkeleton />
        </div>
      ) : "limited" in result ? (
        <p className="my-5 text-sm text-muted-foreground">
          Calendar unavailable for more than 5,000 submission records.
        </p>
      ) : (
        <Calendar activity={result} />
      )}
    </section>
  );
}
