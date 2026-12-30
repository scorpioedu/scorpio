"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, ChevronDown, Check, Copy, Presentation, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { activityPath, type WarmUp } from "@/data/warm-ups";
import { Diagram } from "./diagram";
import styles from "./warm-ups.module.css";

// The public page renders before its click handlers load. PDF links work immediately.
const noSubscribe = () => () => {};
function useActionsReady() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

export function Question({ item }: { item: WarmUp }) {
  return (
    <div className={styles.question}>
      <div>
        <div data-preview="" className={styles.figure}>
          <Diagram item={item} />
        </div>
        <p>{item.setup}</p>
      </div>
      <div>
        <h2>{item.vote}</h2>
        <ol>
          {item.choices.map((choice, i) => (
            <li key={choice}>
              <span>{"ABC"[i]}</span>
              {choice}
            </li>
          ))}
        </ol>
        <p>Vote by hand. Explain your choice to a partner.</p>
      </div>
    </div>
  );
}

export function Project({ item, onProject }: { item: WarmUp; onProject?: () => void }) {
  const ready = useActionsReady();
  const modal = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);
  return (
    <>
      <Button
        disabled={!ready}
        className="h-11 dark:bg-primary/85 dark:hover:bg-primary/75 motion-safe:active:scale-[0.98]"
        onClick={() => {
          onProject?.();
          setRevealed(false);
          modal.current?.showModal();
        }}
      >
        <Presentation aria-hidden />
        Project question
      </Button>
      <dialog
        ref={modal}
        className={styles.screen}
        aria-label={item.title}
        onClose={() => setRevealed(false)}
      >
        <div className={styles.stage}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">
              AP Physics 1 · {item.topic} · {item.subject}
            </span>
            <Button variant="outline" className="h-11" onClick={() => modal.current?.close()}>
              <X aria-hidden />
              Exit<span className="hidden sm:inline"> (Esc)</span>
            </Button>
          </div>
          <div aria-live="polite">
            {revealed ? (
              <div className={styles.solution}>
                <h2>
                  {"ABC"[item.correct]} · {item.choices[item.correct]}
                </h2>
                <p>{item.reason}</p>
                {item.solution.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : (
              <Question item={item} />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border pt-[2vh]">
            <span className="text-muted-foreground">Scorpio Warm-Ups</span>
            <Button
              className="h-11 text-base"
              variant="secondary"
              onClick={() => setRevealed(!revealed)}
            >
              {revealed ? "Back to question" : "Reveal solution"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function CopyActivity({ item }: { item: WarmUp }) {
  const ready = useActionsReady();
  const [fallback, setFallback] = useState("");
  const [copied, setCopied] = useState(false);
  async function copy() {
    const url = new URL(activityPath(item), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setFallback("");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFallback(url);
    }
  }
  return (
    <>
      <Button disabled={!ready} variant="ghost" className="h-11" onClick={copy} aria-live="polite">
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? "Link copied" : "Copy activity link"}
      </Button>
      {fallback && (
        <label className="col-span-full basis-full text-sm">
          Select and copy this link
          <input
            className="mt-1 block w-full rounded-lg border p-2"
            readOnly
            value={fallback}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </>
  );
}

export function Actions({
  item,
  pdf,
  children,
}: {
  item: WarmUp;
  pdf: React.ReactNode;
  children: React.ReactNode;
}) {
  const ready = useActionsReady();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="mt-6 mb-9 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap max-[370px]:[&>[data-slot=button]]:px-1 max-[370px]:[&>[data-slot=button]]:gap-1">
        <Project item={item} onProject={() => setOpen(false)} />
        {pdf}
        <Button
          disabled={!ready}
          aria-expanded={open}
          aria-controls="guide"
          variant="secondary"
          className="h-11"
          onClick={() => setOpen(!open)}
        >
          <BookOpen aria-hidden />
          Teacher guide
          <ChevronDown aria-hidden className={open ? "rotate-180" : ""} />
        </Button>
        <CopyActivity item={item} />
      </div>
      <div id="guide" hidden={!open} className="mb-9 rounded-xl border bg-card p-4 sm:px-8 sm:py-6">
        <div className="mx-auto max-w-3xl">{children}</div>
      </div>
    </>
  );
}
