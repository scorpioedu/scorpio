"use client";

import { RouteLoading } from "@/components/route-loading";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAdminOverview } from "@/components/admin/admin-data";
import { AdminHeader, StatTile } from "@/components/admin/admin-shell";
import { toast } from "@/lib/toast";
import { useAdminAccess } from "@/lib/use-admin-access";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { ErrorReportStatus, SerialisedErrorReport } from "@/lib/error-reports";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

const FILTERS: Array<{ value: "all" | ErrorReportStatus; label: string }> = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All" },
];
const DAY_MS = 24 * 60 * 60 * 1000;

function formatWhen(iso: string | null): string {
  if (!iso) return "unknown time";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "unknown time" : d.toLocaleString();
}

function ErrorCard({
  report,
  onSaved,
}: {
  report: SerialisedErrorReport;
  onSaved: (r: SerialisedErrorReport) => void;
}) {
  const [saving, setSaving] = useState(false);
  const next: ErrorReportStatus = report.status === "open" ? "resolved" : "open";

  async function save() {
    setSaving(true);
    try {
      const res = await authenticatedFetch("/api/admin/errors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: report.id, status: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not save");
      onSaved(data.error);
      toast.success(next === "resolved" ? "Marked resolved" : "Opened again");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline">{report.source === "server" ? "Server" : "Browser"}</Badge>
          <Badge variant={report.status === "open" ? "default" : "secondary"}>
            {report.status}
          </Badge>
          <span className="font-medium">
            {report.count} {report.count === 1 ? "time" : "times"}
          </span>
          <span className="text-muted-foreground">Last seen {formatWhen(report.lastSeen)}</span>
        </div>
        <p className="break-words text-sm font-medium">
          {report.name}: {report.message}
        </p>
        <dl className="grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="inline">Page: </dt>
            <dd className="inline break-all">{report.path || "unknown"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="inline">Caught by: </dt>
            <dd className="inline break-all">{report.where || "unknown"}</dd>
          </div>
          <div>
            <dt className="inline">First seen: </dt>
            <dd className="inline">{formatWhen(report.firstSeen)}</dd>
          </div>
          <div>
            <dt className="inline">Release: </dt>
            <dd className="inline font-mono">{report.release || "unknown"}</dd>
          </div>
          {report.userAgent && (
            <div className="min-w-0 sm:col-span-2">
              <dt className="inline">Last browser: </dt>
              <dd className="inline break-all">{report.userAgent}</dd>
            </div>
          )}
        </dl>
        {report.stack && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">Stack trace</summary>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono">
              {report.stack}
            </pre>
          </details>
        )}
        <div className="border-t pt-3">
          <Button size="sm" variant="outline" disabled={saving} onClick={() => void save()}>
            {next === "resolved" ? "Mark resolved" : "Open again"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ErrorsAdminPage() {
  const access = useAdminAccess();
  const overview = useAdminOverview();
  const [filter, setFilter] = useState<"all" | ErrorReportStatus>("open");
  const [reports, setReports] = useState<SerialisedErrorReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch("/api/admin/errors");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load errors");
      setReports(data.errors);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load errors");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial load; the setState calls happen after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (access === "admin") void load();
  }, [access, load]);

  if (access !== "admin") return null;

  const open = reports.filter((r) => r.status === "open");
  const seenToday = reports.filter((r) => r.lastSeen && now - Date.parse(r.lastSeen) < DAY_MS);
  const shown = filter === "all" ? reports : reports.filter((r) => r.status === filter);

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Errors"
        description="Problems the app hit in someone's browser or on the server. Repeats of the same problem are counted together. A resolved problem opens again if it comes back."
        actions={
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Summary">
        <StatTile label="Open" value={open.length} tone={open.length > 0 ? "danger" : undefined} />
        <StatTile label="Seen in 24 hours" value={seenToday.length} />
        <StatTile
          label="Server"
          value={open.filter((r) => r.source === "server").length}
          hint="open, from the server"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={filter === f.value ? "secondary" : "outline"}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
        {loading && shown.length > 0 && (
          <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}

      {loading && !error && shown.length === 0 && (
        <RouteLoading layout="list" label="Loading errors…" />
      )}
      {!loading && !error && shown.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {filter === "open" ? "No open errors." : "Nothing here."}
        </p>
      )}

      <div className="space-y-3">
        {shown.map((r) => (
          <ErrorCard
            key={r.id}
            report={r}
            onSaved={(u) => {
              setReports((prev) => prev.map((p) => (p.id === u.id ? u : p)));
              overview.reload(); // the sidebar's open count
            }}
          />
        ))}
      </div>
    </div>
  );
}
