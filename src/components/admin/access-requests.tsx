import { RouteLoading } from "@/components/route-loading";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { MailIcon as AnimatedMail } from "@animateicons/react/lucide/mail-icon";
import { toast } from "@/lib/toast";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { errorMessage } from "@/lib/error-utils";
import { warmUpIntent } from "@/lib/warm-up-intent";
import { inviteAuthPath } from "@/lib/onboarding-links";
import { cn } from "@/lib/utils";
import { useAdminOverview } from "@/components/admin/admin-data";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-button";
import { CopyButton } from "@/components/ui/copy-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { ReviewMetrics } from "./review-metrics";
import { EVIDENCE_LABELS } from "@/lib/teacher-evidence";
import { PendingReview, ReissueInvite, type ReviewAction } from "./access-review";

export interface AccessRequest {
  id: string;
  name: string;
  email: string;
  institution: string;
  role: string;
  message: string | null;
  courses?: string[];
  warmUpSlug?: string;
  pilotInterest?: boolean;
  status: "pending" | "approved" | "rejected";
  createdAt: string | null;
  reviewedAt: string | null;
  reviewedBy?: string | null;
  reviewReason?: string | null;
  reviewOutcome?: keyof typeof EVIDENCE_LABELS | null;
  reviewSeconds?: number | null;
  evidenceCheckedAt?: string | null;
  firstAssignmentAt?: string | null;
  assignmentMetricsAvailable?: boolean;
  canReissue?: boolean;
  canShare?: boolean;
  redeemedAt?: string | null;
  reissuedAt?: string | null;
  reissuedBy?: string | null;
  reissueReason?: string | null;
  generatedCode: string | null;
  approvalEmailSentAt?: string | null;
  referredByName?: string | null;
}

type Filter = "pending" | "approved" | "rejected" | "all";

const ROLE_LABELS: Record<string, string> = {
  professor: "Professor",
  instructor: "Instructor / Lecturer",
  high_school_teacher: "Physics teacher",
  department_head: "Department head",
  other_teacher: "Other teacher",
  dean: "Dean / Admin",
  ta: "Teaching assistant",
  other: "Other",
};

/** Approved in the last five minutes: the automatic email may still be on its way. */
function justReviewed(iso: string | null): boolean {
  return !!iso && Date.now() - Date.parse(iso) < 5 * 60 * 1000;
}

function ago(iso: string | null): string {
  if (!iso) return "—";
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms)) return "—";
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * Opens the admin's mail app with the invite code filled in. Scorpio emails the code itself on
 * approval (onAccessRequestApproved); this is for resending or adding a personal note.
 */
function inviteMailto(r: AccessRequest): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const first = r.name.split(/\s+/)[0] || r.name;
  const body = [
    `Hi ${first},`,
    "",
    `Thanks for your interest in Scorpio. Your access request for ${r.institution} is approved.`,
    "",
    "Create your teacher account with this email address using the link below.",
    "",
    `    ${origin}${inviteAuthPath("signup", "network", r.generatedCode ?? "")}`,
    "",
    `If the link doesn't open, go to ${origin}/signup, choose Teacher and enter this code: ${r.generatedCode}`,
    "",
    "The code works once and expires 60 days after it was issued. Reply if you need help.",
    "",
  ].join("\n");
  return `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(
    "Your Scorpio access code",
  )}&body=${encodeURIComponent(body)}`;
}

const STATUS_STYLE: Record<AccessRequest["status"], string> = {
  pending: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  approved: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
  rejected: "border-border bg-muted text-muted-foreground",
};

