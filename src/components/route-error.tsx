"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { reportClientError } from "@/lib/report-client-error";

export type RouteErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

function subscribeConnection(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

function ChunkReload() {
  const online = useSyncExternalStore(
    subscribeConnection,
    () => navigator.onLine !== false,
    () => true,
  );
  return (
    <Button disabled={!online} onClick={() => window.location.reload()}>
      {online ? "Reload page" : "Reconnect to reload"}
    </Button>
  );
}

/**
 * Shared body for segment error boundaries. Shows a friendly message only:
 * the error message/stack can contain PII or internals, so the console gets
 * only the opaque digest (which correlates with the server log). The error
 * itself goes to Admin → Errors, where the server scrubs it before storing.
 */
export function RouteError({
  error,
  reset,
  scope,
  fullScreen = false,
}: RouteErrorProps & { scope: string; fullScreen?: boolean }) {
  const missingChunk = error?.name === "ChunkLoadError";
  useEffect(() => {
    console.error(`[route-error] ${scope}`, { digest: error.digest });
    reportClientError(error, `boundary ${scope}`);
  }, [error, scope]);

  return (
    <div
      className={
        fullScreen
          ? "grid min-h-dvh place-items-center bg-background p-4"
          : "grid place-items-center py-12"
      }
    >
      <Card className="w-full max-w-md" role="alert">
        <CardHeader>
          <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden="true" />
          <h1 className="break-words text-2xl font-semibold">
            {missingChunk ? "Part of this page couldn’t load" : "Something went wrong"}
          </h1>
          <CardDescription>
            {missingChunk
              ? "Copy any unsaved work before reloading the page."
              : "This page hit an unexpected problem. Your other work is safe. Try again, and if it keeps happening, reload the page."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {missingChunk ? <ChunkReload /> : <Button onClick={reset}>Try again</Button>}
        </CardContent>
      </Card>
    </div>
  );
}
