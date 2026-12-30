"use client";

import { TeacherPageHeader } from "@/components/teacher/workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/firebase";
import { collection, doc, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { ArrowRight, ChevronDown, Loader2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ChevronLeftIcon as AnimatedChevronLeft } from "@animateicons/react/lucide/chevron-left-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { creditAmount } from "@/lib/public-pricing";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Organization } from "@/lib/types";
import { errorMessage } from "@/lib/error-utils";
import { activeProviderInfo, estimateHintsFor } from "@/lib/ai/provider-info";
import {
  FREE_MONTHLY_CENTS,
  MAX_DEPOSIT_CENTS,
  MIN_DEPOSIT_CENTS,
  depositCreditCents,
  summarizeBalance,
} from "../../../../../functions/src/budget-policy";

const aiProvider = activeProviderInfo();

interface LedgerEntry {
  id: string;
  kind: string;
  bucket: string;
  cents: number;
  reason: string;
  createdAt: Date | null;
}

const PRESET_AMOUNTS_CENTS = [500, 1000, 2500, 5000];
const minimum = creditAmount(MIN_DEPOSIT_CENTS);
const maximum = creditAmount(MAX_DEPOSIT_CENTS);

const KIND_LABELS: Record<string, string> = {
  deposit: "Deposit",
  refund: "Refund",
  invoice: "Invoice",
  referral: "Referral",
  welcome: "Welcome",
  migration: "Moved from plan",
  admin: "Adjustment",
  expire: "Expired",
};

const dollars = (cents: number) => `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const signedDollars = (cents: number) =>
  `${cents < 0 ? "-" : "+"}$${(Math.abs(cents) / 100).toFixed(2)}`;
const formatDate = (d: Date | number) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function toDate(value: unknown): Date | null {
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  if (!value) return null;
  if (value instanceof Date) return value;
  const v = value as { toDate?: () => Date };
  return typeof v.toDate === "function" ? v.toDate() : null;
}

export default function BillingPage() {
  const { user, profile, loading } = useAuth();
  const organizationId = profile?.organizationId;
  return (
    <div className="@container mx-auto max-w-5xl">
      <TeacherPageHeader
        title="Billing"
        leading={
          <Button variant="ghost" size="icon" asChild>
            <Link
              href="/teacher/network"
              aria-label="Back to Department"
              title="Back to Department"
            >
              <ClickIcon icon={AnimatedChevronLeft} />
            </Link>
          </Button>
        }
      />
      {loading ? (
        <BillingSkeleton />
      ) : user && organizationId ? (
        <DepartmentBilling
          key={`${user.uid}:${organizationId}`}
          userId={user.uid}
          organizationId={organizationId}
          schoolAdmin={(profile.role as string) === "school_admin"}
        />
      ) : (
        <MissingDepartment />
      )}
    </div>
  );
}

function DepartmentBilling({
  userId,
  organizationId,
  schoolAdmin,
}: {
  userId: string;
  organizationId: string;
  schoolAdmin: boolean;
}) {
  const [organization, setOrganization] = useState<Organization | null>();
  const [ledger, setLedger] = useState<LedgerEntry[] | null>();
  const [failed, setFailed] = useState(false);
  const [checkingOut, setCheckingOut] = useState<number | null>(null);
  const owner = userId === organization?.ownerId;
  const canDeposit = owner || schoolAdmin;

  // Live balance and history, so the page updates when the payment webhook lands.
  useEffect(() => {
    const unsubOrg = onSnapshot(
      doc(db, "organizations", organizationId),
      (snap) => {
        setOrganization(snap.exists() ? ({ id: snap.id, ...snap.data() } as Organization) : null);
      },
      (e) => {
        console.error(e);
        setFailed(true);
      },
    );
    const unsubLedger = onSnapshot(
      query(
        collection(db, "organizations", organizationId, "credit_ledger"),
        orderBy("createdAt", "desc"),
        limit(25),
      ),
      (snap) => {
        setLedger(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              kind: String(data.kind ?? ""),
              bucket: String(data.bucket ?? ""),
              cents: typeof data.cents === "number" ? data.cents : 0,
              reason: String(data.reason ?? ""),
              createdAt: toDate(data.createdAt),
            };
          }),
        );
      },
      (e) => {
        console.error("credit_ledger", e);
        setLedger(null);
      },
    );
    return () => {
      unsubOrg();
      unsubLedger();
    };
  }, [organizationId]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("success") === "true") {
        toast.success("Payment received. Your balance updates in a few seconds.");
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch {
      // Ignore
    }
  }, []);

  const handleDeposit = async (amountCents: number) => {
    if (!organization || !canDeposit || checkingOut !== null) return;
    if (
      !Number.isInteger(amountCents) ||
      amountCents < MIN_DEPOSIT_CENTS ||
      amountCents > MAX_DEPOSIT_CENTS
    ) {
      toast.error(
        `Enter an amount between ${dollars(MIN_DEPOSIT_CENTS)} and ${dollars(MAX_DEPOSIT_CENTS)}.`,
      );
      return;
    }
    setCheckingOut(amountCents);
    try {
      const response = await authenticatedFetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          organizationId: organization.id,
          amountCents,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.message || data.error || "Failed to start checkout.");
      }
      if (data.url) {
        window.location.assign(data.url);
        return;
      }
      throw new Error("No checkout URL returned.");
    } catch (e: unknown) {
      console.error(e);
      toast.error(errorMessage(e) || "Failed to start checkout.");
      setCheckingOut(null);
    }
  };

  if (failed)
    return (
      <div className="space-y-3 py-12 text-center" role="alert">
        <p>We couldn’t load your department’s credit balance.</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    );
  if (organization === undefined) return <BillingSkeleton />;
  if (!organization) return <MissingDepartment />;

  return (
    <div className="space-y-7 pt-4 text-sm @3xl:space-y-9 @3xl:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        <h2 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere @2xl:text-2xl">
          {organization.name}
        </h2>
        <Link
          href="/teacher/network/investment"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
        >
          Estimate AI costs <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="grid min-w-0 gap-7 @3xl:grid-cols-[1.2fr_1fr] @3xl:gap-10">
        <Balance organization={organization} owner={owner} />
        <TopUp canDeposit={canDeposit} busy={checkingOut !== null} onDeposit={handleDeposit} />
      </div>

      <CreditHistory ledger={ledger} />
      <details className="group border-y">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium hover:text-primary [&::-webkit-details-marker]:hidden">
          How AI credit works
          <ChevronDown className="size-4 text-muted-foreground motion-safe:transition-transform group-open:rotate-180" />
        </summary>
        <div className="max-w-prose space-y-3 pb-6 leading-relaxed text-muted-foreground">
          <p>
            Teaching tools are free. Raise and AI grading use shared department credit at{" "}
            {aiProvider.company}&apos;s rates. The cost of each request depends on its length.
          </p>
          <p>
            Each month, Scorpio uses the department’s {creditAmount(FREE_MONTHLY_CENTS)} free credit
            first, then bonus credit, then paid credit. Free credit resets on the first of the month
            at midnight UTC and does not roll over.
          </p>
          <p>
            Bonus credit expires a year after the last grant. Paid credit never expires. Reply to
            any Scorpio email to request a refund of unused paid credit.
          </p>
        </div>
      </details>
    </div>
  );
}

function Balance({ organization, owner }: { organization: Organization; owner: boolean }) {
  const balance = summarizeBalance(organization);
  const { availableCents, monthlyCapCents, monthSpendCents, reservedCents } = balance;
  const hasCap = monthlyCapCents > 0;
  const capLeft = Math.max(0, monthlyCapCents - monthSpendCents - reservedCents);
  const hints = estimateHintsFor(
    aiProvider,
    hasCap ? Math.min(capLeft, availableCents) : availableCents,
  );
  const sources = [
    {
      name: "Free credit",
      note: `${creditAmount(FREE_MONTHLY_CENTS)} on the first of each month`,
      cents: balance.freeLeftCents,
    },
    {
      name: "Bonus credit",
      note:
        balance.bonusCents > 0 && balance.bonusExpiresAt
          ? `Expires ${formatDate(balance.bonusExpiresAt)}`
          : "Referrals, welcome and pilot grants",
      cents: balance.bonusCents,
    },
    { name: "Paid credit", note: "Never expires", cents: balance.paidCents },
  ];
  if (reservedCents > 0) {
    sources.push({ name: "Reserved", note: "Requests in progress", cents: -reservedCents });
  }
  return (
    <section aria-labelledby="balance" className="min-w-0 tabular-nums">
      <h3 className="font-medium text-muted-foreground" id="balance">
        Available balance
      </h3>
      <p className="mt-2 text-4xl font-semibold tracking-tight wrap-anywhere @2xl:text-5xl">
        {dollars(availableCents)}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {hasCap && capLeft === 0
          ? "The monthly spend cap has been reached. Adding credit won’t raise the cap."
          : availableCents <= 0
            ? "Raise and AI grading are paused until credit is available."
            : `About ${hints.toLocaleString()} more Raise ${hints === 1 ? "hint" : "hints"} this month.`}
      </p>

      <div className="my-6 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-medium">Spent this month</span>
          <span>
            {dollars(monthSpendCents)}
            {hasCap && (
              <span className="text-muted-foreground"> of {dollars(monthlyCapCents)} cap</span>
            )}
          </span>
        </div>
        {hasCap && (
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-primary motion-safe:transition-[width]"
              style={{ width: `${Math.min(100, (monthSpendCents / monthlyCapCents) * 100)}%` }}
            />
          </div>
        )}
        {owner && (
          <Link
            className="inline-flex min-h-8 items-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            href="/teacher/network"
          >
            {hasCap ? "Change spend cap" : "Set a monthly spend cap"}
          </Link>
        )}
      </div>
      <dl className="divide-y border-y">
        {sources.map(({ name, note, cents }) => (
          <div key={name} className="flex items-center justify-between gap-4 py-3">
            <dt className="font-medium">
              {name}
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{note}</span>
            </dt>
            <dd className="font-medium">{dollars(cents)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TopUp({
  canDeposit,
  busy,
  onDeposit,
}: {
  canDeposit: boolean;
  busy: boolean;
  onDeposit: (cents: number) => void;
}) {
  const [amount, setAmount] = useState(String(PRESET_AMOUNTS_CENTS[0] / 100));
  const cents = Math.round(Number(amount) * 100);
  const valid =
    /^\d+(?:\.\d{0,2})?$/.test(amount) && cents >= MIN_DEPOSIT_CENTS && cents <= MAX_DEPOSIT_CENTS;
  const estimate = valid ? depositCreditCents(cents) : 0;
  return (
    <section
      className="min-w-0 self-start rounded-2xl border bg-card p-5 @lg:p-6"
      aria-labelledby="add-credit"
    >
      <h3 id="add-credit" className="text-lg font-semibold tracking-tight">
        {canDeposit ? "Add credit" : "Estimate a top-up"}
      </h3>
      <p className="mt-1 leading-relaxed text-muted-foreground">
        {canDeposit
          ? "Make a one-time payment through Polar."
          : "Ask your department owner to add credit."}
      </p>
      <div role="group" aria-label="Payment amount" className="mt-5 grid grid-cols-4 gap-1.5">
        {PRESET_AMOUNTS_CENTS.map((value) => (
          <Button
            key={value}
            type="button"
            variant="outline"
            aria-pressed={valid && cents === value}
            disabled={busy}
            onClick={() => setAmount(String(value / 100))}
            className="h-11 min-w-0 px-1 tabular-nums shadow-none aria-pressed:border-primary/50 aria-pressed:bg-primary/10 aria-pressed:text-primary"
          >
            {creditAmount(value)}
          </Button>
        ))}
      </div>
      <Label htmlFor="custom-deposit" className="mt-5 mb-2 text-xs">
        Custom amount (USD)
      </Label>
      <div className="relative">
        <span
          className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted-foreground"
          aria-hidden
        >
          $
        </span>
        <Input
          id="custom-deposit"
          className="h-11 bg-background pl-8 tabular-nums shadow-none disabled:opacity-80"
          type="number"
          step="0.01"
          min={MIN_DEPOSIT_CENTS / 100}
          max={MAX_DEPOSIT_CENTS / 100}
          inputMode="decimal"
          value={amount}
          disabled={!canDeposit || busy}
          onChange={(event) => setAmount(event.target.value)}
          aria-invalid={!valid}
          aria-describedby="amount-help"
        />
      </div>
      <p
        id="amount-help"
        className={cn("mt-2 text-xs", valid ? "text-muted-foreground" : "text-destructive")}
      >
        {valid
          ? `${minimum} minimum, ${maximum} maximum`
          : `Enter ${minimum} to ${maximum} with up to two decimal places.`}
      </p>
      <dl
        className="mt-5 space-y-2 border-t pt-4 tabular-nums"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex justify-between gap-3 text-muted-foreground">
          <dt>Estimated Polar fee</dt>
          <dd>{valid ? dollars(cents - estimate) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3 font-semibold">
          <dt>Estimated credit</dt>
          <dd>{valid ? dollars(estimate) : "—"}</dd>
        </div>
      </dl>
      {canDeposit && (
        <Button
          type="button"
          className="mt-5 h-11 w-full"
          disabled={!valid || busy}
          onClick={() => onDeposit(cents)}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 motion-safe:animate-spin" />
              Opening checkout…
            </>
          ) : (
            <>
              Continue to checkout <ArrowRight />
            </>
          )}
        </Button>
      )}
    </section>
  );
}

function CreditHistory({ ledger }: { ledger: LedgerEntry[] | undefined | null }) {
  return (
    <section aria-labelledby="history">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-3">
        <h3 className="text-lg font-semibold tracking-tight" id="history">
          Credit history
        </h3>
        {ledger?.length === 25 && (
          <span className="text-xs text-muted-foreground">Latest 25 changes</span>
        )}
      </div>
      {ledger === undefined ? (
        <Skeleton className="my-5 h-5 w-2/3" />
      ) : ledger === null ? (
        <p className="pt-4 text-muted-foreground" role="alert">
          Credit history is unavailable.{" "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </p>
      ) : ledger.length === 0 ? (
        <p className="pt-4 text-muted-foreground">
          No transactions yet. Deposits, bonuses and refunds will appear here.
        </p>
      ) : (
        <ul className="divide-y">
          {ledger.map((entry) => (
            <li
              key={entry.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 py-3 tabular-nums @xl:grid-cols-[8rem_minmax(0,1fr)_auto]"
            >
              <span className="row-start-2 text-xs text-muted-foreground @xl:row-start-1 @xl:text-sm">
                {entry.createdAt ? formatDate(entry.createdAt) : "Just now"}
              </span>
              <div className="min-w-0 wrap-anywhere">
                <p className="font-medium">
                  {KIND_LABELS[entry.kind] ?? entry.kind}
                  {entry.bucket && (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {entry.bucket} credit
                    </span>
                  )}
                </p>
                {entry.reason && (
                  <p className="mt-1 text-xs text-muted-foreground">{entry.reason}</p>
                )}
              </div>
              <span className="text-right font-medium">{signedDollars(entry.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BillingSkeleton() {
  return (
    <div role="status" aria-label="Loading billing" className="space-y-8 pt-6">
      <Skeleton className="h-9 w-48" />
      <div className="grid gap-7 @3xl:grid-cols-[1.2fr_1fr] @3xl:gap-10">
        <div className="space-y-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-6 w-full" />
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-11 w-full" />
          ))}
        </div>
        <Skeleton className="h-88 rounded-2xl" />
      </div>
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function MissingDepartment() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h2 className="text-xl font-semibold tracking-tight">No department found</h2>
      <p className="text-sm text-muted-foreground">
        Join a department to view its AI credit balance.
      </p>
      <Button variant="outline" asChild>
        <Link href="/teacher/network">Back to Department</Link>
      </Button>
    </div>
  );
}
