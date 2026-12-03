import { cn } from "@/lib/utils";

/**
 * The auth pages' field lines, small, with light running along them. Pure CSS, so it
 * renders on the server and in Suspense fallbacks; reduced motion gets still lines.
 */
const LINES = Array.from({ length: 7 }, (_, i) => {
  const t = i / 6;
  // Same curve family as FieldLines in auth-split, scaled into a 48-unit box.
  const f = (n: number) => n.toFixed(1);
  return `M 0 ${f(15.7 * t)} C 16.6 ${f(2.3 + 9.6 * t)}, 31.5 ${f(9.9 + 12.4 * t)}, 48 ${f(20.7 + 26.5 * t)}`;
});

const SIZES = { sm: "size-5", md: "size-10", lg: "size-16" } as const;

export function LineLoader({
  size = "md",
  label,
  className,
}: {
  size?: keyof typeof SIZES;
  /** Shown under the lines, and read out. Without it, screen readers hear "Loading". */
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col items-center justify-center gap-3", className)}
    >
      <svg
        viewBox="-2 -2 52 52"
        className={cn(SIZES[size], "shrink-0 overflow-visible text-primary")}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        aria-hidden="true"
      >
        {LINES.map((d) => (
          <path key={`b${d}`} d={d} strokeWidth={size === "sm" ? 2.4 : 1.4} strokeOpacity={0.2} />
        ))}
        {LINES.map((d, i) => (
          <path
            key={`f${d}`}
            d={d}
            pathLength={1}
            strokeWidth={size === "sm" ? 3.2 : 2}
            className="line-flow"
            style={{ animationDelay: `${i * 0.09}s` }}
          />
        ))}
      </svg>
      {label ? (
        <p className="text-sm text-muted-foreground">{label}</p>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );
}
