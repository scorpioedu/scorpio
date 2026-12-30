import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function TeacherTableLoading({
  gradebook = false,
  rowsOnly = false,
}: {
  gradebook?: boolean;
  rowsOnly?: boolean;
}) {
  const label = gradebook ? "Loading grades…" : "Loading assignments…";
  return (
    <div role="status" aria-label={label} aria-busy="true" className="min-w-0 print:hidden">
      {!rowsOnly && (
        <div
          className={cn(
            "mb-5 flex h-12 items-center justify-between gap-4",
            gradebook && "md:hidden",
          )}
        >
          <Skeleton className="h-6 w-1/2 max-w-56" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
      )}
      <div aria-hidden className={cn(!rowsOnly && "overflow-hidden rounded-2xl border bg-card")}>
        {!rowsOnly && (
          <div className="flex flex-wrap items-center gap-3 border-b px-4 py-4">
            <Skeleton className="h-10 w-1/3 rounded-full" />
            <Skeleton className="h-10 w-20 rounded-full" />
            <Skeleton className="h-10 w-24 rounded-full" />
            {gradebook && <Skeleton className="ml-auto h-10 w-32 rounded-full" />}
          </div>
        )}
        <div className={cn("h-10 border-b bg-muted/40", !gradebook && "max-md:hidden")} />
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            className={cn(
              "flex items-center gap-3 border-b last:border-0",
              gradebook ? "h-[72px] px-3 sm:px-5 lg:h-[64px]" : "h-[88px] md:h-20 md:px-5",
            )}
          >
            <Skeleton
              className={
                gradebook
                  ? "size-9 shrink-0 rounded-full max-[380px]:hidden"
                  : "hidden size-4 rounded md:block"
              }
            />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className={cn("h-3.5 max-w-72", i % 2 ? "w-3/5" : "w-4/5")} />
              <Skeleton className="h-2.5 w-1/3 max-w-32" />
            </div>
            <Skeleton className={cn("h-3 w-[16%]", gradebook && "hidden lg:block")} />
            <Skeleton className={cn("hidden h-3 w-[10%]", gradebook ? "lg:block" : "md:block")} />
            {gradebook && <Skeleton className="h-7 w-16 rounded-full sm:w-20" />}
            <Skeleton className="mx-1 size-6 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
