import { NextRequest } from "next/server";
import { MAX_ERROR_REPORT_BYTES, allowErrorReport, cleanReport } from "@/lib/error-reports";
import { storeErrorReport } from "@/lib/error-reports-server";

// Receives errors the browser caught (src/lib/report-client-error.ts). No sign-in is needed because
// pages can break before sign-in; nothing identifying is stored (see `scrub`).
// Always answers 204 so callers learn nothing about validation.
export async function POST(req: NextRequest) {
  const done = new Response(null, { status: 204 });
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_ERROR_REPORT_BYTES) return done;
  // Only this site's own pages report here.
  const origin = req.headers.get("origin");
  if (origin && URL.canParse(origin) && new URL(origin).host !== req.nextUrl.host) return done;
  if (!allowErrorReport("client")) return done;
  try {
    const text = await req.text();
    if (text.length > MAX_ERROR_REPORT_BYTES) return done;
    const report = cleanReport(JSON.parse(text), "client", req.headers.get("user-agent") ?? "");
    if (report) await storeErrorReport(report);
  } catch {
    // Malformed JSON from a client: drop silently.
  }
  return done;
}
