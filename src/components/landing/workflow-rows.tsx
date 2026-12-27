import { apUnits } from "@/data/ap";
import { CURRICULA, hasContent } from "@/data/curricula";
import { type HowStep, HowItWorksSteps } from "./how-it-works-steps";
import reveal from "./home-reveal.module.css";
import { Section, Split, statement } from "./split-kit";

/** A block on a 30° ramp with gravity split into its two parts, drawn in theme colors. */
function InclineDiagram() {
  return (
    <svg
      viewBox="0 0 120 76"
      className="mx-auto h-20 w-auto text-foreground sm:h-28"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 70 H114 V8 Z" strokeOpacity="0.5" />
      <path d="M24 70 A18 18 0 0 0 21.6 61" strokeOpacity="0.5" />
      <text x="27" y="67" fontSize="8" fill="currentColor" stroke="none" opacity="0.7">
        30°
      </text>
      <g transform="translate(62 37.8) rotate(-29.9)">
        <rect
          x="-10"
          y="-12"
          width="20"
          height="12"
          rx="1.5"
          className="fill-card"
          strokeWidth="1.2"
        />
      </g>
      {/* mg straight down, then its components along and into the ramp */}
      <g className="text-primary" stroke="currentColor" strokeWidth="1.4">
        <path d="M65 33 V55" />
        <path d="M62 52 L65 56 L68 52" />
        <path d="M65 33 L55.5 38.5" strokeDasharray="2 2" strokeOpacity="0.8" />
        <path d="M65 33 L74.5 49.5" strokeDasharray="2 2" strokeOpacity="0.8" />
      </g>
      <text x="54" y="62" fontSize="8" className="fill-primary" stroke="none" fontWeight="600">
        mg
      </text>
    </svg>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

/** A small window frame so each preview reads as a screen in Scorpio, not a diagram. */
function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background text-sm shadow-sm">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-muted-foreground/25" />
          ))}
        </span>
        <span className="ml-2 text-xs text-muted-foreground">{title}</span>
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </div>
  );
}

const physics1 = CURRICULA[0];
const plannedUnits = apUnits(physics1.apCourse).slice(0, 3);
const planDates = ["Sep 2", "Sep 22", "Oct 13"];

const reteach = [
  ["Friction drawn the wrong way", 8],
  ["Mass mixed up with weight", 5],
  ["Net force skipped", 3],
] as const;

const steps: HowStep[] = [
  {
    who: "You",
    label: "Plan",
    title: "Pick a course and plan it",
    text: "All four AP Physics courses are written, unit by unit. Put the units on your calendar and move them if you fall behind.",
    preview: (
      <Screen title="Courses">
        <div className="grid grid-cols-1 gap-1.5">
          {CURRICULA.filter(hasContent).map((c, i) => (
            <div
              key={c.id}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${i === 0 ? "border-primary/50 bg-primary/5 font-semibold text-primary" : "border-border"}`}
            >
              <span className="truncate">{c.name.replace("Electricity and Magnetism", "E&M")}</span>
              <span className="shrink-0 text-xs font-normal text-muted-foreground">
                {apUnits(c.apCourse).length} units
              </span>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs text-muted-foreground">Your calendar</p>
        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 sm:grid-cols-[3.5rem_1fr]">
          {plannedUnits.map((u, i) => (
            <div key={u.unit} className="contents">
              <span className="text-xs text-muted-foreground">{planDates[i]}</span>
              <span
                className={`w-fit max-w-full rounded-md px-2 py-0.5 text-xs font-semibold sm:truncate ${i === 1 ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}
              >
                <span className="max-sm:sr-only">Unit </span>
                {u.unit} · {u.title}
              </span>
            </div>
          ))}
        </div>
      </Screen>
    ),
  },
  {
    who: "You",
    label: "Assign",
    title: "Assign a problem set",
    text: "Choose a class and a due date. Students join with a class code, so there are no accounts to set up for them.",
    preview: (
      <Screen title="New assignment">
        <p className="text-base font-semibold">Newton’s second law</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Unit 2 · {physics1.name} · 12 problems
        </p>
        <div className="mt-3">
          <Line label="Class" value="Period 3" />
          <Line label="Due" value="Fri, Sep 26" />
          <Line
            label="Class code"
            value={
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono tracking-wider">
                K7Q29P
              </span>
            }
          />
        </div>
        <p className="mt-4 rounded-lg bg-primary px-3 py-2 text-center font-semibold text-primary-foreground">
          Assign
        </p>
      </Screen>
    ),
  },
  {
    who: "Scorpio",
    label: "Mark",
    title: "Marks answers as students work",
    text: "Numeric and multiple-choice answers are marked on submit. A wrong answer is told which idea went wrong, from a list written by people. No AI.",
    preview: (
      <Screen title="Student view">
        <div className="rounded-lg bg-muted/60 p-3">
          <InclineDiagram />
          <p className="mt-2 text-xs leading-snug text-muted-foreground">
            A 2 kg block slides down a 30° ramp with μ = 0.2. Find its acceleration.
          </p>
        </div>
        <p className="ml-auto mt-3 w-fit max-w-[88%] rounded-lg rounded-br-sm bg-muted px-3 py-2">
          2.94 m/s² <span className="text-muted-foreground">· not yet</span>
        </p>
        <p className="mt-2 w-fit max-w-[94%] rounded-lg rounded-bl-sm border border-primary/20 bg-primary/5 px-3 py-2">
          <span className="font-semibold text-primary">Mix-up</span> · Normal force taken as mg. On
          a ramp the surface pushes back with mg cos θ.
        </p>
      </Screen>
    ),
  },
  {
    who: "Scorpio",
    label: "Reteach",
    title: "Tells you what to reteach",
    text: "The class’s most common mix-ups, by how many students made them, so you know where to start the next lesson.",
    preview: (
      <Screen title="Reteach list · Period 3">
        <div className="space-y-4">
          {reteach.map(([label, n], i) => (
            <div key={label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className={i === 0 ? "font-semibold" : ""}>{label}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{n} of 24</span>
              </div>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span
                  className={`block h-full rounded-full ${i === 0 ? "bg-primary" : "bg-primary/45"}`}
                  style={{ width: `${(n / 24) * 100}%` }}
                />
              </span>
            </div>
          ))}
        </div>
        <p className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">
          18 of 24 submitted · 61% right first try
        </p>
      </Screen>
    ),
  },
];

export function WorkflowRows() {
  return (
    <Section id="features" labelledBy="features-heading">
      <div data-scroll-reveal className={reveal.stagger}>
        <Split id="features-heading" heading="How it works">
          <p className={statement}>
            You assign, Scorpio marks
            <span className="block text-muted-foreground">Then it tells you what to reteach.</span>
          </p>
        </Split>
      </div>
      <div data-scroll-reveal className="mt-9 sm:mt-20">
        <HowItWorksSteps steps={steps} />
      </div>
    </Section>
  );
}
