"use client";

import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, RotateCw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./hero-flow.module.css";
import { OrbitEarth } from "./orbit-earth";

// This sample summarizes only the acceleration part of the vector question.
const CLASS_SIZE = 22;
const MISSED_ACCELERATION = 8;

const ORBIT_PAIRS = [
  {
    velocity: "down",
    acceleration: "zero",
    feedback: "The speed stays constant. Does the direction of motion stay constant too?",
  },
  {
    velocity: "left",
    acceleration: "left",
    feedback: "Gravity pulls toward Earth. Which way is the satellite moving along its path?",
  },
  {
    velocity: "down",
    acceleration: "left",
    feedback: "Velocity follows the orbit. Gravity bends the path toward Earth.",
  },
  {
    velocity: "left",
    acceleration: "zero",
    feedback: "Trace the orbit clockwise. What keeps the satellite from flying straight ahead?",
  },
] as const;

type Pair = (typeof ORBIT_PAIRS)[number];

function isCorrect(pair: Pair) {
  return pair.velocity === "down" && pair.acceleration === "left";
}

type DiagramProps = {
  showVectors: boolean;
  playing: boolean;
  onFinish: () => void;
};

// Sample the lit hemisphere once. Larger halftone dots face the light at upper left.
const satelliteDots = Array.from({ length: 121 }, (_, i) => {
  const x = (i % 11) - 5;
  const y = Math.floor(i / 11) - 5;
  const distanceSquared = x * x + y * y;
  if (distanceSquared > 25) return null;
  const z = Math.sqrt(27 - distanceSquared);
  const light = Math.max(0, (0.7 * z - 0.51 * x - 0.47 * y) / 5);
  return <circle key={i} cx={x * 2.26} cy={y * 2.26} r={(0.32 + 0.78 * light).toFixed(2)} />;
});

function Sputnik() {
  return (
    <g data-satellite="" transform="rotate(-19)" stroke="var(--foreground)">
      <path d="M3 -7L20 -14M7 -3L24 -5M7 3L24 5M3 7L20 14" strokeWidth="1.35" />
      <circle r="12.2" fill="var(--card)" strokeWidth="1.3" />
      <g fill="var(--foreground)" stroke="none">
        {satelliteDots}
      </g>
      <path d="M2 -11.5Q12 0 2 11.5" strokeWidth="1.2" />
    </g>
  );
}

