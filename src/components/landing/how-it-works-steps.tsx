"use client";

import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./how-it-works.module.css";

export type HowStep = {
  who: "You" | "Scorpio";
  label: string;
  title: string;
  text: string;
  preview: React.ReactNode;
};

/*
 * How it works as tabs: the step titles down the left, and on the right the open step's text and
 * a large preview. Every panel sits in the same grid cell, so the box is always as tall as the
 * tallest step and the page never shifts when the step changes.
 * When the preview fits, scrolling through the sticky section selects the steps in either direction.
 * Short screens keep the timed carousel. Both modes allow direct selection, and reduced motion
 * leaves selection entirely to the reader.
 */
export function HowItWorksSteps({ steps }: { steps: HowStep[] }) {
  const [active, setActive] = useState(0);
  /** Bumped on every click, so the timer restarts even on the step that is already open. */
  const [cycle, setCycle] = useState(0);
  const [vertical, setVertical] = useState(false);
  const [visible, setVisible] = useState(false);
  const track = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const stage = root.current;
    const section = track.current;
    if (!stage || !section) return;

    let previous = -1;
    let frame = 0;
    const update = () => {
      frame = 0;
      const distance = section.offsetHeight - stage.offsetHeight;
      if (distance <= 0) return;

      const position = Math.min(1, Math.max(0, stage.offsetTop / distance)) * steps.length;
      const index = Math.min(steps.length - 1, Math.floor(position));

      // Direct choices last until the next step boundary. Keep keyboard focus and selection paired.
      if (index !== previous) {
        previous = index;
        if (!stage.querySelector('[role="tab"]:focus-visible')) setActive(index);
      }
      stage.style.setProperty("--step-progress", String(position - index));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const wide = window.matchMedia("(min-width: 64rem)");
    const measure = () => {
      setVertical(wide.matches);
      const height = stage.offsetHeight;
      section.toggleAttribute("data-oversize", height + 112 > window.innerHeight);
      section.style.setProperty("--stage-height", `${height}px`);
      if (section.offsetHeight > height) {
        window.addEventListener("scroll", schedule, { passive: true });
        schedule();
      } else {
        window.removeEventListener("scroll", schedule);
        previous = -1;
      }
    };
    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    resize.observe(section);
    window.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", schedule);
    };
  }, [steps.length]);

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
    <div className={styles.track} ref={track}>
      <div
        ref={root}
        className={`${styles.root} grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10`}
        data-playing={visible || undefined}
      >
        <LayoutGroup id={group}>
          <div
            role="tablist"
            aria-orientation={vertical ? "vertical" : "horizontal"}
            aria-label="Steps"
            className="grid grid-cols-4 content-center gap-1 lg:grid-cols-1 lg:gap-1.5"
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
                  className={`group relative isolate cursor-pointer overflow-hidden rounded-xl min-h-11 text-center transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:px-5 lg:py-4 lg:text-left ${open ? "" : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"}`}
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
                  <span className="block text-sm font-medium motion-safe:pb-1 lg:hidden">
                    {s.label}
                  </span>
                  <span className="hidden items-center gap-4 lg:flex">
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
                      className="absolute inset-x-0 bottom-1.5 mx-auto h-0.5 w-1/2 max-w-16 overflow-hidden rounded-full bg-border motion-reduce:hidden lg:inset-x-16 lg:bottom-2 lg:w-auto lg:max-w-none"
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

        <div className="relative grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-muted/40 p-4 sm:p-8 dark:bg-card">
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
                  <p className="flex items-center justify-between gap-2 lg:hidden">
                    <span className="text-balance text-[17px] font-medium leading-tight tracking-tight">
                      {s.title}
                    </span>
                    <span className="shrink-0 text-xs font-medium text-primary">{s.who}</span>
                  </p>
                  <p className="hidden text-xs font-medium text-muted-foreground lg:block">
                    Step {i + 1} of {steps.length} ·{" "}
                    <span className={s.who === "Scorpio" ? "text-primary" : ""}>
                      {s.who === "You" ? "You do this" : "Scorpio does this"}
                    </span>
                  </p>
                  <p className="mt-2 text-pretty text-sm leading-normal sm:text-[15px] sm:leading-relaxed">
                    {s.text}
                  </p>
                  <div className="mt-3 sm:mt-5">{s.preview}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
