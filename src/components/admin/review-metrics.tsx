interface Sample {
  status: string;
  createdAt: string | null;
  reviewedAt: string | null;
  reviewSeconds?: number | null;
  redeemedAt?: string | null;
  firstAssignmentAt?: string | null;
  assignmentMetricsAvailable?: boolean;
}

function elapsed(start?: string | null, end?: string | null) {
  return start && end ? (Date.parse(end) - Date.parse(start)) / 1000 : NaN;
}

function typical(values: number[]) {
  const times = values.filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  if (!times.length) return "—";
  const mid = Math.floor(times.length / 2);
  const seconds = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  const label =
    seconds < 60
      ? Math.round(seconds) + "s"
      : seconds < 3600
        ? Math.round(seconds / 60) + "m"
        : seconds < 86400
          ? (seconds / 3600).toFixed(1) + "h"
          : (seconds / 86400).toFixed(1) + "d";
  return label + " · " + times.length;
}

export function ReviewMetrics({
  requests,
  loading,
  onVisibility,
}: {
  requests: Sample[];
  loading?: boolean;
  onVisibility?: (open: boolean) => void;
}) {
  const reviewed = requests.filter((r) => r.status === "approved" || r.status === "rejected");
  if (!reviewed.length) return null;
  const approved = reviewed.filter((r) => r.status === "approved");
  const rows = [
    ["Time in queue", typical(reviewed.map((r) => elapsed(r.createdAt, r.reviewedAt)))],
    ["Review time", typical(reviewed.map((r) => r.reviewSeconds ?? NaN))],
    ["Approval to signup", typical(approved.map((r) => elapsed(r.reviewedAt, r.redeemedAt)))],
    [
      "Signup to first assignment",
      loading
        ? "Loading…"
        : approved.some((r) => r.assignmentMetricsAvailable === false)
          ? "Unavailable"
          : typical(approved.map((r) => elapsed(r.redeemedAt, r.firstAssignmentAt))),
    ],
  ];
  return (
    <details
      onToggle={(event) => onVisibility?.(event.currentTarget.open)}
      className="rounded-lg border bg-muted/20 px-4 py-3 text-sm"
    >
      <summary className="cursor-pointer font-medium">Review times and teacher activation</summary>
      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Median time · number of completed steps in the latest 200 requests. Review time is an
        estimate. Missing times are excluded. Assignments count only when linked to a class.
      </p>
    </details>
  );
}
