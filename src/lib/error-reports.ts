// Pure helpers for error reports: what a report holds, how it is scrubbed and how repeats are grouped.
// The Firestore side lives in error-reports-server.ts so this file is safe to unit test and to import
// from client code.

export const ERROR_REPORTS = "error_reports";
export const MAX_ERROR_REPORT_BYTES = 16 * 1024;
export const ERROR_REPORT_STATUSES = ["open", "resolved"] as const;
export type ErrorReportStatus = (typeof ERROR_REPORT_STATUSES)[number];
export type ErrorSource = "client" | "server";

const MAX_NAME = 80;
const MAX_MESSAGE = 300;
const MAX_STACK = 2000;
const MAX_SHORT = 200;
const MAX_REPORTS_PER_MINUTE = 10;
/** Most new problems (new rows) and alert emails stored in one day, across every server instance. */
export const MAX_NEW_GROUPS_PER_DAY = 100;
export const MAX_ALERT_EMAILS_PER_DAY = 5;

export interface ErrorReportInput {
  source: ErrorSource;
  name: string;
  message: string;
  stack: string;
  /** Page or request path, without the query string. */
  path: string;
  /** Where it was caught: an error boundary scope, an API tag, or a route file path. */
  where: string;
  digest: string;
  userAgent: string;
}

export interface SerialisedErrorReport extends ErrorReportInput {
  id: string;
  status: ErrorReportStatus;
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
  release: string;
}

/**
 * Removes what could identify a person: email addresses, query strings and fragments (may carry
 * tokens) and long ids that contain a digit (uids, document ids, tokens). Control characters go too.
 */
export function scrub(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return Array.from(value.slice(0, max * 4))
    .filter((ch) => ch === "\n" || (ch.charCodeAt(0) > 31 && ch.charCodeAt(0) !== 127))
    .join("")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    .replace(/[?#][^\s)'"]*/g, "")
    .replace(/(\/(?:join\/(?:network|class)|study\/share)\/)[^/\s)'"]+/gi, "$1<code>")
    .replace(/\b(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{20,}\b/g, "<id>")
    .slice(0, max);
}

/** Errors that say nothing about the app: browser quirks, extensions and a dropped connection. */
export function isNoise(report: Pick<ErrorReportInput, "name" | "message" | "stack">): boolean {
  const { name, message, stack } = report;
  if (!message || message === "Script error." || message === "Script error") return true;
  if (/ResizeObserver loop/i.test(message)) return true;
  if (name === "AbortError" || /aborted/i.test(message)) return true;
  if (
    /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/i.test(
      message,
    )
  )
    return true;
  if (/(chrome|moz|safari(-web)?)-extension:\/\//.test(stack)) return true;
  if (/^(?:Error:\s*)?No Listener:\s*[a-z0-9_.:-]+$/i.test(message)) return true;
  return false;
}

/** Builds a clean report from untrusted input, or null when it is not a report or is noise. */
export function cleanReport(
  body: unknown,
  source: ErrorSource,
  userAgent = "",
): ErrorReportInput | null {
  if (typeof body !== "object" || body === null) return null;
  const raw = body as Record<string, unknown>;
  const report: ErrorReportInput = {
    source,
    name: scrub(raw.name, MAX_NAME) || "Error",
    message: scrub(raw.message, MAX_MESSAGE),
    stack: scrub(raw.stack, MAX_STACK),
    path: scrub(raw.path, MAX_SHORT),
    where: scrub(raw.where, MAX_SHORT),
    digest: scrub(raw.digest, MAX_NAME),
    userAgent: scrub(userAgent, MAX_SHORT),
  };
  if (!report.message && !report.digest) return null;
  if (!report.message) report.message = `Server render error (digest ${report.digest})`;
  return isNoise(report) ? null : report;
}

/** Turns anything thrown into the fields of a report. */
export function describeError(error: unknown): {
  name: string;
  message: string;
  stack: string;
  digest: string;
} {
  // Errors from a different window can fail instanceof Error. Read only known
  // string fields, never serialize an arbitrary rejection payload.
  const fields =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  return {
    name: typeof fields.name === "string" ? fields.name : "Error",
    message:
      typeof fields.message === "string"
        ? fields.message
        : typeof error === "object" && error !== null
          ? "Unknown error"
          : String(error),
    stack: typeof fields.stack === "string" ? fields.stack : "",
    digest: typeof fields.digest === "string" ? fields.digest : "",
  };
}

/**
 * The text repeats are grouped by. Numbers are blanked so "item 3" and "item 4" are one problem;
 * client errors group across pages, server errors group per route or API tag.
 */
export function groupingKey(report: ErrorReportInput): string {
  const message = report.message.replace(/\d+/g, "<n>");
  return [report.source, report.name, message, report.source === "server" ? report.where : ""].join(
    "|",
  );
}

const windows: Record<ErrorSource, { start: number; count: number }> = {
  client: { start: 0, count: 0 },
  server: { start: 0, count: 0 },
};

/**
 * Per-instance cap on stored reports (browser and server counted apart), so a broken page in a full
 * classroom, a failing route under load, or someone posting junk cannot flood Firestore.
 */
export function allowErrorReport(
  source: ErrorSource = "client",
  now: number = Date.now(),
): boolean {
  const w = windows[source];
  if (now - w.start >= 60_000) {
    w.start = now;
    w.count = 0;
  }
  w.count += 1;
  return w.count <= MAX_REPORTS_PER_MINUTE;
}

export function resetErrorReportLimiter(): void {
  for (const w of Object.values(windows)) {
    w.start = 0;
    w.count = 0;
  }
}

function iso(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof (value as { toDate?: unknown }).toDate === "function")
    return (value as { toDate: () => Date }).toDate().toISOString();
  return null;
}

export function serialiseErrorReport(
  id: string,
  data: Record<string, unknown>,
): SerialisedErrorReport {
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id,
    source: data.source === "server" ? "server" : "client",
    status: data.status === "resolved" ? "resolved" : "open",
    name: text(data.name),
    message: text(data.message),
    stack: text(data.stack),
    path: text(data.path),
    where: text(data.where),
    digest: text(data.digest),
    userAgent: text(data.userAgent),
    release: text(data.release),
    count: typeof data.count === "number" ? data.count : 1,
    firstSeen: iso(data.firstSeen),
    lastSeen: iso(data.lastSeen),
  };
}
