import { useEffect, useState } from "react";
import { collection, query, where, limit, orderBy, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface UsageEntry {
  id: string;
  type: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  timestamp: Date;
}

type UsageResult =
  { status: "loading" } | { status: "error" } | { status: "ready"; entries: UsageEntry[] };

export function useUsageEntries(organizationId: string): UsageResult {
  const [result, setResult] = useState<UsageResult>({ status: "loading" });
  useEffect(() => {
    const q = query(
      collection(db, "usage_analytics"),
      where("organizationId", "==", organizationId),
      orderBy("timestamp", "desc"),
      limit(250),
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const entries = snapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            timestamp: data.timestamp?.toDate() || new Date(),
          };
        }) as UsageEntry[];
        setResult({ status: "ready", entries });
      },
      (err) => {
        console.error("Usage analytics subscription failed", err.code);
        setResult({ status: "error" });
      },
    );
  }, [organizationId]);
  return result;
}
