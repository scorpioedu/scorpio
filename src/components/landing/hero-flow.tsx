"use client";

import { ArrowRight, Check, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./course-rotator";
import intro from "./hero-intro.module.css";

export type FlowSet = { key: string; title: string };

const STUDENTS = 25;
/** Which set of the unit the story follows (the ramp problem belongs to gravity and friction). */
const ACTIVE = 2;
const MIX_UP = "Normal force taken as mg";
const MIX_UP_DETAIL = "Normal force taken as mg — on a ramp the surface pushes back with mg cos θ.";
/** The intro splash holds the hero until it closes. */
const HOLD_SELECTOR = "#scorpio-intro[open]";
/** Wait for the hero's entrance to settle before the story starts playing. */
const START_DELAY_MS = 1200;

/** The story, one beat at a time: which of the three steps it belongs to and how long it holds. */
const BEATS = [
  { stage: 0, panel: "assign", ms: 1500 }, //  0  teacher reviews Unit 2 sets
  { stage: 0, panel: "assign", ms: 480 }, //   1  + Assign is pressed
  { stage: 0, panel: "assign", ms: 1900 }, //  2  assigned on the teacher's list
  { stage: 1, panel: "todo", ms: 1500 }, //    3  student To do view opens with new 2C set
  { stage: 1, panel: "todo", ms: 450 }, //     4  Start set is pressed
  { stage: 1, panel: "problem", ms: 950 }, //  5  the problem opens, answer field focuses
  { stage: 1, panel: "problem", ms: 1900 }, // 6  the student types 2.94
  { stage: 1, panel: "problem", ms: 3400 }, // 7  not yet + mix-up named
  { stage: 1, panel: "problem", ms: 1900 }, // 8  the student corrects to 3.20
  { stage: 1, panel: "problem", ms: 2000 }, // 9  correct on the second try
  { stage: 2, panel: "reteach", ms: 2200 }, // 10 first results reach the teacher
  { stage: 2, panel: "reteach", ms: 2100 }, // 11 more of the class turns it in
  { stage: 2, panel: "reteach", ms: 4200 }, // 12 most of the class in; reteach count settles
] as const;

type PanelId = (typeof BEATS)[number]["panel"];

const STAGES = [
  { label: "You assign a set", ms: 0 },
  { label: "A student answers", ms: 0 },
  { label: "You see what to reteach", ms: 0 },
].map((s, i) => ({
  ...s,
  ms: BEATS.reduce((sum: number, b) => sum + (b.stage === i ? b.ms : 0), 0),
}));

const STAGE_START = STAGES.map((_, i) => BEATS.findIndex((b) => b.stage === i));
const STAGE_END = STAGES.map((_, i) =>
  BEATS.reduce((last, b, idx) => (b.stage === i ? idx : last), 0),
);

/** Once answers come back: [turned in, students behind the mix-up]. */
const BACK: Record<number, [number, number]> = { 10: [4, 1], 11: [14, 5], 12: [22, 8] };

/** Text that is typed out one character at a time. The untyped part keeps its room, so nothing moves. */
function Typed({
  text,
  speed,
  running,
  caret = true,
}: {
  text: string;
  speed: number;
  running: boolean;
  caret?: boolean;
}) {
  const [n, setN] = useState(0);
  const done = n >= text.length;
  useEffect(() => {
    if (!running || done) return;
    const id = window.setInterval(() => setN((v) => v + 1), speed);
    return () => clearInterval(id);
  }, [running, done, speed]);
  return (
    <>
      {text.slice(0, n)}
      {caret && !done && (
        <span
          className={`${intro.caret} -mr-px inline-block h-[1em] w-px translate-y-[0.12em] bg-current`}
        />
      )}
      <span className="opacity-0">{text.slice(n)}</span>
    </>
  );
}

/** A number that eases to its new value instead of jumping. */
function Tween({ value, render }: { value: number; render?: (shown: number) => React.ReactNode }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 750);
      setShown(Math.round(a + (value - a) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value]);
  return <>{render ? render(shown) : shown}</>;
}

