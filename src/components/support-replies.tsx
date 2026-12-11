"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquareReply, X } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { REPORT_SENT_EVENT } from "@/lib/support/reply-check";
import type { TicketReply } from "@/lib/support/tickets";
import { Button } from "@/components/ui/button";

/** While a ticket waits for a reply, check again at most this often (on a page change or tab return). */
const RECHECK_MS = 2 * 60 * 1000;

const idleKey = (uid: string) => `scorpio:support-replies-idle:${uid}`;

/** Nothing to show and no ticket waiting: skip the check for the rest of this browser session. */
function setIdle(uid: string, idle: boolean) {
  try {
    if (idle) sessionStorage.setItem(idleKey(uid), "1");
    else sessionStorage.removeItem(idleKey(uid));
  } catch {
    // Private mode or storage off: the app just checks a little more often.
  }
}

function isIdle(uid: string): boolean {
  try {
    return sessionStorage.getItem(idleKey(uid)) === "1";
  } catch {
    return false;
  }
}

/**
 * Answers from the Scorpio team to the signed-in person's own reports (Admin › Tickets › Reply).
 *
 * Most people never send a report, so after one check that finds nothing waiting the app stops
 * checking for the rest of the browser session. While a report waits for an answer (or one was
 * just sent from this tab), it checks again on a page change or when the tab comes back into
 * view, at most every two minutes. Each card stays until "Got it" marks it read.
 * Bottom left, so it never covers the help chat in the bottom right.
 */
export function SupportReplies() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const pathname = usePathname();
  const [replies, setReplies] = useState<TicketReply[]>([]);
  const lastCheck = useRef(0);
  const inFlight = useRef(false);

  const check = useCallback(
    async (force = false) => {
      if (!uid || inFlight.current) return;
      if (!force && isIdle(uid)) return;
      if (!force && Date.now() - lastCheck.current < RECHECK_MS) return;
      inFlight.current = true;
      lastCheck.current = Date.now();
      try {
        const res = await authenticatedFetch("/api/support/replies");
        if (!res.ok) return;
        const data = (await res.json()) as { replies?: TicketReply[]; waiting?: number };
        const found = data.replies ?? [];
        setIdle(uid, found.length === 0 && !(data.waiting && data.waiting > 0));
        setReplies(found);
      } catch {
        // A missed check is retried on the next page change or tab return.
      } finally {
        inFlight.current = false;
      }
    },
    [uid],
  );

  // First check for this account, then again on page changes while something is waiting.
  useEffect(() => {
    // The setState calls happen after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check, pathname]);

  useEffect(() => {
    if (!uid) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    // A report just sent from this tab may be answered soon: start checking again.
    const onReportSent = () => {
      setIdle(uid, false);
      lastCheck.current = Date.now(); // its answer can't be there yet
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(REPORT_SENT_EVENT, onReportSent);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(REPORT_SENT_EVENT, onReportSent);
      lastCheck.current = 0;
      setReplies([]);
    };
  }, [uid, check]);

  const current = replies[0];
  if (!uid || !current) return null;

  function dismiss(ticketId: string) {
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
      className="fixed bottom-4 left-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg print:hidden"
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
