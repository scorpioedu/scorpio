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
const SORT_LABELS = {
  name: "Person",
  joinedAt: "Joined",
  lastActiveAt: "Last active",
} satisfies Record<SortKey, string>;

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

  const sortBy = (key: SortKey) => {
    setSort({ key, reversed: sort.key === key ? !sort.reversed : false });
    setShown(PAGE);
  };
  const header = (key: SortKey) => {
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
          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => sortBy(key)}
        >
          {SORT_LABELS[key]}
          {on && <Arrow className="size-3" aria-hidden="true" />}
        </button>
      </th>
    );
  };

  const ascending = (sort.key === "name") !== sort.reversed;
  const SortIcon = ascending ? ArrowUp : ArrowDown;
  return (
    <>
      <AdminHeader
        title="All users"
        description="Find teachers, students and people who haven’t finished signing up."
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
            className="h-11 bg-card pl-9 text-base sm:h-9 sm:text-sm"
          />
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2 lg:hidden">
        <label htmlFor="directory-sort" className="text-sm text-muted-foreground">
          Sort by
        </label>
        <select
          id="directory-sort"
          className="h-11 min-w-0 flex-1 rounded-full border bg-card px-3 text-base focus-visible:ring-2 focus-visible:ring-ring"
          value={sort.key}
          onChange={(event) => sortBy(event.currentTarget.value as SortKey)}
        >
          {Object.entries(SORT_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={ascending ? "Sort descending" : "Sort ascending"}
          onClick={() => sortBy(sort.key)}
        >
          <SortIcon />
        </Button>
      </div>

      <div className={`${ADMIN_PANEL} overflow-x-auto`}>
        <table aria-label="All users" className="w-full text-sm max-lg:block">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground max-lg:hidden">
            <tr>
              {header("name")}
              <th className="px-4 py-2 font-medium">Role</th>
              <th className="px-4 py-2 font-medium">Belongs to</th>
              {header("joinedAt")}
              {header("lastActiveAt")}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60 max-lg:block">
            {rows.slice(0, shown).map((u) => (
              <tr
                key={u.uid}
                className="transition-colors hover:bg-muted/40 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2 max-lg:p-4"
              >
                <td className="min-w-0 max-lg:basis-44 max-lg:grow lg:max-w-72 lg:px-4 lg:py-2.5">
                  <Person user={u} />
                </td>
                <td className="lg:px-4 lg:py-2.5">
                  <RoleBadges user={u} />
                </td>
                <td className="text-muted-foreground max-lg:basis-full max-lg:[overflow-wrap:anywhere] lg:max-w-64 lg:truncate lg:px-4 lg:py-2.5">
                  {belongsTo(u)}
                </td>
                <td className="max-lg:text-xs lg:px-4 lg:py-2.5">
                  <span className="lg:hidden">Joined </span>
                  <When iso={u.joinedAt} />
                </td>
                <td className="max-lg:text-xs lg:px-4 lg:py-2.5">
                  <span className="lg:hidden">Last active </span>
                  <When iso={u.lastActiveAt} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr className="max-lg:block">
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-muted-foreground max-lg:block"
                >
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
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              onClick={() => setShown(shown + PAGE)}
            >
              Show {Math.min(PAGE, rows.length - shown)} more
            </Button>
          )}
        </div>
      )}
    </>
  );
}
