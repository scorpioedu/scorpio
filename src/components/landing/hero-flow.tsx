"use client";

import { ArrowDown, ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./hero-flow.module.css";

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

function SatelliteOrbit({ showVectors, playing, onFinish }: DiagramProps) {
  const globe = useId();
  return (
    <svg
      viewBox="30 0 380 158"
      className={styles.loop}
      data-playing={playing}
      role="img"
      aria-label="A satellite orbits Earth clockwise at constant speed. The marked point is at the far right of the orbit."
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <clipPath id={globe}>
          <circle r="39" />
        </clipPath>
      </defs>
      <g stroke="var(--foreground)" strokeWidth="1.6" opacity=".48">
        <path d="M34 38h10m-5-5v10m356 74h8m-4-4v8M108 140h6m-3-3v6M369 15h6m-3-3v6" />
        <circle cx="150" cy="65" r="1" />
        <circle cx="282" cy="106" r="1" />
      </g>
      <ellipse cx="220" cy="79" rx="140" ry="56" strokeDasharray="4 6" opacity=".64" />
      <path
        className={styles.cue}
        d="M100 108A140 56 0 0 1 95 54m-1 13 1-13-13 3"
        strokeWidth="3.2"
      />
      <g transform="translate(220 79) scale(.91)">
        <circle r="44" opacity=".2" strokeWidth="1.5" />
        <circle r="39" fill="var(--card)" />
        <g clipPath={`url(#${globe})`} stroke="none" fill="currentColor">
          <circle r="39" opacity=".16" />
          {/* The Americas, with Greenland and the Atlantic in view. */}
          <path d="M-41-26L-20-38 -8-34 -4-30 -11-24 -4-21 1-27 11-20 8-13 1-12 -6-6 -5-1 -10-4 -14 0 -8 6 -3 7 -2 11 -8 9 -17 3 -24-5 -26-12 -37-14Z" />
          <path d="M-6 7L3 4 10 9 20 12 17 20 11 23 7 31 -1 39 -4 33 -3 24 -10 16Z" />
          <path d="M6-36L23-35 19-28 11-24Z M38-13L30-10 26-2 32 5 32 18 42 12Z" />
          <path d="M-16-39C14-21 19 17 -8 40H44V-39Z" fill="var(--card)" opacity=".42" />
        </g>
        <circle r="39" strokeWidth="1.6" />
      </g>
      <circle cx="360" cy="79" r="4" fill="currentColor" stroke="var(--card)" />
      {/* Project uniform circular motion into an ellipse. The inverse transforms keep
          the satellite at its original proportions and orientation. */}
      <g transform="translate(220 79) scale(1 .4)">
        <g
          className={styles.orbit}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) onFinish();
          }}
        >
          <g transform="translate(140 0)">
            <g className={styles.stabilizer}>
              <g transform="scale(1 2.5) rotate(-20) scale(.94)">
                <path d="M-15 0h30" strokeWidth="4" />
                {[-34, 13].map((x) => (
                  <g key={x} transform={`translate(${x} -7)`}>
                    <rect width="21" height="14" rx="2" fill="currentColor" />
                    <path d="M7 0v14m7-14v14M0 7h21" stroke="var(--card)" strokeWidth="1.2" />
                  </g>
                ))}
                <rect
                  x="-8"
                  y="-10"
                  width="16"
                  height="20"
                  rx="3"
                  fill="var(--card)"
                  stroke="var(--foreground)"
                />
                <path d="M-4-5h8M-4 0h8M0 10v4" stroke="var(--foreground)" />
                <path d="M-7 18Q0 9 7 18Z" fill="currentColor" />
              </g>
            </g>
          </g>
        </g>
      </g>
      {showVectors && !playing && (
        <g className="text-emerald-700 dark:text-emerald-300" strokeWidth="3.5">
          <path d="M317 79h-46m8-8-8 8 8 8M360 106v42m-8-8 8 8 8-8" />
          <g fill="currentColor" stroke="none" fontStyle="italic" fontSize="22">
            <text x="285" y="68">
              a
            </text>
            <text x="371" y="134">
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
              className={`h-[15px] flex-1 rounded-[3px] ${index < MISSED_ACCELERATION ? "bg-current" : "bg-foreground/24"}`}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs font-medium @xs:text-[13px] @min-[38rem]:text-sm">
          <span>{MISSED_ACCELERATION} chose zero</span>
          <span className="text-muted-foreground">
            {CLASS_SIZE - MISSED_ACCELERATION} chose inward
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-border pt-3 @min-[38rem]:flex-row @min-[38rem]:items-center @min-[38rem]:justify-between @min-[38rem]:gap-4">
        <p className="max-w-[40ch] text-pretty text-[15px] leading-snug text-muted-foreground">
          How can a satellite accelerate without speeding up?
        </p>
        <button
          type="button"
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-current/40 bg-primary/10 px-4 text-sm font-semibold hover:bg-primary/20"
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
    setAnswer(null);
    setQuestion(!question);
  }

  return (
    <div className="@container">
      <div
        className={styles.card}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") play();
        }}
      >
        {question && (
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
          className="max-w-[38ch] text-balance text-[clamp(1.3rem,4.4cqw,1.75rem)] font-[540] leading-[1.16] tracking-[-0.033em] text-card-foreground outline-none"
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
          <button
            type="button"
            className="absolute inset-0 rounded-lg motion-reduce:hidden"
            onClick={play}
            aria-label="Replay satellite orbit"
          />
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