/** A block on a 30° ramp with gravity split into its components. */
function InclineDiagram() {
  return (
    <svg
      viewBox="0 0 132 80"
      className="mx-auto h-14 w-auto shrink-0 text-foreground sm:mx-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 72 H122 V10 Z" className="fill-muted/70" strokeOpacity="0.5" strokeWidth="1.15" />
      <path d="M27 72 A19 19 0 0 0 24.4 62.5" strokeOpacity="0.5" strokeWidth="1.15" />
      <text x="30" y="68.5" fontSize="8" fill="currentColor" stroke="none" opacity="0.75">
        30°
      </text>
      <g transform="translate(68 38) rotate(-28.6)">
        <rect
          x="-11"
          y="-13"
          width="22"
          height="13"
          rx="2.5"
          className="fill-card"
          strokeWidth="1.3"
        />
      </g>
      {/* Gravity vector & components */}
      <g className="text-primary" stroke="currentColor" strokeWidth="1.5">
        <path d="M71 33 V57" />
        <path d="M68.2 53.5 L71 57.5 L73.8 53.5" />
        <path d="M71 33 L60.5 39" strokeDasharray="2 2" strokeOpacity="0.75" strokeWidth="1.1" />
        <path d="M71 33 L81.5 51" strokeDasharray="2 2" strokeOpacity="0.75" strokeWidth="1.1" />
      </g>
      <text x="57" y="64" fontSize="8.5" className="fill-primary" stroke="none" fontWeight="600">
        mg
      </text>
    </svg>
  );
}

/**
 * The hero's product picture, as one short story in three steps: the teacher assigns a problem set,
 * a student answers it in the student portal (a wrong answer is told which idea went wrong), and
 * the class's results come back as what to reteach.
 *
 * One stationary window frame stays solid across all steps and loop restarts; only the active panel
 * inside it transitions, so the chrome never blinks or lets background lines bleed through.
 */
