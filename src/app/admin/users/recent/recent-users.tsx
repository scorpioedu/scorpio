"use client";

import { RouteLoading } from "@/components/route-loading";
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAdminUsers } from "@/components/admin/admin-data";
import { AdminHeader, ADMIN_PANEL, StatTile } from "@/components/admin/admin-shell";
import {
  belongsTo,
  LoadError,
  Person,
  RefreshButton,
  RoleBadges,
  RoleTabs,
  Segmented,
  When,
} from "@/components/admin/user-parts";
import { countSince, filterUsers, groupRecent, type RoleFilter } from "@/lib/admin/directory";

export function RecentUsers() {
  const { data, loading, error, reload } = useAdminUsers();
  const router = useRouter();
  const pathname = usePathname();
  const view = useSearchParams().get("by") === "active" ? "active" : "joined";
  const by = view === "active" ? "lastActiveAt" : "joinedAt";
  const [role, setRole] = useState<RoleFilter>("everyone");

  const users = useMemo(() => data?.users ?? [], [data]);
  // The role counts describe the people listed here (the last 30 days), not every account.
  const recent = useMemo(() => groupRecent(users, by).flatMap((g) => g.users), [users, by]);
  const groups = useMemo(() => groupRecent(filterUsers(recent, role), by), [recent, role, by]);
  // Like Overview, the tiles count people with a profile; unfinished sign-ups are added as a hint.
  const tile = (key: "joinedAt" | "lastActiveAt", days: number) => {
    const all = countSince(users, key, days);
    const unfinished = countSince(filterUsers(users, "incomplete"), key, days);
    return {
      value: data ? (all - unfinished).toLocaleString() : "—",
      hint: unfinished > 0 ? `+${unfinished.toLocaleString()} unfinished sign-ups` : " ",
    };
  };

  return (
    <>
      <AdminHeader
        title="Recent users"
        description="Who just joined Scorpio, and who has been using it, over the last 30 days."
        actions={<RefreshButton loading={loading} failed={!!error} onClick={reload} />}
      />
      <LoadError error={error} onRetry={reload} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Joined in 24 hours" {...tile("joinedAt", 1)} />
        <StatTile label="Joined in 7 days" {...tile("joinedAt", 7)} />
        <StatTile label="Joined in 30 days" {...tile("joinedAt", 30)} />
        <StatTile label="Active in 7 days" {...tile("lastActiveAt", 7)} />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Show"
          value={view}
          options={[
            { value: "joined", label: "Newest" },
            { value: "active", label: "Last active" },
          ]}
          onChange={(v) =>
            router.replace(v === "active" ? `${pathname}?by=active` : pathname, { scroll: false })
          }
        />
        <RoleTabs users={recent} value={role} onChange={setRole} />
      </div>

      <div className="mt-5 space-y-6">
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">
              {g.label}
              <span className="text-xs tabular-nums text-muted-foreground">{g.users.length}</span>
            </h2>
            <ul className={`${ADMIN_PANEL} divide-y divide-border/60 overflow-hidden`}>
              {g.users.map((u) => (
                <li
                  key={u.uid}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-sm transition-colors hover:bg-muted/40 lg:flex-nowrap lg:py-2.5"
                >
                  <div className="min-w-0 flex-1 max-lg:basis-44">
                    <Person user={u} />
                  </div>
                  <div className="min-w-0 flex-1 text-muted-foreground max-lg:order-last max-lg:basis-full max-lg:[overflow-wrap:anywhere] lg:truncate">
                    {belongsTo(u)}
                  </div>
                  <div className="max-w-full lg:w-32">
                    <RoleBadges user={u} />
                  </div>
                  <div className="text-right max-lg:text-xs lg:w-20">
                    <span className="lg:hidden">
                      {view === "active" ? "Last active " : "Joined "}
                    </span>
                    <When iso={u[by]} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {loading && !data && !error && <RouteLoading layout="list" label="Loading recent users…" />}
        {!loading && groups.length === 0 && !error && (
          <p className={`${ADMIN_PANEL} px-4 py-10 text-center text-sm text-muted-foreground`}>
            Nobody in the last 30 days.
          </p>
        )}
      </div>
    </>
  );
}
