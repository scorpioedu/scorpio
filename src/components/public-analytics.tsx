"use client";

import { inject, pageview } from "@vercel/analytics";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { publicAnalyticsPath, publicPageView, safeAnalyticsReferrer } from "@/lib/public-analytics";

function safeDocument() {
  if (!safeAnalyticsReferrer(document.referrer)) return false;
  // The SDK can attach previously saved identity traits after beforeSend.
  // Skip that document without reading or changing any stored identity values.
  try {
    return !("__va_attribution" in window.localStorage);
  } catch {
    return false;
  }
}

export function PublicAnalytics({ lessonHref }: { lessonHref?: string }) {
  const path = usePathname();
  const lastView = useRef<string | null>(null);
  useEffect(() => {
    if (!publicAnalyticsPath(path, lessonHref) || location.pathname !== path || !safeDocument()) {
      lastView.current = null;
      return;
    }
    // Strict Mode replays mount effects. Leaving the page resets this guard so
    // a real return from an excluded page still counts as a visit.
    if (lastView.current === path) return;
    lastView.current = path;

    // Use the SDK's manual mode. Automatic history tracking would survive client
    // navigation into a portal. Both route and path must be free of URL parameters.
    inject(
      {
        framework: "next",
        basePath: process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH,
        scriptSrc:
          process.env.NODE_ENV === "development" ? "/_vercel/insights/script.js" : undefined,
        disableAutoTrack: true,
        beforeSend: (event) => (safeDocument() ? publicPageView(event, path, location) : null),
      },
      process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG,
    );
    pageview({ path, route: path });
  }, [path, lessonHref]);
  return null;
}