export function HeroFlow({
  course,
  unit,
  unitTitle,
  sets,
}: {
  course: string;
  unit: number;
  unitTitle: string;
  sets: FlowSet[];
}) {
  const still = useReducedMotion();
  const [flow, setFlow] = useState({
    beat: 0,
    latched: { assign: 0, todo: 3, problem: 5, reteach: 10 },
  });
  const [stillState, setStillState] = useState({
    beat: BEATS.length - 1,
    latched: { assign: 2, todo: 4, problem: 9, reteach: 12 },
  });
  // Increments on step jumps and loop restarts so step lines and typing replay cleanly.
  const [stepRun, setStepRun] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [held, setHeld] = useState(true);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const observer = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      threshold: 0.25,
    });
    if (el) observer.observe(el);
    const onHide = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onHide);
    // The splash covers the page on a first visit; the story starts when it closes.
    const id = window.setInterval(() => {
      if (document.querySelector(HOLD_SELECTOR)) return;
      setHeld(false);
      clearInterval(id);
    }, 250);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onHide);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (ready || still || held || !visible || hidden) return;
    const id = window.setTimeout(() => setReady(true), START_DELAY_MS);
    return () => clearTimeout(id);
  }, [ready, still, held, visible, hidden]);

  const running = !still && visible && !hidden && !held && ready;
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => {
      const next = (flow.beat + 1) % BEATS.length;
      if (next === 0) {
        setStepRun((r) => r + 1);
      }
      const nextPanel = BEATS[next].panel;
      setFlow((prev) => ({
        beat: next,
        latched: { ...prev.latched, [nextPanel]: next },
      }));
    }, BEATS[flow.beat].ms);
    return () => clearTimeout(id);
  }, [running, flow.beat]);

  const goToStage = (targetStage: number) => {
    if (still) {
      const target = STAGE_END[targetStage] ?? BEATS.length - 1;
      const targetPanel = BEATS[target].panel;
      setStillState((prev) => ({
        beat: target,
        latched: { ...prev.latched, [targetPanel]: target },
      }));
      return;
    }
    const target = STAGE_START[targetStage] ?? 0;
    const targetPanel = BEATS[target].panel;
    setReady(true);
    setFlow((prev) => ({
      beat: target,
      latched: { ...prev.latched, [targetPanel]: target },
    }));
    setStepRun((r) => r + 1);
  };

  const active = still ? stillState : flow;
  const beat = active.beat;
  const stage = BEATS[beat].stage;
  const panel: PanelId = BEATS[beat].panel;

  const assignBeat = active.latched.assign;
  const todoBeat = active.latched.todo;
  const problemBeat = active.latched.problem;
  const reteachBeat = active.latched.reteach;

  const assigned = assignBeat >= 2;
  const [turnedIn, mixed] = BACK[reteachBeat] ?? [4, 1];
  const answer = problemBeat >= 8 ? "3.20" : problemBeat >= 6 ? "2.94" : "";
  const verdict = problemBeat >= 9 ? "correct" : problemBeat === 7 ? "notyet" : null;

  const set = sets[ACTIVE] ?? sets[0];
  const completedSets = sets.slice(0, ACTIVE).reverse();

  return (
    <div ref={root} className="w-full">
      <p className="sr-only">
        A preview in three steps. You assign a problem set from {unitTitle} to your class. A student
        answers in the student portal, and a wrong answer is told which idea went wrong. You see how
        many students turned it in and which idea to reteach.
      </p>

      {/* Single persistent card: surface stays solid across steps and restarts. */}
      <div className="w-full overflow-hidden rounded-2xl bg-card text-card-foreground shadow-[0_24px_60px_-24px_rgb(0_0_0/0.35),0_4px_16px_-6px_rgb(0_0_0/0.12)] ring-1 ring-black/[0.06] dark:ring-white/[0.09]">
        <div aria-hidden="true" className="grid min-h-[272px] grid-cols-[minmax(0,1fr)] p-4 sm:p-5">
          {/* Panel 1: Teacher assigns a set (Step 1) */}
          <div
            data-open={panel === "assign" || undefined}
            className={`${intro.panel} flex min-w-0 flex-col justify-between`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[15px] font-semibold tracking-tight">{unitTitle}</p>
              <span className="shrink-0 text-xs text-muted-foreground">
                Unit {unit} · {course}
              </span>
            </div>

            <ul className="mt-2.5 divide-y divide-border/70 border-t border-border/70 text-[13px]">
              {sets.map((s, i) => {
                const active = i === ACTIVE;
                return (
                  <li
                    key={s.key}
                    className={`-mx-2 flex h-10 items-center gap-3 rounded-xl px-2.5 transition-colors ${
                      active ? "bg-primary/[0.07]" : ""
                    }`}
                  >
                    <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                      {s.key}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate font-medium ${
                        i < ACTIVE ? "text-muted-foreground" : "text-foreground"
                      }`}
                    >
                      {s.title}
                    </span>
                    <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground/75 sm:inline">
                      {i === 0 ? "25/25" : i === 1 ? "24/25" : "5 problems"}
                    </span>
                    {i < ACTIVE && (
                      <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <Check className="mr-1 size-3" /> Done
                      </span>
                    )}
                    {i > ACTIVE && (
                      <span className="shrink-0 text-xs text-muted-foreground">Not assigned</span>
                    )}
                    {active &&
                      (!assigned ? (
                        <span
                          className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground transition-[transform,box-shadow] duration-200 dark:bg-primary/85 ${
                            assignBeat === 1
                              ? "scale-95 shadow-[0_0_0_5px_color-mix(in_oklch,var(--primary)_24%,transparent)]"
                              : ""
                          }`}
                        >
                          <Plus className="size-3.5" /> Assign
                        </span>
                      ) : (
                        <span
                          key="due"
                          className={`${intro.swap} shrink-0 rounded-full bg-primary/12 px-2.5 py-0.5 text-xs font-medium text-primary`}
                        >
                          Assigned · due Fri
                        </span>
                      ))}
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 flex min-h-[56px] items-center justify-between gap-3 rounded-xl bg-muted/40 px-4 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Reteach list · Period 3
                </p>
                <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
                  Updates as students turn in answers
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-background/70 px-2.5 py-0.5 text-xs tabular-nums text-muted-foreground">
                {STUDENTS} students
              </span>
            </div>
          </div>

          {/* Panel 2a: Student To do list (Step 2, first part) */}
          <div
            data-open={panel === "todo" || undefined}
            className={`${intro.panel} flex min-w-0 flex-col justify-between`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <p className="text-[15px] font-semibold tracking-tight">To do</p>
                <span className="text-xs text-muted-foreground">Period 3 · {course}</span>
              </div>
              <span className="rounded-full bg-primary/12 px-2.5 py-0.5 text-xs font-medium tabular-nums text-primary">
                1 due
              </span>
            </div>

            <div className="mt-2.5 rounded-xl bg-primary/[0.07] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                  New
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  Unit {unit} · {set.key} · 5 problems
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-semibold tracking-tight text-foreground">
                    {set.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Due Fri · Marked as you work
                  </p>
                </div>
                <span
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-[transform,box-shadow] duration-200 dark:bg-primary/85 ${
                    todoBeat === 4
                      ? "scale-95 shadow-[0_0_0_5px_color-mix(in_oklch,var(--primary)_24%,transparent)]"
                      : ""
                  }`}
                >
                  Start set <ArrowRight className="size-3.5" />
                </span>
              </div>
            </div>

            <div className="mt-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Completed in Unit {unit}
              </p>
              <ul className="mt-1 divide-y divide-border/60 border-t border-border/60 text-[12.5px]">
                {completedSets.map((s) => (
                  <li key={s.key} className="flex h-8 items-center gap-2.5">
                    <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                      {s.key}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.title}</span>
                    <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/75 sm:inline">
                      5/5
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      <Check className="size-3" /> Done
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Panel 2b: Student Problem view (Step 2, second part) */}
          <div
            data-open={panel === "problem" || undefined}
            className={`${intro.panel} flex min-w-0 flex-col justify-between`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-baseline gap-2">
                <p className="truncate text-[15px] font-semibold tracking-tight">
                  <span className="mr-1.5 font-mono text-xs font-semibold text-primary">
                    {set.key}
                  </span>
                  {set.title}
                </p>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                  · Question 1 of 5
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((dot) => (
                  <span
                    key={dot}
                    className={`size-2 rounded-full transition-colors duration-300 ${
                      dot === 0
                        ? verdict === "correct"
                          ? "bg-emerald-500"
                          : verdict === "notyet"
                            ? "bg-rose-500"
                            : "bg-primary"
                        : "bg-border"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mt-2.5 flex flex-col gap-2.5 rounded-xl bg-muted/40 p-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3">
                <InclineDiagram />
                <p className="text-[13px] leading-relaxed text-foreground/90">
                  A 2.0 kg block slides down a 30° ramp with μ = 0.20. Find its acceleration down
                  the ramp.
                </p>
              </div>

              <div
                className={`mt-2.5 flex h-10 items-center justify-between gap-3 rounded-full bg-background px-4 text-[13px] ring-1 transition-colors duration-300 ${
                  verdict === "correct"
                    ? "bg-emerald-500/[0.08] ring-emerald-500/40"
                    : verdict === "notyet"
                      ? "bg-rose-500/[0.06] ring-rose-500/40"
                      : "ring-border"
                }`}
              >
                <span className="flex items-baseline font-mono tabular-nums">
                  <span className="mr-2 text-xs text-muted-foreground">a =</span>
                  {!answer ? (
                    <span className="text-muted-foreground/60">Your answer</span>
                  ) : (
                    <>
                      <span className="font-medium text-foreground">
                        {still ? (
                          answer
                        ) : (
                          <Typed
                            key={`${answer}-${stepRun}`}
                            text={answer}
                            speed={240}
                            running={running && panel === "problem"}
                          />
                        )}
                      </span>
                      <span className="ml-1.5 text-xs text-muted-foreground">m/s²</span>
                    </>
                  )}
                </span>
                {verdict === "correct" ? (
                  <span
                    key="v-ok"
                    className={`${intro.swap} inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300`}
                  >
                    <Check className="size-3.5" /> Correct
                  </span>
                ) : verdict === "notyet" ? (
                  <span
                    key="v-no"
                    className={`${intro.swap} rounded-full bg-rose-500/12 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300`}
                  >
                    Not yet
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    Check ↵
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2.5">
              {problemBeat >= 9 ? (
                <p
                  key="right"
                  className={`${intro.swap} flex min-h-[42px] items-center justify-between gap-2 rounded-xl bg-emerald-500/[0.08] px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300`}
                >
                  <span className="flex items-center gap-1.5">
                    <Check className="size-3.5 shrink-0" /> Right on the second try.
                  </span>
                  <span className="font-mono text-[11px] opacity-80">1 / 5 complete</span>
                </p>
              ) : problemBeat >= 7 ? (
                <p
                  key="mixup"
                  className={`${intro.swap} flex min-h-[42px] items-baseline gap-2 rounded-xl bg-primary/[0.08] px-4 py-2 text-xs leading-snug sm:items-center`}
                >
                  <span className="shrink-0 font-semibold text-primary">Mix-up</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="min-w-0 sm:truncate text-foreground/90">
                    {still ? (
                      MIX_UP_DETAIL
                    ) : (
                      <Typed
                        key={`mix-${stepRun}`}
                        text={MIX_UP_DETAIL}
                        speed={28}
                        running={running && panel === "problem"}
                        caret={false}
                      />
                    )}
                  </span>
                </p>
              ) : (
                <p className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl bg-muted/35 px-4 py-2 text-xs text-muted-foreground">
                  <span>Checks number and unit on submit</span>
                  <span className="rounded-full bg-background/70 px-2 py-0.5 text-[11px]">
                    No AI
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Panel 3: Teacher sees what to reteach (Step 3) */}
          <div
            data-open={panel === "reteach" || undefined}
            className={`${intro.panel} flex min-w-0 flex-col justify-between`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[15px] font-semibold tracking-tight">{unitTitle}</p>
              <span className="shrink-0 text-xs text-muted-foreground">
                Unit {unit} · {course}
              </span>
            </div>

            <ul className="mt-2.5 divide-y divide-border/70 border-t border-border/70 text-[13px]">
              {sets.map((s, i) => {
                const active = i === ACTIVE;
                return (
                  <li
                    key={s.key}
                    className={`-mx-2 flex h-10 items-center gap-3 rounded-xl px-2.5 ${
                      active ? "bg-primary/[0.07]" : ""
                    }`}
                  >
                    <span className="w-5 shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                      {s.key}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate font-medium ${
                        i < ACTIVE ? "text-muted-foreground" : "text-foreground"
                      }`}
                    >
                      {s.title}
                    </span>
                    <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground/75 sm:inline">
                      {i === 0 ? "25/25" : i === 1 ? "24/25" : "5 problems"}
                    </span>
                    {i < ACTIVE && (
                      <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <Check className="mr-1 size-3" /> Done
                      </span>
                    )}
                    {i > ACTIVE && (
                      <span className="shrink-0 text-xs text-muted-foreground">Not assigned</span>
                    )}
                    {active && (
                      <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                        <span className="block h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full origin-left rounded-full bg-primary transition-transform duration-700 ease-out motion-reduce:transition-none"
                            style={{ transform: `scaleX(${turnedIn / STUDENTS})` }}
                          />
                        </span>
                        <span className="font-medium">
                          <Tween key={`in-${stepRun}`} value={turnedIn} /> of {STUDENTS} in
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 flex min-h-[56px] items-center justify-between gap-3 rounded-xl bg-primary/[0.08] px-4 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                  <span className="size-1.5 rounded-full bg-primary" />
                  Reteach next
                </p>
                <p className="mt-0.5 truncate text-[13.5px] font-semibold tracking-tight">
                  {still ? (
                    MIX_UP
                  ) : (
                    <Typed
                      key={`reteach-${stepRun}`}
                      text={MIX_UP}
                      speed={38}
                      running={running && panel === "reteach"}
                    />
                  )}
                </p>
              </div>
              <p className="shrink-0 text-right text-xs text-muted-foreground">
                <Tween
                  key={`mixed-${stepRun}`}
                  value={mixed}
                  render={(shown) => (
                    <>
                      <span className="mr-1 text-lg font-semibold tabular-nums text-primary">
                        {shown}
                      </span>
                      <span>{shown === 1 ? "student" : "students"}</span>
                    </>
                  )}
                />
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* The three steps, with a line that runs through them and dissolves cleanly on restart. */}
      <ol className="mt-4 grid grid-cols-3 gap-2.5 text-xs sm:mt-5 sm:gap-4 sm:text-[13px]">
        {STAGES.map((s, i) => {
          const isCurrent = i === stage;
          const isDone = i < stage;
          return (
            <li key={s.label}>
              <button
                type="button"
                onClick={() => goToStage(i)}
                aria-current={isCurrent ? "step" : undefined}
                className="group w-full cursor-pointer py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  aria-hidden="true"
                  className="block h-[3px] overflow-hidden rounded-full bg-foreground/12 transition-colors group-hover:bg-foreground/22"
                >
                  {isCurrent && !still ? (
                    <span
                      key={`run-${stepRun}-${stage}`}
                      className={`block h-full origin-left rounded-full bg-primary ${intro.stepLine}`}
                      style={{
                        animationDuration: `${s.ms}ms`,
                        animationPlayState: running ? "running" : "paused",
                      }}
                    />
                  ) : (
                    <span
                      className={`block h-full origin-left rounded-full bg-primary transition-[transform,opacity] duration-400 ease-out motion-reduce:transition-none ${
                        isDone || (isCurrent && still)
                          ? "scale-x-100 opacity-100"
                          : "scale-x-100 opacity-0"
                      }`}
                    />
                  )}
                </span>
                <span
                  className={`mt-2 block leading-snug transition-colors duration-300 ${
                    isCurrent
                      ? "text-foreground"
                      : "text-muted-foreground group-hover:text-foreground"
                  }`}
                >
                  <span
                    className={`mr-1.5 font-semibold tabular-nums transition-colors duration-300 ${
                      isCurrent ? "text-primary" : ""
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={isCurrent ? "font-medium" : ""}>{s.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
