// Sends an error the browser caught to /api/error-report. Safe to call anywhere on the client:
// it never throws, sends each distinct problem once per page load and stops after a few.

import { describeError } from "./error-reports";
import { reportLocation } from "./login-diagnostics";

const MAX_PER_PAGE_LOAD = 5;
const sent = new Set<string>();

export function reportClientError(error: unknown, where = ""): void {
  try {
    if (typeof window === "undefined") return;
    const { name, message, stack, digest } = describeError(
      where === "promise" && error == null ? "Promise rejected without a reason" : error,
    );
    // Browsers hide errors from other sites' scripts behind this text; there is nothing to report.
    if (!message || message === "Script error." || message === "Script error") return;
    const key = `${name}|${message}|${digest}`;
    if (sent.has(key) || sent.size >= MAX_PER_PAGE_LOAD) return;
    sent.add(key);
    const path = window.location.pathname;
    const body = JSON.stringify({
      name,
      message,
      stack: stack.slice(0, 6000),
      path,
      where: reportLocation(path, where, error),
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
