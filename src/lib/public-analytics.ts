import type { BeforeSendEvent } from "@vercel/analytics";
import { warmUpIntent } from "@/lib/warm-up-intent";

// Exact paths only. New pages, auth, access requests, shared links, joins and portals
// stay out by default. Dynamic lesson pages supply a catalog href after server validation.
const publicPages = new Set([
  "/",
  "/features",
  "/pricing",
  "/demos",
  "/demos/teacher",
  "/demos/sticky-banner",
  "/ai",
  "/about",
  "/contact",
  "/research",
  "/sustainability",
  "/schools",
  "/privacy",
  "/terms",
  "/lessons",
  "/teachers/resources",
]);

export function publicAnalyticsPath(path: string, lessonHref?: string): boolean {
  if (lessonHref !== undefined)
    return path === lessonHref && /^\/lessons\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(path);
  if (publicPages.has(path)) return true;
  const resource = /^\/teachers\/resources\/([^/]+)$/.exec(path);
  return !!resource && !!warmUpIntent(resource[1]);
}

// The analytics script can append document.referrer separately from beforeSend.
// Only allow an empty referrer or an HTTP(S) origin with no other components.
export function safeAnalyticsReferrer(referrer: string): boolean {
  if (!referrer) return true;
  try {
    const url = new URL(referrer);
    return ["https:", "http:"].includes(url.protocol) && referrer === url.origin + "/";
  } catch {
    return false;
  }
}

export function publicPageView(event: BeforeSendEvent, path: string, current: Location) {
  // Recheck the browser location at send time. A queued pageview can outlive its page.
  if (event.type !== "pageview" || current.pathname !== path) return null;
  try {
    const url = new URL(event.url);
    if (url.origin !== current.origin || url.pathname !== path) return null;
    return { type: "pageview" as const, url: current.origin + path };
  } catch {
    return null;
  }
}
