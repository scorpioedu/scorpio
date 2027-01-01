import { useId, useState } from "react";
import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { LookupResult } from "@/lib/teacher-lookup";

type Report = LookupResult & { checkedAt: string; cached: boolean; mode: "mock" };

const labels = {
  strong: "Strong affiliation evidence",
  partial: "Partial affiliation evidence",
  inconclusive: "Inconclusive evidence",
  conflicting: "Conflicting evidence",
} satisfies Record<LookupResult["outcome"], string>;

export function LookupEvidence({ result }: { result: Report }) {
  const id = useId();
  return (
    <div className="mt-3 space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <p className="font-medium">{labels[result.outcome]}</p>
        <p className="text-xs text-muted-foreground">
          {result.cached && <span className="mr-2">Cached result</span>}
          Checked{" "}
          <time dateTime={result.checkedAt}>{new Date(result.checkedAt).toLocaleString()}</time>
        </p>
      </div>
      <p>{result.summary}</p>
      {result.outcome === "inconclusive" && (
        <p>Missing evidence is no reason to reject a request.</p>
      )}
      {result.findings.length > 0 && (
        <ul className="list-disc space-y-1 pl-4">
          {result.findings.map((finding) => {
            const index = result.sources.findIndex((source) => source.url === finding.sourceUrl);
            if (index === -1) return null;
            return (
              <li key={finding.text}>
                {finding.text}{" "}
                <a href={`#${id}-source-${index}`} className="text-xs underline underline-offset-2">
                  Source {index + 1}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {result.sources.length > 0 && (
        <div className="text-xs">
          <h4 className="font-medium">Simulated sources</h4>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            {result.sources.map((source, index) => (
              <li
                key={source.url}
                id={`${id}-source-${index}`}
                tabIndex={-1}
                className="scroll-mt-24 target:bg-accent"
              >
                {source.title} <span className="break-all text-muted-foreground">{source.url}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function TeacherLookup({ requestId }: { requestId: string }) {
  const [result, setResult] = useState<Report>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function check() {
    setLoading(true);
    setFailed(false);
    try {
      const response = await authenticatedFetch("/api/admin/teacher-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, refresh: !!result }),
      });
      if (!response.ok) throw new Error("Lookup failed");
      const report: Report = await response.json();
      if (report.mode !== "mock") throw new Error("Expected simulated evidence");
      setResult(report);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-label="Simulated verification"
      className="min-w-0 rounded-xl border border-dashed p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="flex items-center gap-2 font-medium">
            <FlaskConical aria-hidden className="size-4" />
            Simulation only
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This check uses fictional records. Base your decision on evidence you verify yourself.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={check}>
          {loading
            ? "Checking…"
            : failed
              ? "Retry verification"
              : result
                ? "Refresh verification"
                : "Run deeper verification"}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          Verification failed. {result && "The previous result is shown. "}You can still review
          manually.
        </p>
      )}
      <div role="status" aria-atomic="true">
        {loading ? (
          <span className="sr-only">Checking simulated records…</span>
        ) : (
          result && <LookupEvidence result={result} />
        )}
      </div>
    </section>
  );
}
