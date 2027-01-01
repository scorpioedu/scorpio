import { installChunkRecovery, showReloadNotice } from "@/lib/chunk-recovery";
import { reportClientError } from "@/lib/report-client-error";

// Runs before the app becomes interactive. Errors that no error boundary catches (event handlers,
// timers, rejected promises) are sent to /api/error-report and show up under Admin → Errors.
try {
  window.addEventListener("error", (event) => {
    reportClientError(event.error ?? event.message, "window");
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportClientError(event.reason, "promise");
    // When the global error module itself fails, React cannot render its fallback.
    if (event.reason instanceof Error && event.reason.name === "ChunkLoadError") {
      showReloadNotice();
    }
  });
  if (process.env.NODE_ENV === "production") installChunkRecovery();
} catch {
  // Never let monitoring stop the app from starting.
}
