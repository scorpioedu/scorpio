import { Earth } from "lucide-react";

import { GeminiLogo } from "@/components/ui/brand-logos";
import { ClaudeLogo } from "@/components/ui/claude-logo";
import { CompassLogo } from "@/components/ui/compass-logo";
import { activeProviderInfo } from "@/lib/ai/provider-info";
import { cn } from "@/lib/utils";

/**
 * Scorpio, its AI provider and the planet joined in a triangle: the three things every AI feature
 * has to answer to. The AI corner follows the provider switch (src/lib/ai/provider-info.ts), so the
 * Claude mark only shows when Claude is what actually runs.
 *
 * `compact` is the figure alone (a label for small spaces); the default adds one line per side.
 */
export function AwarenessTriangle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const provider = activeProviderInfo();
  const aiName = provider.id === "claude" ? "Claude" : "Gemini";

  const sides = [
    {
      pair: `Scorpio and ${aiName}`,
      text: "AI stays off until a teacher turns it on for a class, and it gives hints, not answers.",
    },
    {
      pair: `${aiName} and the planet`,
      text: "Every hint uses electricity, and cooling the servers can use water.",
    },
    {
      pair: "Scorpio and the planet",
      text: "We estimate that cost, show it openly, and keep lessons and practice working with no AI at all.",
    },
  ];

  const figure = (
    <div
      role="img"
      aria-label={`A triangle joining Scorpio, ${aiName} and the planet`}
      className={cn(
        "relative mx-auto w-full shrink-0",
        compact ? "max-w-[13rem]" : "max-w-[15rem]",
      )}
      style={{ aspectRatio: "240 / 214" }}
    >
      <svg
        viewBox="0 0 240 214"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 size-full text-muted-foreground/50"
      >
        <path
          d="M120 40 L40 160 L200 160 Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <Corner x={120} y={40} label="Scorpio">
        <CompassLogo className="size-6 text-foreground" />
      </Corner>
      <Corner x={40} y={160} label={aiName}>
        {provider.id === "claude" ? (
          <ClaudeLogo className="size-6 text-[#D97757]" />
        ) : (
          <GeminiLogo className="size-6 text-foreground" />
        )}
      </Corner>
      <Corner x={200} y={160} label="The planet">
        <Earth className="size-6 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      </Corner>
    </div>
  );

  if (compact) return <div className={className}>{figure}</div>;

  return (
    <figure
      className={cn(
        "grid items-center gap-6 rounded-xl border border-border/50 p-5 sm:grid-cols-[15rem_1fr] sm:gap-8 sm:p-6",
        className,
      )}
    >
      {figure}
      <figcaption className="space-y-3">
        <p className="text-sm font-medium text-foreground">
          Three things every AI feature answers to
        </p>
        <dl className="space-y-2.5">
          {sides.map((side) => (
            <div key={side.pair}>
              <dt className="text-xs font-medium text-foreground">{side.pair}</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">{side.text}</dd>
            </div>
          ))}
        </dl>
      </figcaption>
    </figure>
  );
}

/** One corner: a round badge centred on (x, y) of the 240 x 214 figure, with its name below. */
function Corner({
  x,
  y,
  label,
  children,
}: {
  x: number;
  y: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="absolute flex -translate-x-1/2 flex-col items-center gap-1.5"
      style={{ left: `${(x / 240) * 100}%`, top: `${((y - 24) / 214) * 100}%` }}
    >
      <span className="flex size-12 items-center justify-center rounded-full border border-border bg-background">
        {children}
      </span>
      <span className="whitespace-nowrap text-xs font-medium text-foreground">{label}</span>
    </div>
  );
}
