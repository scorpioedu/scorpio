export type NotificationKind =
  | "assignment_created"
  | "assignment_due"
  | "submission_ready"
  | "submission_graded"
  | "class_joined"
  | "support_reply"
  | "department"
  | "billing"
  | "weekly_digest"
  | "whats_new";

export interface NotificationBodyItem {
  text: string;
  href?: string;
  linkLabel?: string;
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  detail?: string;
  body?: string;
  items?: NotificationBodyItem[];
  quote?: string;
  href?: string;
  createdAt: number;
  readAt?: number | null;
}

/** Compact relative timestamp for notification rows (`Just now`, `12m`, `3h`, `2d`, or `Dec 14`). */
export function formatNotificationTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(timestampMs);
}
