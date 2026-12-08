import type { Instrumentation } from "next";

// Errors thrown while rendering a page or running a route that nothing caught. API routes that catch
// their own errors report through `errorResponse` (src/lib/api-errors.ts) instead.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // The import must sit inside this check: the file is also built for the edge runtime, where
  // firebase-admin cannot load, and the bundler only drops the import when it is inside the branch.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { recordServerError } = await import("@/lib/error-reports-server");
      await recordServerError(
        error,
        `${context.routeType} ${context.routePath}`,
        request.path.split("?")[0],
      );
    } catch {
      // Reporting must never add a second failure to a request that already failed.
    }
  }
};