function SatelliteOrbit({ showVectors, playing, onFinish }: DiagramProps) {
  const id = useId();
  return (
    <svg
      viewBox="-14 -5 428 216"
      className={styles.loop}
      data-playing={playing}
      role="img"
      aria-label="A satellite orbits Earth clockwise at constant speed. The marked point is at the far right of the orbit."
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={`${id}-track`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".55" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".74" />
        </linearGradient>
        <linearGradient
          id={`${id}-trail`}
          gradientUnits="userSpaceOnUse"
          x1="86"
          y1="-149"
          x2="172"
          y2="0"
        >
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>

      <ellipse
        cx="200"
        cy="103"
        rx="172"
        ry="77.4"
        stroke={`url(#${id}-track)`}
        strokeWidth="1.5"
      />
      <path
        className={styles.cue}
        d="M38.4 129.5A172 77.4 0 0 1 38.4 76.5m-10 3 10-3 1 11"
        strokeWidth="2.5"
      />

      <g transform="translate(200 103) scale(1.32) translate(-200 -103)" stroke="var(--foreground)">
        <pattern id={`${id}-ocean`} width="2.4" height="2.4" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r=".5" fill="var(--foreground)" stroke="none" />
        </pattern>
        <circle cx="200" cy="103" r="51" fill={`url(#${id}-ocean)`} opacity=".6" stroke="none" />
        <OrbitEarth />
        <circle cx="200" cy="103" r="51" opacity=".58" strokeWidth=".75" />
      </g>

      <circle cx="372" cy="103" r="3.5" fill="currentColor" stroke="var(--card)" />
      <g transform="translate(200 103)">
        {playing && (
          <g transform="scale(1 .45)">
            <path
              className={styles.trail}
              d="M86-148.96A172 172 0 0 1 172 0"
              stroke={`url(#${id}-trail)`}
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
        <g
          className={styles.satellite}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) onFinish();
          }}
        >
          <Sputnik />
        </g>
      </g>
      {showVectors && !playing && (
        <g className="text-emerald-700 dark:text-emerald-300" strokeWidth="3">
          <path d="M348 103H274m8-8-8 8 8 8M372 141v45m-8-8 8 8 8-8" />
          <g fill="currentColor" stroke="none" fontStyle="italic" fontSize="22">
            <text x="304" y="92">
              a
            </text>
            <text x="383" y="162">
              v
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

function Report({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <div>
        <div aria-hidden="true" className="flex gap-0.5 @xs:gap-1">
          {Array.from({ length: CLASS_SIZE }, (_, index) => (
            <span
              key={index}
              className={`h-2.5 flex-1 rounded-[3px] @min-[30rem]:h-3.5 ${index < MISSED_ACCELERATION ? "bg-current" : "bg-foreground/20"}`}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs font-medium @xs:text-[13px] @min-[38rem]:text-sm">
          <span>{MISSED_ACCELERATION} chose zero</span>
          <span className="text-muted-foreground">
            {CLASS_SIZE - MISSED_ACCELERATION} chose inward
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-border pt-4 @min-[30rem]:flex-row @min-[30rem]:items-center @min-[30rem]:justify-between @min-[30rem]:gap-4">
        <p className="hidden @min-[30rem]:block text-pretty text-[15px] leading-snug text-muted-foreground">
          Why does the satellite accelerate?
        </p>
        <button
          type="button"
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-primary/10 px-5 text-sm font-semibold hover:bg-primary/20"
          onClick={onOpen}
        >
          See the question <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

function Vector({ direction }: { direction: Pair["velocity"] | Pair["acceleration"] }) {
  if (direction === "zero") return <span className="w-[22px]">0</span>;
  const Arrow = direction === "left" ? ArrowLeft : ArrowDown;
  return <Arrow size={22} aria-hidden="true" />;
}

function Answers({
  answer,
  onAnswer,
  labelId,
}: {
  answer: Pair | null;
  onAnswer: (pair: Pair) => void;
  labelId: string;
}) {
  return (
    <>
      <div
        className="grid grid-cols-2 gap-2 @min-[38rem]:grid-cols-4"
        role="group"
        aria-labelledby={labelId}
      >
        {ORBIT_PAIRS.map((pair) => {
          const label = `Velocity ${pair.velocity}, acceleration ${pair.acceleration}`;
          return (
            <button
              key={label}
              type="button"
              className={styles.pair}
              aria-pressed={answer === pair}
              aria-label={label}
              data-correct={answer === pair && isCorrect(pair)}
              onClick={() => onAnswer(pair)}
            >
              <span>
                <i>v</i>
                <Vector direction={pair.velocity} />
              </span>
              <span>
                <i>a</i>
                <Vector direction={pair.acceleration} />
              </span>
            </button>
          );
        })}
      </div>
      <div
        role="status"
        className="grid min-h-[54px] place-items-center text-center text-[13px] leading-snug text-muted-foreground @min-[38rem]:min-h-10 @min-[38rem]:text-sm"
      >
        {answer ? (
          <p className="text-balance">
            <strong
              className={
                isCorrect(answer)
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-amber-800 dark:text-orange-300"
              }
            >
              {isCorrect(answer) ? "Correct." : "Try again."}
            </strong>{" "}
            {answer.feedback}
          </p>
        ) : (
          <p>
            <i>v</i> = velocity &nbsp; · &nbsp; <i>a</i> = acceleration
            <br />
            Circular orbit at constant speed, viewed at an angle.
          </p>
        )}
      </div>
    </>
  );
}

export function HeroFlow() {
  const [playing, setPlaying] = useState(false);
  const [question, setQuestion] = useState(false);
  const [answer, setAnswer] = useState<Pair | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const labelId = useId();
  const replayId = useId();
  const interacted = useRef(false);

  // Announce the new view without moving focus on the initial page load.
  useEffect(() => {
    if (interacted.current) heading.current?.focus({ preventScroll: true });
  }, [question]);

  function play() {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }

  function switchView() {
    interacted.current = true;
    // Start the question at the marked point even if the hover lap is still running.
    setPlaying(false);
    setAnswer(null);
    setQuestion(!question);
  }

  return (
    <div className="@container">
      <div
        className={styles.card}
        data-question={question}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") play();
        }}
      >
        {!question ? (
          <div className="flex min-h-6 items-center justify-between text-sm font-medium text-muted-foreground @min-[30rem]:text-[15px]">
            Sample class report
            <button
              type="button"
              id={replayId}
              aria-label="Replay satellite orbit"
              onClick={play}
              className="-my-2.5 -mr-3 grid size-11 place-items-center rounded-full hover:bg-muted hover:text-foreground motion-reduce:hidden"
            >
              <RotateCw size={18} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div
            className={`${styles.meta} flex min-h-7 items-center justify-between gap-1 text-xs @xs:text-[13px] @min-[38rem]:text-sm`}
          >
            <span className="flex items-center gap-1.5 font-semibold text-card-foreground">
              <BookOpen aria-hidden="true" size={18} />
              Satellite orbits
            </span>
            <button
              type="button"
              className="-my-2 flex min-h-11 items-center gap-1 rounded-sm font-semibold hover:underline"
              onClick={switchView}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Class report
            </button>
          </div>
        )}
        <h2
          key={question ? "question" : "report"}
          ref={heading}
          id={labelId}
          tabIndex={-1}
          className="text-balance text-[clamp(1.3rem,5cqw,1.8125rem)] font-[540] leading-[1.16] tracking-[-0.033em] text-card-foreground outline-none"
        >
          {question ? (
            "At the far right of the orbit, which pair shows velocity and acceleration?"
          ) : (
            <>
              <span>
                {MISSED_ACCELERATION} of {CLASS_SIZE} students
              </span>{" "}
              thought constant speed meant zero acceleration.
            </>
          )}
        </h2>
        <div className={styles.diagram}>
          <SatelliteOrbit
            playing={playing}
            onFinish={() => setPlaying(false)}
            showVectors={answer !== null && isCorrect(answer)}
          />
          {question ? (
            <button
              type="button"
              className="absolute inset-0 rounded-lg motion-reduce:hidden"
              onClick={play}
              aria-label="Replay satellite orbit"
            />
          ) : (
            // Extend the header button’s tap target to the orbit without a second tab stop.
            <label
              htmlFor={replayId}
              className="absolute inset-0 cursor-pointer motion-reduce:hidden"
            >
              <span className="sr-only">Replay satellite orbit</span>
            </label>
          )}
        </div>
        {question ? (
          <Answers answer={answer} onAnswer={setAnswer} labelId={labelId} />
        ) : (
          <Report onOpen={switchView} />
        )}
      </div>
    </div>
  );
}
