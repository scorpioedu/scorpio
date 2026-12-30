"use client";

import { UserAvatar } from "@/components/user-avatar";
import { ago } from "@/lib/admin/format";
import type { DirectoryRole, DirectoryUser, RoleFilter } from "@/lib/admin/directory";
import { RefreshButton as AnimatedRefreshButton } from "@/components/ui/refresh-button";
import { cn } from "@/lib/utils";

const HOUR = 60 * 60 * 1000;

const ROLE: Record<DirectoryRole, { label: string; badge: string }> = {
  teacher: {
    label: "Teacher",
    badge: "bg-primary/10 text-primary dark:text-accent-foreground",
  },
  student: {
    label: "Student",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  incomplete: {
    label: "No profile",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  other: {
    label: "Other",
    badge: "bg-muted text-muted-foreground",
  },
};

const isActiveNow = (iso: string | null) => !!iso && Date.now() - Date.parse(iso) < HOUR;

/** Avatar (with a green dot if active in the last hour), name and email. */
export function Person({
  user,
  status,
}: {
  user: Pick<DirectoryUser, "uid" | "avatar" | "name" | "email" | "lastActiveAt">;
  status?: string;
}) {
  const activeNow = isActiveNow(user.lastActiveAt);
  const details = [user.name && user.email, status].filter(Boolean).join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="relative shrink-0">
        <UserAvatar
          avatar={user.avatar}
          uid={user.uid}
          name={user.name}
          email={user.email}
          fallback={user.uid}
          className="rounded-xl"
        />
        {activeNow && (
          <span
            title="Active in the last hour"
            className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-background"
          >
            <span className="sr-only">Active in the last hour</span>
          </span>
        )}
      </span>
      <div className="min-w-0">
        <div className="truncate font-medium">{user.name || user.email || "(no name)"}</div>
        {details && <div className="truncate text-xs text-muted-foreground">{details}</div>}
      </div>
    </div>
  );
}

export function RoleBadges({ user }: { user: DirectoryUser }) {
  const pill = "whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={cn(pill, ROLE[user.role].badge)}>{ROLE[user.role].label}</span>
      {user.isAdmin && <span className={cn(pill, "bg-foreground text-background")}>Admin</span>}
      {user.disabled && (
        <span className={cn(pill, "bg-destructive/10 text-destructive")}>Disabled</span>
      )}
    </span>
  );
}

/** Where someone belongs: their network, and for students the teacher they are with. */
export function belongsTo(user: DirectoryUser): string {
  const place = [user.networkName, user.teacherName && `with ${user.teacherName}`].filter(Boolean);
  if (place.length > 0) return place.join(" · ");
  if (user.role === "incomplete") return "Never finished signup";
  return user.role === "student" ? "Studying on their own" : "No network";
}

export function When({ iso }: { iso: string | null }) {
  return (
    <span
      className="whitespace-nowrap text-muted-foreground"
      title={iso ? new Date(iso).toLocaleString() : undefined}
    >
      {ago(iso)}
    </span>
  );
}

/** A row of pill buttons, one of which is on. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full flex-wrap gap-1 rounded-2xl border border-border/60 bg-card p-1 sm:rounded-full"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11 max-md:flex-auto",
            value === o.value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {o.label}
          {o.count != null && <span className="ml-1.5 tabular-nums opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "everyone", label: "Everyone" },
  { value: "teacher", label: "Teachers" },
  { value: "student", label: "Students" },
  { value: "incomplete", label: "No profile" },
  { value: "other", label: "Other" },
];

export const isRoleFilter = (v: string | null): v is RoleFilter =>
  ROLE_FILTERS.some((r) => r.value === v);

/** Role filter with counts. Roles nobody has are left out, unless that one is selected. */
export function RoleTabs({
  users,
  value,
  onChange,
}: {
  users: DirectoryUser[];
  value: RoleFilter;
  onChange: (value: RoleFilter) => void;
}) {
  const options = ROLE_FILTERS.map((r) => ({
    ...r,
    count: r.value === "everyone" ? users.length : users.filter((u) => u.role === r.value).length,
  })).filter((r) => r.value === "everyone" || r.value === value || r.count > 0);
  return <Segmented label="Role" value={value} options={options} onChange={onChange} />;
}

/** The admin pages' Refresh, which says Updated once a refresh it started has worked. */
export function RefreshButton({
  loading,
  failed,
  onClick,
}: {
  loading: boolean;
  failed?: boolean;
  onClick: () => void;
}) {
  return <AnimatedRefreshButton loading={loading} failed={failed} onClick={onClick} />;
}

export function LoadError({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return null;
  return (
    <p role="alert" className="mb-6 text-sm text-destructive">
      {error}{" "}
      <button type="button" className="underline" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}
