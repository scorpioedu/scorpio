// Sends an error the browser caught to /api/error-report. Safe to call anywhere on the client:
// it never throws, sends each distinct problem once per page load and stops after a few.

const MAX_PER_PAGE_LOAD = 5;
const sent = new Set<string>();

export function reportClientError(error: unknown, where = ""): void {
  try {
    if (typeof window === "undefined") return;
    const isError = error instanceof Error;
    const name = isError ? error.name : "Error";
    const message = isError ? error.message : typeof error === "string" ? error : String(error);
    const digest = isError ? ((error as Error & { digest?: string }).digest ?? "") : "";
    // Browsers hide errors from other sites' scripts behind this text; there is nothing to report.
    if (!message || message === "Script error." || message === "Script error") return;
    const key = `${name}|${message}|${digest}`;
    if (sent.has(key) || sent.size >= MAX_PER_PAGE_LOAD) return;
    sent.add(key);
    const body = JSON.stringify({
      name,
      message,
      stack: isError ? (error.stack ?? "").slice(0, 6000) : "",
      path: window.location.pathname,
      where,
      digest,
    });
    void fetch("/api/error-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Reporting must never break the page.
  }
}
