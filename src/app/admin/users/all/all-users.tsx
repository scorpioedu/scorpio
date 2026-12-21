"use client";

import { RouteLoading } from "@/components/route-loading";
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useAdminUsers } from "@/components/admin/admin-data";
import { AdminHeader, ADMIN_PANEL } from "@/components/admin/admin-shell";
import {
  belongsTo,
  isRoleFilter,
  LoadError,
  Person,
  RefreshButton,
  RoleBadges,
  RoleTabs,
  When,
} from "@/components/admin/user-parts";
import { filterUsers, sortUsers, type SortKey } from "@/lib/admin/directory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAGE = 50;

export function AllUsers() {
  const { data, loading, error, reload } = useAdminUsers();
  const router = useRouter();
  const pathname = usePathname();
  const param = useSearchParams().get("role");
  const role = isRoleFilter(param) ? param : "everyone";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; reversed: boolean }>({
    key: "joinedAt",
    reversed: false,
  });
  const [shown, setShown] = useState(PAGE);

  const users = useMemo(() => data?.users ?? [], [data]);
  const found = useMemo(() => filterUsers(users, "everyone", query), [users, query]);
  const rows = useMemo(
    () => sortUsers(filterUsers(found, role), sort.key, sort.reversed),
    [found, role, sort],
  );

  const header = (key: SortKey, label: string) => {
    const on = sort.key === key;
    const ascending = (key === "name") !== sort.reversed;
    const Arrow = ascending ? ArrowUp : ArrowDown;
    return (
      <th
        className="px-4 py-2 font-medium"
        aria-sort={on ? (ascending ? "ascending" : "descending") : undefined}
      >
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded hover:text-foreground"
          onClick={() => {
            setSort({ key, reversed: on ? !sort.reversed : false });
            setShown(PAGE);
          }}
        >
          {label}
          {on && <Arrow className="size-3" aria-hidden="true" />}
        </button>
      </th>
    );
  };

  return (
    <>
      <AdminHeader
        title="All users"
        description="Everyone with a Scorpio account: teachers, students, and people who never finished signing up."
        actions={<RefreshButton loading={loading} failed={!!error} onClick={reload} />}
      />
      <LoadError error={error} onRetry={reload} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <RoleTabs
          users={found}
          value={role}
          onChange={(r) => {
            setShown(PAGE);
            router.replace(r === "everyone" ? pathname : `${pathname}?role=${r}`, {
              scroll: false,
            });
          }}
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Name, email, network or teacher"
            aria-label="Search users"
            className="h-9 bg-card pl-9 text-sm"
          />
        </div>
      </div>

      <div className={`${ADMIN_PANEL} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              {header("name", "Person")}
              <th className="px-4 py-2 font-medium">Role</th>
              <th className="px-4 py-2 font-medium">Belongs to</th>
              {header("joinedAt", "Joined")}
              {header("lastActiveAt", "Last active")}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.slice(0, shown).map((u) => (
              <tr key={u.uid} className="transition-colors hover:bg-muted/40">
                <td className="max-w-72 px-4 py-2.5">
                  <Person user={u} />
                </td>
                <td className="px-4 py-2.5">
                  <RoleBadges user={u} />
                </td>
                <td className="max-w-64 truncate px-4 py-2.5 text-muted-foreground">
                  {belongsTo(u)}
                </td>
                <td className="px-4 py-2.5">
                  <When iso={u.joinedAt} />
                </td>
                <td className="px-4 py-2.5">
                  <When iso={u.lastActiveAt} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  {loading && !data ? (
                    <RouteLoading layout="rows" label="Loading users…" />
                  ) : (
                    "Nobody matches."
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Showing {Math.min(shown, rows.length).toLocaleString()} of{" "}
            {rows.length.toLocaleString()}. Updated{" "}
            {new Date(data.generatedAt).toLocaleTimeString()}.
          </span>
          {rows.length > shown && (
            <Button variant="outline" size="sm" onClick={() => setShown(shown + PAGE)}>
              Show {Math.min(PAGE, rows.length - shown)} more
            </Button>
          )}
        </div>
      )}
    </>
  );
}
