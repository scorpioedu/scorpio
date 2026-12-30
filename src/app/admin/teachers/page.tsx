"use client";

import { RouteLoading } from "@/components/route-loading";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { ago } from "@/lib/admin/format";
import { AdminHeader, StatTile } from "@/components/admin/admin-shell";
import { Person } from "@/components/admin/user-parts";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface TeacherRow {
  uid: string;
  name: string;
  email: string;
  avatar: string | null;
  organizationId: string | null;
  networkName: string | null;
  isOwner: boolean;
  planId: string | null;
  pilotStatus: string | null;
  students: number;
  reached: "class" | "assigned" | "students" | "submissions" | null;
  classes: number;
  assignments: number;
  submissions: number;
  inviteLabel: string | null;
  signedUpAt: string | null;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
  hasAuthAccount: boolean;
  disabled: boolean;
}
interface IncompleteRow {
  uid: string;
  email: string;
  name: string;
  createdAt: string | null;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
}
interface TeachersData {
  teachers: TeacherRow[];
  incomplete: IncompleteRow[];
  funnel?: { teachers: number; reached: Record<NonNullable<TeacherRow["reached"]>, number> };
  generatedAt: string;
}
type Lookup =
  | {
      email: string;
      status: "no_account";
      invites: { code: string; isUsed: boolean; isPilot: boolean; expiresAt: string | null }[];
    }
  | {
      email: string;
      status: "no_profile";
      createdAt: string | null;
      lastSignInAt: string | null;
      lastActiveAt: string | null;
    }
  | { email: string; status: "no_network"; role: string; lastActiveAt: string | null }
  | {
      email: string;
      status: "teacher" | "other_role";
      role: string;
      networkName: string | null;
      planId: string;
      pilotStatus: string | null;
      lastActiveAt: string | null;
    };

const DAY = 24 * 60 * 60 * 1000;

/** Onboarding steps in order; a teacher's stage is the last one they have finished. */
const STEPS = [
  { key: "class", label: "Created a class", stage: "Has a class" },
  { key: "assigned", label: "Assigned work", stage: "Assigned work" },
  { key: "students", label: "Students joined", stage: "Students joined" },
  { key: "submissions", label: "Work turned in", stage: "Work turned in" },
] as const;

const isPast = (iso: string | null) => !!iso && Date.parse(iso) <= Date.now();
const withinDays = (iso: string | null, days: number) =>
  !!iso && Date.now() - Date.parse(iso) < days * DAY;

function PlanBadge({ planId, pilotStatus }: { planId: string | null; pilotStatus: string | null }) {
  if (!planId) return <span className="text-muted-foreground">—</span>;
  const pilot = planId === "pilot";
  const free = planId === "free";
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium",
        pilot
          ? "bg-violet-500/10 text-violet-600"
          : free
            ? "bg-muted text-muted-foreground"
            : "bg-emerald-500/10 text-emerald-600",
      )}
    >
      {pilot ? "Pilot" : free ? "Free" : "Paid"}
      {!pilot && pilotStatus === "converted" && " · ex-pilot"}
      {!pilot && pilotStatus === "ended" && " · pilot ended"}
    </span>
  );
}

