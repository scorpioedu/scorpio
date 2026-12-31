"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { warmUpIntent, warmUpPath } from "@/lib/warm-up-intent";

/** Keep the teacher's selection while they explore the unrelated sample classroom. */
export function WarmUpLink() {
  const intent = warmUpIntent(useSearchParams().get("warmUp"));
  if (!intent) return null;
  return (
    <Link
      href={warmUpPath("/request-access", intent.slug)}
      className="text-sm font-medium text-primary underline-offset-4 hover:underline"
    >
      Request access for set {intent.setKey}
    </Link>
  );
}
