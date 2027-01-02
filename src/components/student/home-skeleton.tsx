import { Skeleton } from "@/components/ui/skeleton";
import { WEEKS } from "@/lib/submission-activity";

export const homeWidth = "mx-auto w-full max-w-[1098px]";
export const homeColumns =
  "grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-7 xl:gap-12";
export const homePanel =
  "flex min-w-0 flex-col justify-between gap-5 border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7 xl:pl-12";

function Rows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="flex h-[62px] items-center gap-3">
      <Skeleton className="size-8 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className={i === 1 ? "h-3.5 w-2/5" : "h-3.5 w-3/5"} />
        <Skeleton className="h-3 w-20" />
      </div>
      <Skeleton className="h-3 w-14" />
    </div>
  ));
}

export function StudentHomeSkeleton() {
  return (
    <div role="status" aria-label="Loading student home" aria-busy="true" className={homeWidth}>
      <div className="mt-4 mb-6 flex flex-col items-start gap-x-5 gap-y-2 md:mt-1 lg:flex-row lg:items-center">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-6 w-52" />
      </div>
      <div aria-hidden className="mb-6 rounded-[17px] bg-card px-4 pt-4 pb-3 sm:px-[22px]">
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-1 lg:grid-cols-8">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex h-10 flex-col justify-center gap-2">
              <Skeleton className="h-3 w-10" />
              <Skeleton className="h-1.5 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className={homeColumns}>
        <div>
          <Skeleton className="my-3 h-4 w-16" />
          <div className="flex min-h-[76px] items-center justify-between gap-3 max-sm:flex-col max-sm:items-stretch max-sm:pt-2 max-sm:pb-4">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-4/5 max-w-56" />
              <Skeleton className="h-3 w-3/5 max-w-40" />
            </div>
            <Skeleton className="h-9 w-24 rounded-full max-sm:h-11 max-sm:w-full" />
          </div>
          <Rows count={2} />
          <div className="mt-5 border-t pt-6">
            <Skeleton className="mb-4 h-4 w-36" />
            <Rows count={3} />
          </div>
        </div>
        <div className={homePanel}>
          <div>
            <Skeleton className="mt-2 h-4 w-20" />
            <div className="grid grid-cols-[44%_1fr] items-center gap-4">
              <Skeleton className="mx-auto aspect-square w-full max-w-36 rounded-full [mask-image:radial-gradient(circle,transparent_50%,black_51%)]" />
              <div className="space-y-6">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          </div>
          <div className="border-t pt-6">
            <Skeleton className="mb-6 h-4 w-24" />
            <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
              {Array.from({ length: WEEKS * 7 }, (_, i) => (
                <span key={i} className="aspect-square rounded-[3px] bg-foreground/[.07]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
