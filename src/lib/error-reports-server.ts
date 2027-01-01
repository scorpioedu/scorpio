import { createHash } from "crypto";
import { adminDb } from "./firebase-admin";
import { sendSesEmail } from "./ses";
import {
  ERROR_REPORTS,
  MAX_ALERT_EMAILS_PER_DAY,
  MAX_NEW_GROUPS_PER_DAY,
  allowErrorReport,
  cleanReport,
  describeError,
  groupingKey,
  type ErrorReportInput,
} from "./error-reports";

/**
 * Reports are kept for deployed builds and for emulator runs. A local `next dev` pointed at the real
 * project stays out, so development mistakes never land in the production list.
 */
export function shouldRecordErrors(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === "test") return false;
  return env.NODE_ENV === "production" || Boolean(env.FIRESTORE_EMULATOR_HOST);
}

// Direct CLI deployments can have a deployment ID without any Git metadata.
export function reportRelease(env: Record<string, string | undefined> = process.env): string {
  return env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) || env.VERCEL_DEPLOYMENT_ID?.slice(0, 40) || "";
}

export function errorReportId(report: ErrorReportInput): string {
  return createHash("sha256").update(groupingKey(report)).digest("hex").slice(0, 32);
}

/** One email for a problem seen for the first time (or again after it was marked resolved). */
async function sendAlert(report: ErrorReportInput, reopened: boolean): Promise<void> {
  const to = process.env.ERROR_ALERT_EMAIL;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!to || !accessKeyId || !secretAccessKey || process.env.FIREBASE_AUTH_EMULATOR_HOST) return;
  const lines = [
    `${reopened ? "Back again" : "New"} ${report.source} error in Scorpio`,
    "",
    `${report.name}: ${report.message}`,
    report.path ? `Page: ${report.path}` : null,
    report.where ? `Where: ${report.where}` : null,
    "",
    "Details: https://scorpioedu.org/admin/errors",
  ].filter((line) => line !== null);
  await sendSesEmail({
    to,
    subject: `[Scorpio error] ${report.message.slice(0, 80)}`,
    text: lines.join("\n"),
    tag: "error_alert",
    credentials: { accessKeyId, secretAccessKey },
  });
}

/** The alert is best effort: a mail failure or timeout must not undo or delay anything else. */
async function trySendAlert(report: ErrorReportInput, reopened: boolean): Promise<void> {
  try {
    await sendAlert(report, reopened);
  } catch (e) {
    console.error("[error-report] alert email failed", e instanceof Error ? e.message : String(e));
  }
}

/** Daily totals shared by every server instance. Kept beside the other limiter documents. */
const DAILY_REF = () => adminDb.collection("rate_limits").doc("error_reports_daily");

/**
 * Stores one occurrence. Repeats of the same problem share a document and raise its count, so the
 * list stays short. Never throws: reporting an error must not cause another one.
 *
 * Two daily caps apply across all instances: new rows (so junk posted to the public endpoint cannot
 * grow the collection without limit) and alert emails (so alerts can never use up the email quota
 * that sign-up codes depend on).
 */
export async function storeErrorReport(report: ErrorReportInput): Promise<void> {
  try {
    if (!shouldRecordErrors() || !adminDb) return;
    const ref = adminDb.collection(ERROR_REPORTS).doc(errorReportId(report));
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const release = reportRelease();
    const state = await adminDb.runTransaction(async (tx) => {
      const [currentSnap, dailySnap] = await Promise.all([tx.get(ref), tx.get(DAILY_REF())]);
      const current = currentSnap.data();
      const daily =
        dailySnap.data()?.day === today ? dailySnap.data()! : { day: today, groups: 0, emails: 0 };
      const isNew = !current;
      const reopened = current?.status === "resolved";
      if (isNew && daily.groups >= MAX_NEW_GROUPS_PER_DAY)
        return { stored: false, alert: false, reopened };
      const alert = (isNew || reopened) && daily.emails < MAX_ALERT_EMAILS_PER_DAY;
      if (isNew || alert) {
        tx.set(DAILY_REF(), {
          day: today,
          groups: daily.groups + (isNew ? 1 : 0),
          emails: daily.emails + (alert ? 1 : 0),
        });
      }
      tx.set(
        ref,
        {
          ...report,
          release,
          status: "open",
          count: (typeof current?.count === "number" ? current.count : 0) + 1,
          firstSeen: current?.firstSeen ?? now,
          lastSeen: now,
        },
        { merge: true },
      );
      return { stored: true, alert, reopened };
    });
    if (state.alert) await trySendAlert(report, state.reopened);
  } catch (e) {
    console.error("[error-report] could not store", e instanceof Error ? e.message : String(e));
  }
}

/** Records something thrown on the server. `where` is an API tag or a route file path. */
export async function recordServerError(error: unknown, where: string, path = ""): Promise<void> {
  try {
    if (!shouldRecordErrors() || !allowErrorReport("server")) return;
    const report = cleanReport({ ...describeError(error), where, path }, "server");
    if (report) await storeErrorReport(report);
  } catch {
    // Never throws: see storeErrorReport.
  }
}

/** Open problems, for the admin sidebar. Zero when the count cannot be read. */
export async function countOpenErrors(): Promise<number> {
  try {
    const snap = await adminDb
      .collection(ERROR_REPORTS)
      .where("status", "==", "open")
      .count()
      .get();
    return snap.data().count;
  } catch {
    return 0;
  }
}