export default function AdminTeachersPage() {
  const [data, setData] = useState<TeachersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [pilotsOnly, setPilotsOnly] = useState(false);
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch("/api/admin/teachers");
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not load teachers");
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load teachers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const runLookup = async () => {
    setLookup(null);
    setLookupError(null);
    try {
      const res = await authenticatedFetch(
        `/api/admin/teachers?${new URLSearchParams({ email: lookupEmail.trim() })}`,
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Lookup failed");
      setLookup(body);
    } catch (e) {
      setLookupError(e instanceof Error ? e.message : "Lookup failed");
    }
  };

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (data?.teachers ?? []).filter(
      (t) =>
        (!pilotsOnly || t.planId === "pilot" || t.pilotStatus) &&
        (!q ||
          t.name.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          t.networkName?.toLowerCase().includes(q)),
    );
  }, [data, filter, pilotsOnly]);

  const teachers = data?.teachers ?? [];
  const activeWeek = teachers.filter((t) => withinDays(t.lastActiveAt, 7)).length;
  const pilots = teachers.filter((t) => t.planId === "pilot").length;

  return (
    <>
      <AdminHeader
        title="Teachers"
        description="Everyone teaching on Scorpio, their network and plan, and when they were last in the app."
        actions={<RefreshButton loading={loading} failed={!!error} onClick={() => void load()} />}
      />

      {error && (
        <p role="alert" className="mb-6 text-sm text-destructive">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Teachers" value={data ? teachers.length : "—"} />
        <StatTile
          label="Active this week"
          value={data ? activeWeek : "—"}
          hint="from sign-in sessions"
        />
        <StatTile label="In a pilot" value={data ? pilots : "—"} href="/admin/pilots" />
        <StatTile
          label="Never finished signup"
          value={data ? data.incomplete.length : "—"}
          hint="signed in, no profile"
          tone={data && data.incomplete.length > 0 ? "warn" : undefined}
        />
      </div>

      {data?.funnel && (
        <section className="mt-8 space-y-3" aria-labelledby="activation-heading">
          <div>
            <h2 id="activation-heading" className="text-sm font-medium">
              Activation
            </h2>
            <p className="text-xs text-muted-foreground">
              How many teachers got through each onboarding step, counted in order. A teacher is
              activated once a student turns in work.
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[{ key: "signup", label: "Signed up" } as const, ...STEPS].map((step, i, all) => {
              const count =
                step.key === "signup" ? data.funnel!.teachers : data.funnel!.reached[step.key];
              const prevKey = i > 0 ? all[i - 1].key : null;
              const prev =
                prevKey === null
                  ? null
                  : prevKey === "signup"
                    ? data.funnel!.teachers
                    : data.funnel!.reached[prevKey];
              return (
                <li key={step.key} className="rounded-lg border border-border/60 bg-card p-3">
                  <div className="text-xs text-muted-foreground">{step.label}</div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">{count}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {prev === null
                      ? "all teachers"
                      : prev > 0
                        ? `${Math.round((count / prev) * 100)}% of previous step`
                        : "—"}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="mt-8 space-y-3 rounded-lg border border-border/60 bg-card p-4">
        <div>
          <h2 className="text-sm font-medium">Look up a person</h2>
          <p className="text-xs text-muted-foreground">
            Has this person signed in? Did they finish signup? Which network are they in?
          </p>
        </div>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void runLookup();
          }}
        >
          <Input
            type="email"
            value={lookupEmail}
            onChange={(e) => setLookupEmail(e.target.value)}
            placeholder="teacher@school.org"
            aria-label="Email to look up"
            className="h-11 sm:h-8 sm:w-80"
          />
          <Button
            size="sm"
            className="max-sm:h-11"
            type="submit"
            disabled={!lookupEmail.includes("@")}
          >
            Look up
          </Button>
        </form>
        {lookupError && <p className="text-sm text-destructive">{lookupError}</p>}
        {lookup && <LookupResult r={lookup} />}
      </section>

      <section className="mt-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">All teachers</h2>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground max-sm:min-h-11">
              <Checkbox checked={pilotsOnly} onCheckedChange={(on) => setPilotsOnly(on === true)} />
              Pilots only
            </label>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by name, email or network"
                aria-label="Filter teachers"
                className="h-11 pl-8 sm:h-8 sm:text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border/60 bg-card">
          <table aria-label="All teachers" className="w-full text-sm max-lg:block">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground max-lg:hidden">
              <tr>
                <th className="px-4 py-2 font-medium">Teacher</th>
                <th className="px-4 py-2 font-medium">Network</th>
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="px-4 py-2 font-medium">Stage</th>
                <th className="px-4 py-2 text-right font-medium">Students</th>
                <th className="px-4 py-2 font-medium">Signed up</th>
                <th className="px-4 py-2 font-medium">Last active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 max-lg:block">
              {rows.map((t) => (
                <tr
                  key={t.uid}
                  className="transition-colors hover:bg-muted/20 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2 max-lg:p-4"
                >
                  <td className="min-w-0 max-lg:basis-44 max-lg:grow lg:max-w-64 lg:px-4 lg:py-2">
                    <Person
                      user={t}
                      status={
                        !t.hasAuthAccount ? "no login account" : t.disabled ? "disabled" : undefined
                      }
                    />
                  </td>
                  <td className="max-lg:order-2 max-lg:basis-full max-lg:text-muted-foreground [overflow-wrap:anywhere] lg:px-4 lg:py-2">
                    {t.networkName ?? <span className="text-amber-600">No network</span>}
                    {t.isOwner && (
                      <span className="ml-1 text-xs text-muted-foreground">(owner)</span>
                    )}
                    {t.inviteLabel && (
                      <div className="text-xs text-muted-foreground">via {t.inviteLabel}</div>
                    )}
                  </td>
                  <td className="max-lg:order-1 lg:px-4 lg:py-2">
                    <PlanBadge planId={t.planId} pilotStatus={t.pilotStatus} />
                  </td>
                  <td
                    className="max-lg:order-3 max-lg:text-xs lg:px-4 lg:py-2"
                    title={`${t.classes} classes · ${t.assignments} assigned · ${t.students} students · ${t.submissions} turned in`}
                  >
                    {t.reached ? (
                      STEPS.find((s) => s.key === t.reached)!.stage
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">No class yet</span>
                    )}
                  </td>
                  <td className="text-right tabular-nums max-lg:order-3 max-lg:text-xs lg:px-4 lg:py-2">
                    {t.students}
                    <span className="lg:hidden"> {t.students === 1 ? "student" : "students"}</span>
                  </td>
                  <td className="text-muted-foreground max-lg:order-4 max-lg:text-xs lg:px-4 lg:py-2">
                    <span className="lg:hidden">Joined </span>
                    {ago(t.signedUpAt)}
                  </td>
                  <td
                    className="max-lg:order-4 max-lg:text-xs lg:px-4 lg:py-2"
                    title={
                      t.lastSignInAt
                        ? `Last sign-in ${new Date(t.lastSignInAt).toLocaleString()}`
                        : undefined
                    }
                  >
                    <span className="lg:hidden">Last active </span>
                    {ago(t.lastActiveAt)}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr className="max-lg:block">
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-muted-foreground max-lg:block"
                  >
                    {filter || pilotsOnly ? "No teacher matches." : "No teachers yet."}
                  </td>
                </tr>
              )}
              {loading && !data && (
                <tr className="max-lg:block">
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-muted-foreground max-lg:block"
                  >
                    <RouteLoading layout="rows" label="Loading teachers…" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {data && data.incomplete.length > 0 && (
        <section className="mt-10 space-y-3">
          <div>
            <h2 className="text-sm font-medium">Signed in but never finished signup</h2>
            <p className="text-xs text-muted-foreground">
              These accounts exist in Firebase Auth with no Scorpio profile, usually because they
              had no invite or class code.
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border/60 bg-card">
            <table aria-label="Incomplete signups" className="w-full text-sm max-lg:block">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground max-lg:hidden">
                <tr>
                  <th className="px-4 py-2 font-medium">Account</th>
                  <th className="px-4 py-2 font-medium">Created</th>
                  <th className="px-4 py-2 font-medium">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 max-lg:block">
                {data.incomplete.map((a) => (
                  <tr
                    key={a.uid}
                    className="transition-colors hover:bg-muted/20 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2 max-lg:p-4"
                  >
                    <td className="max-lg:basis-full [overflow-wrap:anywhere] lg:px-4 lg:py-2">
                      <div className="font-medium">{a.name || a.email || a.uid}</div>
                      {a.name && <div className="text-xs text-muted-foreground">{a.email}</div>}
                    </td>
                    <td className="text-muted-foreground max-lg:text-xs lg:px-4 lg:py-2">
                      <span className="lg:hidden">Created </span>
                      {ago(a.createdAt)}
                    </td>
                    <td className="max-lg:text-xs lg:px-4 lg:py-2">
                      <span className="lg:hidden">Last active </span>
                      {ago(a.lastActiveAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {data && (
        <p className="mt-6 text-xs text-muted-foreground">
          Last active comes from Firebase Auth session refreshes. Updated{" "}
          {new Date(data.generatedAt).toLocaleTimeString()}.
        </p>
      )}
    </>
  );
}

function LookupResult({ r }: { r: Lookup }) {
  const box = "rounded-md bg-muted/40 px-3 py-2 text-sm";
  switch (r.status) {
    case "no_account":
      return (
        <div className={box}>
          <p>
            <strong>{r.email}</strong> has never signed in to Scorpio.
          </p>
          {r.invites.length > 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Invites sent to this email:{" "}
              {r.invites
                .map(
                  (i) =>
                    `${i.code}${i.isPilot ? " (pilot)" : ""}${i.isUsed ? ", used" : isPast(i.expiresAt) ? ", expired" : ", unused"}`,
                )
                .join("; ")}
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              No invite code has been sent to this email. Create a pilot invite under Pilots.
            </p>
          )}
        </div>
      );
    case "no_profile":
      return (
        <div className={box}>
          <p>
            <strong>{r.email}</strong> signed in ({ago(r.lastActiveAt)}) but never finished signup,
            so they have no profile or network.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Send them an invite link (a pilot invite, if they&apos;re a pilot teacher).
          </p>
        </div>
      );
    case "no_network":
      return (
        <div className={box}>
          <strong>{r.email}</strong> is a {r.role} with no network. Last active{" "}
          {ago(r.lastActiveAt)}.
        </div>
      );
    default:
      return (
        <div className={box}>
          <strong>{r.email}</strong> is a {r.role} in{" "}
          <strong>{r.networkName ?? "an unnamed network"}</strong>{" "}
          <PlanBadge planId={r.planId} pilotStatus={r.pilotStatus} />. Last active{" "}
          {ago(r.lastActiveAt)}.
        </div>
      );
  }
}
