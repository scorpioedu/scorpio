const DAY = 24 * 60 * 60 * 1000;

/** "3h ago", "5d ago", or a date for anything older than a month. */
export function ago(iso: string | null) {
  if (!iso) return "never";
  const ms = Date.now() - Date.parse(iso);
  if (ms < 60 * 60 * 1000) return `${Math.max(1, Math.round(ms / 60000))}m ago`;
  if (ms < DAY) return `${Math.round(ms / 3600000)}h ago`;
  if (ms < 30 * DAY) return `${Math.round(ms / DAY)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