export function RequestRow({
  r,
  busy,
  onReview,
}: {
  r: AccessRequest;
  busy: boolean;
  onReview: (action: ReviewAction) => void;
}) {
  const [open, setOpen] = useState(r.status === "pending");

  const intent = warmUpIntent(r.warmUpSlug);

  return (
    <li className="min-w-0 px-3 py-4 [overflow-wrap:anywhere] sm:px-5" aria-busy={busy}>
      <button
        type="button"
        className="flex w-full items-start gap-3 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 font-medium">{r.name}</span>
            <Badge
              variant="outline"
              className={cn("text-[11px] capitalize", STATUS_STYLE[r.status])}
            >
              {r.status}
            </Badge>
            {r.pilotInterest && (
              <Badge variant="outline" className="text-[11px]">
                Wants a pilot
              </Badge>
            )}
          </div>
          <div className="mt-0.5 text-sm text-muted-foreground">
            {r.institution} · {ROLE_LABELS[r.role] ?? r.role}
            {r.referredByName ? ` · Referred by ${r.referredByName}` : ""}
          </div>
        </div>
        <span
          className="shrink-0 pt-0.5 text-xs text-muted-foreground"
          title={r.createdAt ?? undefined}
        >
          {ago(r.createdAt)}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {(open || r.status === "pending") && (
        <div hidden={!open} className="mt-3 space-y-3 pl-0 text-sm">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
            <span>
              {r.reissuedAt ? "Current invite email" : "Submitted email"}{" "}
              <span className="font-medium text-foreground">{r.email}</span>
            </span>
            <span>Submitted {r.createdAt ? new Date(r.createdAt).toLocaleString() : "—"}</span>
            {intent && <span>Requested set: AP Physics 1 · {intent.setKey}</span>}
            {r.courses && r.courses.length > 0 && <span>Teaches: {r.courses.join(", ")}</span>}
          </div>

          {r.status === "pending" && (
            <p className="text-xs text-muted-foreground">
              Mailbox ownership is unverified at request time. The teacher must verify this address
              at signup.
            </p>
          )}

          {r.message ? (
            <p className="whitespace-pre-wrap break-words rounded-md bg-muted/40 px-3 py-2 leading-relaxed">
              {r.message}
            </p>
          ) : (
            <p className="text-muted-foreground italic">No message.</p>
          )}

          {r.status === "pending" ? (
            <PendingReview request={r} busy={busy} onReview={onReview} />
          ) : (
            <ReviewHistory request={r} busy={busy} onReview={onReview} />
          )}
        </div>
      )}
    </li>
  );
}

export function ReviewHistory({
  request: r,
  busy,
  onReview,
}: {
  request: AccessRequest;
  busy: boolean;
  onReview: (action: ReviewAction) => void;
}) {
  return (
    <>
      <div className="space-y-1 rounded-xl border bg-muted/20 px-3 py-2 text-sm">
        <p className="text-xs text-muted-foreground">
          {r.status === "approved" ? "Approved" : "Rejected"}
          {r.reviewedBy && ` by ${r.reviewedBy}`}
          {r.reviewedAt && ` · ${new Date(r.reviewedAt).toLocaleString()}`}
        </p>
        <p>{r.reviewReason || "No decision reason recorded."}</p>
        {r.reviewOutcome && (
          <p className="text-xs text-muted-foreground">
            {r.reissuedAt && "At original approval · "}
            {EVIDENCE_LABELS[r.reviewOutcome]}
            {r.evidenceCheckedAt && ` · Checked ${new Date(r.evidenceCheckedAt).toLocaleString()}`}
          </p>
        )}
        {r.reissuedAt && (
          <>
            <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
              Invite replaced{r.reissuedBy && ` by ${r.reissuedBy}`} ·{" "}
              {new Date(r.reissuedAt).toLocaleString()}
            </p>
            <p>{r.reissueReason}</p>
          </>
        )}
      </div>
      {r.status === "approved" && (
        <>
          {r.redeemedAt ? (
            <p className="text-xs text-muted-foreground">
              Invite redeemed {new Date(r.redeemedAt).toLocaleString()}
            </p>
          ) : r.generatedCode && r.canShare ? (
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-border/60 px-2.5 py-1 font-mono text-sm tracking-widest">
                {r.generatedCode}
              </code>
              <CopyButton text={r.generatedCode} label="Copy code" variant="outline" size="sm" />
              <Button variant="outline" size="sm" asChild>
                <a href={inviteMailto(r)}>
                  <ClickIcon icon={AnimatedMail} className="size-3.5" />
                  Open email draft
                </a>
              </Button>
              <span className="text-xs text-muted-foreground">
                {r.reissuedAt
                  ? "Share the replacement with this address manually. No automatic email was sent."
                  : r.approvalEmailSentAt
                    ? `Automatic email sent ${ago(r.approvalEmailSentAt)}.`
                    : justReviewed(r.reviewedAt)
                      ? "Automatic email pending. Refresh to check."
                      : "No automatic email on record. Check before resending."}
              </span>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No active invite to share.</p>
          )}
          <ReissueInvite key={r.generatedCode} request={r} busy={busy} onReview={onReview} />
        </>
      )}
    </>
  );
}

