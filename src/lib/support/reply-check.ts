/** Sent on window after a support report is stored, so the reply card knows to start checking. */
export const REPORT_SENT_EVENT = "scorpio:support-report-sent";

export function noteReportSent() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REPORT_SENT_EVENT));
}
