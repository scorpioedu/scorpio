"use client";

import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./how-it-works.module.css";

export type HowStep = {
  who: "You" | "Scorpio";
  title: string;
  text: string;
  preview: React.ReactNode;
};

/*
 * How it works as tabs: the step titles down the left, and on the right the open step's text and
 * a large preview. Every panel sits in the same grid cell, so the box is always as tall as the
 * tallest step and the page never shifts when the step changes.
 * While the section is on screen it moves to the next step on a timer, shown as a line filling
 * under the open step. Clicking a step jumps there and starts its timer again; it keeps going
 * from there. With reduced motion the line never runs, so nothing moves on its own.
 * Changing step: the highlight slides to the new title, the old panel fades out in place and the
 * new one fades up a beat later, its text first and its preview just after.
 */
export function HowItWorksSteps({ steps }: { steps: HowStep[] }) {
  const [active, setActive] = useState(0);
  /** Bumped on every click, so the timer restarts even on the step that is already open. */
  const [cycle, setCycle] = useState(0);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const group = useId();
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      threshold: 0.35,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const choose = (i: number, focus = false) => {
    setActive(i);
    setCycle((c) => c + 1);
    if (focus) tabs.current[i]?.focus();
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = steps.length;
    const next =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? (i + 1) % n
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? (i - 1 + n) % n
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    choose(next, true);
  };

  return (
    <div
      ref={root}
      className={`${styles.root} grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10`}
      data-playing={visible || undefined}
    >
      <LayoutGroup id={group}>
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="Steps"
          className="grid content-center gap-1.5"
        >
          {steps.map((s, i) => {
            const open = i === active;
            const done = i < active;
            return (
              <button
                key={s.title}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                id={`how-tab-${i}`}
                role="tab"
                type="button"
                aria-selected={open}
                aria-controls={`how-panel-${i}`}
                tabIndex={open ? 0 : -1}
                onClick={() => choose(i)}
                onKeyDown={(e) => onKey(e, i)}
                className={`group relative isolate cursor-pointer overflow-hidden rounded-xl px-4 py-4 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 ${open ? "" : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"}`}
              >
                {open && (
                  <motion.span
                    layoutId="how-step-highlight"
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-xl bg-muted/70 dark:bg-card"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 38, mass: 0.9 }
                    }
                  />
                )}
                <span className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className={`grid size-7 shrink-0 place-items-center rounded-full border font-mono text-[11px] tabular-nums transition-colors duration-300 ${open ? "border-primary bg-primary text-primary-foreground" : done ? "border-primary/40 text-primary" : "border-border"}`}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1 text-[17px] font-medium tracking-tight">{s.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.who === "Scorpio" ? "bg-primary/10 text-primary" : "bg-foreground/5 text-muted-foreground"}`}
                  >
                    {s.who}
                  </span>
                </span>
                {open && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0 h-0.5 overflow-hidden rounded-full bg-border sm:inset-x-5"
                  >
                    <span
                      key={cycle}
                      className={styles.progress}
                      onAnimationEnd={() => setActive((a) => (a + 1) % steps.length)}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      <div className="relative grid overflow-hidden rounded-2xl border border-border bg-muted/40 p-4 sm:p-8 dark:bg-card">
        {/* A soft glow behind the preview, in the accent colour. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_100%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)]"
        />
        {steps.map((s, i) => {
          const open = i === active;
          return (
            <div
              key={s.title}
              id={`how-panel-${i}`}
              role="tabpanel"
              aria-labelledby={`how-tab-${i}`}
              aria-hidden={!open}
              inert={!open}
              data-open={open || undefined}
              className={`${styles.panel} relative flex flex-col justify-center [grid-area:1/1]`}
            >
              <div className="mx-auto w-full max-w-md">
                <p className="text-xs font-medium text-muted-foreground">
                  Step {i + 1} of {steps.length} ·{" "}
                  <span className={s.who === "Scorpio" ? "text-primary" : ""}>
                    {s.who === "You" ? "You do this" : "Scorpio does this"}
                  </span>
                </p>
                <p className="mt-2 text-pretty text-[15px] leading-relaxed">{s.text}</p>
                <div className="mt-5">{s.preview}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
