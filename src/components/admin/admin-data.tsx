"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { DirectoryUser } from "@/lib/admin/directory";
import type { UserSummary } from "@/lib/admin/summaries";
import type { TicketSummary } from "@/lib/support/tickets";

export interface AdminOverview {
  users: UserSummary;
  pendingAccessRequests: number;
  tickets: TicketSummary;
  openErrors?: number;
  generatedAt: string;
}

export interface AdminUsers {
  users: DirectoryUser[];
  generatedAt: string;
}

interface AdminResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

function useAdminResource<T>(url: string, what: string): AdminResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(url);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not load ${what}`);
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not load ${what}`);
    } finally {
      setLoading(false);
    }
  }, [url, what]);

  useEffect(() => {
    // Initial load; the setState calls happen after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return { data, loading, error, reload: () => void load() };
}

function makeContext<T>() {
  return createContext<AdminResource<T> | null>(null);
}

const OverviewContext = makeContext<AdminOverview>();
const UsersContext = makeContext<AdminUsers>();

function useRequired<T>(context: React.Context<AdminResource<T> | null>): AdminResource<T> {
  const value = useContext(context);
  if (!value) throw new Error("Admin data used outside its provider");
  return value;
}

/** Shared by the Overview page and the sidebar's waiting counts, so it is only fetched once. */
export function AdminOverviewProvider({ children }: { children: ReactNode }) {
  const value = useAdminResource<AdminOverview>("/api/admin/overview", "overview");
  return <OverviewContext.Provider value={value}>{children}</OverviewContext.Provider>;
}

/** Shared by Recent and All users, so moving between them is instant. */
export function AdminUsersProvider({ children }: { children: ReactNode }) {
  const value = useAdminResource<AdminUsers>("/api/admin/users", "users");
  return <UsersContext.Provider value={value}>{children}</UsersContext.Provider>;
}

export const useAdminOverview = () => useRequired(OverviewContext);
export const useAdminUsers = () => useRequired(UsersContext);
