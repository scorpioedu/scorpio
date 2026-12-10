"use client";

import { useEffect, useState } from "react";
import { MessageSquareReply, X } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { TicketReply } from "@/lib/support/tickets";
import { Button } from "@/components/ui/button";

/**
 * Answers from the Scorpio team to the signed-in person's own reports (Admin › Tickets › Reply).
 * Checked once per browser session per account (most people never have one, so a page reload
 * should not cost another check); each card stays until its "Got it" is pressed, which marks it read.
 * Bottom left, so it never covers the help chat in the bottom right.
 */
const checkedKey = (uid: string) => `scorpio:support-replies-checked:${uid}`;

function markChecked(uid: string) {
  try {
    sessionStorage.setItem(checkedKey(uid), "1");
  } catch {
    // Private mode or storage off: the next page load just checks again.
  }
}

function alreadyChecked(uid: string): boolean {
  try {
    return sessionStorage.getItem(checkedKey(uid)) === "1";
  } catch {
    return false;
  }
}

export function SupportReplies() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [replies, setReplies] = useState<TicketReply[]>([]);

  useEffect(() => {
    if (!uid || alreadyChecked(uid)) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await authenticatedFetch("/api/support/replies");
        if (!res.ok) return;
        const data = (await res.json()) as { replies?: TicketReply[] };
        const found = data.replies ?? [];
        // With nothing waiting, skip the check for the rest of this session.
        if (found.length === 0) markChecked(uid);
        if (!cancelled) setReplies(found);
      } catch {
        // A missed check only delays the card to the next sign-in.
      }
    })();
    return () => {
      cancelled = true;
      setReplies([]);
    };
  }, [uid]);

  const current = replies[0];
  if (!uid || !current) return null;

  function dismiss(ticketId: string) {
    if (uid && replies.length <= 1) markChecked(uid);
    setReplies((prev) => prev.filter((r) => r.ticketId !== ticketId));
    void authenticatedFetch("/api/support/replies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId }),
    }).catch(() => undefined);
  }

  return (
    <section
      role="status"
      aria-labelledby="support-reply-heading"
      className="fixed bottom-4 left-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg"
    >
      <div className="flex items-start gap-3">
        <MessageSquareReply className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id="support-reply-heading" className="text-sm font-semibold">
            A reply to your report
          </h2>
          <p className="line-clamp-2 break-words text-xs text-muted-foreground">
            You wrote: “{current.report}”
          </p>
          <p className="whitespace-pre-wrap break-words text-sm">{current.reply}</p>
          <p className="text-xs text-muted-foreground">
            The Scorpio team{replies.length > 1 ? ` · 1 of ${replies.length}` : ""}
          </p>
          <div className="pt-1">
            <Button size="sm" onClick={() => dismiss(current.ticketId)}>
              Got it
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dismiss(current.ticketId)}
          className="rounded p-1 text-muted-foreground hover:text-foreground"
          aria-label="Close"
        >
          <X className="size-4" />
        </button>
      </div>
    </section>
  );
}
