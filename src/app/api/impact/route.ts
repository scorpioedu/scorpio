import { AggregateField } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";

import { adminDb } from "@/lib/firebase-admin";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * Public totals for the sustainability page: how many AI requests Scorpio has answered and how many
 * tokens they used, across everyone. Counts only; no person, class or school can be told apart.
 *
 * One row is written to usage_analytics for every settled AI request (functions/src/metering.ts).
 * The totals come from one aggregate query, kept in memory for a day and cached at the edge, so a
 * busy page costs almost nothing. If the query fails the page simply shows no totals.
 */
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

interface Totals {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  asOf: string;
}

let cached: { at: number; totals: Totals } | null = null;

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "impact");
  if (limited) return limited;

  if (!cached || Date.now() - cached.at > DAY_MS) {
    try {
      const snap = await adminDb
        .collection("usage_analytics")
        .aggregate({
          requests: AggregateField.count(),
          inputTokens: AggregateField.sum("inputTokens"),
          outputTokens: AggregateField.sum("outputTokens"),
        })
        .get();
      const data = snap.data();
      cached = {
        at: Date.now(),
        totals: {
          requests: Number(data.requests) || 0,
          inputTokens: Number(data.inputTokens) || 0,
          outputTokens: Number(data.outputTokens) || 0,
          asOf: new Date().toISOString(),
        },
      };
    } catch (error) {
      console.error("[impact] totals query failed", error);
      if (!cached) return NextResponse.json({ error: "Totals unavailable" }, { status: 503 });
    }
  }

  return NextResponse.json(cached.totals, {
    headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
