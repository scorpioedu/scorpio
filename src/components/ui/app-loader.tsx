import { cn } from "@/lib/utils";

/**
 * Full-screen loading: the Scorpio mark, muted grey and alone on an empty screen, turning
 * slowly. It fades in only after a beat, so fast loads show nothing. Pure CSS, so it also
 * works in server-rendered Suspense fallbacks; reduced motion gets a still mark.
 */
export function AppLoader({
  label = "Loading",
  fullScreen = true,
  className,
}: {
  label?: string;
  /** Fill the viewport. Off, it fills its container (at least half the screen tall). */
  fullScreen?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex w-full items-center justify-center",
        fullScreen ? "min-h-dvh" : "min-h-[50vh]",
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      {/* Same geometry and stroke as <Logo>, so it is the exact mark from the header. */}
      <span className="app-loader">
        <svg
          viewBox="0 0 24 24"
          className="app-loader-spin size-7 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>
      </span>
    </div>
  );
}
