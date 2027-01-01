import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, FilePenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_PILOT_BUDGET_CENTS } from "@/lib/organization-defaults";
import { teacherEvidence, type ListingObservation } from "@/lib/teacher-evidence";
import { TeacherLookup } from "./teacher-lookup";
import type { AccessRequest } from "./access-requests";

export type ReviewAction =
  | {
      action: "approve" | "reject";
      pilot?: true;
      reason: string;
      observation?: ListingObservation;
      reviewSeconds?: number;
    }
  | { action: "reissue"; reason: string; email: string; expectedCode: string };

type Fact = "name" | "email" | "institution" | "role";
const facts: [Fact, string][] = [
  ["name", "Name"],
  ["email", "Staff email"],
  ["role", "Role"],
  ["institution", "Institution"],
];

const unknown = {
  name: "unknown",
  email: "unknown",
  role: "unknown",
  institution: "unknown",
} as const;

function EvidencePanel({
  request,
  observation,
  onObservation,
}: {
  request: AccessRequest;
  observation?: ListingObservation;
  onObservation: (value?: ListingObservation) => void;
}) {
  const evidence = useMemo(() => teacherEvidence(request, observation), [request, observation]);
  return (
    <section
      aria-label="Affiliation evidence"
      className="min-w-0 rounded-xl border bg-muted/20 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-medium">
          <BookOpen aria-hidden className="size-4" />
          Professional affiliation
        </h3>
        <span
          role="status"
          className="rounded-md border bg-background px-2 py-1 text-xs font-medium"
        >
          {evidence.label}
        </span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
        {evidence.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      {evidence.links.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {evidence.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              target="_blank"
              className="inline-flex items-center gap-1 text-xs font-medium underline decoration-border underline-offset-4 hover:decoration-foreground"
            >
              {link.label}
              <ArrowUpRight aria-hidden className="size-3.5" />
            </a>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {evidence.directoryReviewedAt && (
          <span>Directory link reviewed {evidence.directoryReviewedAt.slice(0, 10)}</span>
        )}
        {evidence.domain && <span className="break-all">{evidence.domain}</span>}
        <span>Local check {new Date(evidence.checkedAt).toLocaleString()}</span>
        <span>
          {observation?.unavailable
            ? "Staff listing unavailable"
            : `Staff listing ${evidence.freshness}`}
        </span>
      </div>
      {evidence.links.length > 0 && (
        <details className="mt-3 border-t pt-2">
          <summary className="cursor-pointer font-medium">Review staff listing</summary>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Compare the request with a current listing on the institution’s own site. Leave
            uncertain fields unknown. A missing listing or personal address is no reason to reject.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {facts.map(([field, label]) => (
              <label key={field} className="grid min-w-0 gap-1 text-xs">
                {label}
                <select
                  aria-label={label}
                  disabled={observation?.unavailable}
                  className="h-9 min-w-0 rounded-lg border border-input bg-background px-2 text-sm disabled:opacity-50"
                  value={observation?.[field] ?? "unknown"}
                  onChange={(event) =>
                    onObservation({
                      ...(observation ?? unknown),
                      [field]: event.currentTarget.value,
                      checkedAt: new Date().toISOString(),
                    })
                  }
                >
                  <option value="unknown">Unknown</option>
                  <option value="match">{field === "email" ? "Exact match" : "Matches"}</option>
                  {field === "name" ? (
                    <option value="ambiguous">Ambiguous</option>
                  ) : (
                    <option value="conflict">Conflicts</option>
                  )}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={!!observation?.unavailable}
                onChange={(event) =>
                  onObservation(
                    event.currentTarget.checked
                      ? { ...unknown, unavailable: true, checkedAt: new Date().toISOString() }
                      : undefined,
                  )
                }
              />
              Listing unavailable
            </label>
            {observation && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onObservation(undefined)}
              >
                Clear observations
              </Button>
            )}
          </div>
        </details>
      )}
    </section>
  );
}

const clarificationText = [
  "Hello,",
  "",
  "Thanks for requesting teacher access to Scorpio. Could you confirm your current teaching role and institution? If available, a link to your school’s staff page would help.",
  "",
  "Please leave out student information and personal documents.",
  "",
  "Thank you,",
  "Scorpio",
].join("\n");

export function ClarificationDraft() {
  const [draft, setDraft] = useState(clarificationText);
  return (
    <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
      <label className="grid gap-1 font-medium">
        Clarification draft
        <Textarea
          className="min-h-48 font-normal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Draft only. Nothing is sent or saved.</span>
        <CopyButton
          label="Copy draft"
          variant="outline"
          size="sm"
          text={draft}
          disabled={!draft.trim()}
        />
      </div>
    </div>
  );
}

type Decision = "approve" | "pilot" | "reject";
const confirmations = {
  approve: "Confirm approval",
  pilot: "Confirm pilot",
  reject: "Confirm rejection",
};

interface ReviewProps {
  request: AccessRequest;
  busy: boolean;
  onReview: (action: ReviewAction) => void;
}

export function PendingReview({ request, busy, onReview }: ReviewProps) {
  const [observation, setObservation] = useState<ListingObservation>();
  const [reason, setReason] = useState("");
  const [draftOpen, setDraftOpen] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);

  // Count time between interactions in this review, excluding breaks longer than a minute.
  // No timer or activity outside this panel is recorded.
  const timing = useRef<{ last?: number; total: number }>({ total: 0 });
  function noteActivity() {
    const now = performance.now();
    const activity = timing.current;
    if (activity.last != null && now - activity.last < 60_000)
      activity.total += now - activity.last;
    activity.last = now;
  }
  function confirm() {
    if (!decision || busy || !reason.trim()) return;
    noteActivity();
    const elapsed = Math.round(timing.current.total / 1000);
    onReview({
      action: decision === "reject" ? "reject" : "approve",
      ...(decision === "pilot" ? { pilot: true } : {}),
      reason: reason.trim(),
      observation,
      reviewSeconds: elapsed > 0 && elapsed < 3600 ? elapsed : undefined,
    });
  }
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-3"
      onPointerDownCapture={noteActivity}
      onKeyDownCapture={noteActivity}
    >
      <EvidencePanel request={request} observation={observation} onObservation={setObservation} />
      {process.env.NEXT_PUBLIC_TEACHER_LOOKUP === "mock" &&
        process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" && (
          <TeacherLookup key={request.id} requestId={request.id} />
        )}
      <label className="grid gap-1.5 font-medium">
        Decision reason
        <Textarea
          value={reason}
          required
          maxLength={500}
          placeholder="Summarize the professional evidence for your decision."
          onChange={(e) => setReason(e.target.value)}
          className="min-h-16 font-normal"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!reason.trim()}
          onClick={() => setDecision("approve")}
        >
          Approve
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!reason.trim()}
          variant="outline"
          onClick={() => setDecision("pilot")}
        >
          Approve as pilot
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!reason.trim()}
          variant="ghost"
          className="text-destructive"
          onClick={() => setDecision("reject")}
        >
          Reject
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="sm:ml-auto"
          aria-expanded={draftOpen}
          onClick={() => setDraftOpen(!draftOpen)}
        >
          <FilePenLine aria-hidden className="size-3.5" />
          Ask for clarification
        </Button>
      </div>
      {draftOpen && <ClarificationDraft />}
      {decision && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDecision(null);
          }}
          variant={decision === "reject" ? "destructive" : "default"}
          title={
            decision === "reject"
              ? "Reject this request?"
              : decision === "pilot"
                ? "Approve with pilot credit?"
                : "Approve teacher access?"
          }
          description={
            decision === "reject"
              ? `This closes the request for ${request.email}. No invite will be issued.`
              : `Scorpio will email a single-use, 60-day invite to ${request.email}.${decision === "pilot" ? ` This grants $${DEFAULT_PILOT_BUDGET_CENTS / 100} in pilot credit at signup.` : ""}`
          }
          confirmText={confirmations[decision]}
          onConfirm={confirm}
        />
      )}
    </fieldset>
  );
}

export function ReissueInvite({ request, busy, onReview }: ReviewProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(request.email);
  const [reason, setReason] = useState("");
  const code = request.generatedCode;
  if (!request.canReissue || !code || request.redeemedAt || request.status !== "approved")
    return null;
  if (!open)
    return (
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setOpen(true)}>
        Reissue invite
      </Button>
    );
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-muted/20 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !email.trim() || !reason.trim()) return;
        onReview({
          action: "reissue",
          expectedCode: code,
          email: email.trim(),
          reason: reason.trim(),
        });
      }}
    >
      <p className="font-medium">Replace unused invite</p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Confirm the applicant’s affiliation before changing the address. This invalidates the
        previous code and keeps the same pilot settings. You’ll need to share the replacement
        yourself.
      </p>
      <label className="grid gap-1">
        Invite email
        <Input
          autoComplete="off"
          type="email"
          required
          maxLength={500}
          disabled={busy}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="grid gap-1">
        Reissue reason
        <Textarea
          required
          maxLength={500}
          disabled={busy}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" type="submit" disabled={busy || !email.trim() || !reason.trim()}>
          Confirm reissue
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          type="button"
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