export function AccessRequests({
  revision,
  onCodesChanged,
}: {
  revision: number;
  onCodesChanged: () => void;
}) {
  const overview = useAdminOverview();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");

  const call = useCallback(async (body: Record<string, unknown>) => {
    const res = await authenticatedFetch("/api/auth/request-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Request failed");
    return data;
  }, []);

  const showMetrics = useRef(false);
  const latestLoad = useRef(0);
  const fetchRequests = useCallback(async () => {
    const load = ++latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const data = await call({ action: "list", includeAssignments: showMetrics.current });
      if (load === latestLoad.current) setRequests(data.requests ?? []);
    } catch (e: unknown) {
      if (load !== latestLoad.current) return;
      setRequests([]); // A stale row can expose a code just replaced or revoked.
      setError(errorMessage(e) ?? "Failed to load requests");
    } finally {
      if (load === latestLoad.current) setLoading(false);
    }
  }, [call]);

  useEffect(() => {
    // Initial load or a linked code revoked in the adjacent table.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchRequests();
  }, [fetchRequests, revision]);

  const act = async (r: AccessRequest, decision: ReviewAction) => {
    if (processing || loading) return;
    setProcessing(r.id);
    setError(null);
    try {
      await call({ id: r.id, ...decision });
      setTouched((s) => new Set(s).add(r.id));
      toast.success(
        decision.action === "approve"
          ? `Approved ${r.name}${decision.pilot ? " as a pilot" : ""}.`
          : decision.action === "reject"
            ? `Rejected ${r.name}.`
            : "Replacement ready. Share it manually.",
      );
      if (decision.action !== "reject") onCodesChanged();
      overview.reload();
      await fetchRequests();
    } catch (e: unknown) {
      setError(errorMessage(e) ?? "Could not save the review. Refresh to check its status.");
    } finally {
      setProcessing(null);
    }
  };

  const counts = useMemo(
    () => ({
      pending: requests.filter((r) => r.status === "pending").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
      all: requests.length,
    }),
    [requests],
  );

  // Rows approved or rejected in this visit stay under "Pending" until refresh, so the code stays at hand.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      const inFilter =
        filter === "all" || r.status === filter || (filter === "pending" && touched.has(r.id));
      if (!inFilter) return false;
      if (!q) return true;
      return [r.name, r.email, r.institution].some((v) => v?.toLowerCase().includes(q));
    });
  }, [requests, filter, search, touched]);

  const FILTERS: Array<{ value: Filter; label: string }> = [
    { value: "pending", label: "Pending" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
    { value: "all", label: "All" },
  ];

  return (
    <section className="space-y-3">
      <ReviewMetrics
        requests={requests}
        loading={loading}
        onVisibility={(open) => {
          showMetrics.current = open;
          if (open && !processing) void fetchRequests();
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Status">
          {FILTERS.map((f) => (
            <Button
              key={f.value}
              size="sm"
              variant={filter === f.value ? "secondary" : "ghost"}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
              <span className="ml-1 tabular-nums text-muted-foreground">{counts[f.value]}</span>
            </Button>
          ))}
        </div>
        <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, school"
              aria-label="Search access requests"
              className="h-8 pl-8 text-sm"
            />
          </div>
          <RefreshButton
            iconOnly
            loading={loading || processing !== null}
            failed={!!error}
            onClick={() => {
              setTouched(new Set());
              void fetchRequests();
            }}
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="rounded-lg border border-border/60 bg-card">
        {loading && requests.length === 0 ? (
          <RouteLoading layout="rows" label="Loading requests…" />
        ) : error && !requests.length ? null : visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {search
              ? "Nothing matches that search."
              : filter === "pending"
                ? "No pending requests. You are all caught up."
                : "Nothing here yet."}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {visible.map((r) => (
              <RequestRow
                key={r.id}
                r={r}
                busy={processing !== null || loading}
                onReview={(decision) => {
                  void act(r, decision);
                }}
              />
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Only an administrator can decide. Approval emails a single-use invite valid for 60 days.
        Clarification drafts stay here until you copy them.
      </p>
    </section>
  );
}
