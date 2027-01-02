import { Skeleton } from "@/components/ui/skeleton";

export function ActivitySkeleton() {
  return (
    <div aria-hidden className="mt-5 space-y-3">
      <div className="flex justify-between">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-3 w-6" />
        ))}
      </div>
      <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
        {Array.from({ length: 126 }, (_, i) => (
          <span key={i} className="aspect-square rounded-[4px] bg-foreground/[.07]" />
        ))}
      </div>
      <div className="flex justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-28" />
      </div>
    </div>
  );
}

export function GradingSkeleton() {
  return (
    <div className="mt-5 grid grid-cols-[44%_minmax(0,1fr)] items-center gap-3 sm:gap-6">
      <div className="relative mx-auto aspect-square w-full max-w-48">
        <Skeleton className="absolute inset-[5%] rounded-full [mask-image:radial-gradient(circle,transparent_51%,black_52%)]" />
        <Skeleton className="absolute left-1/4 top-[42%] h-[16%] w-1/2" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  );
}

function HomeRows({ round = false }: { round?: boolean }) {
  return (
    <div className="mt-2 space-y-1">
      {["w-1/2", "w-2/3", "w-2/5"].map((width) => (
        <div key={width} className="flex h-[72px] items-center gap-3.5">
          <Skeleton className={round ? "size-9 rounded-full" : "size-9 rounded-xl"} />
          <div className="flex-1 space-y-2">
            <Skeleton className={`h-3.5 ${width}`} />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-3 w-12" />
        </div>
      ))}
    </div>
  );
}
function Heading() {
  return (
    <div className="flex h-7 items-center justify-between">
      <Skeleton className="h-5 w-2/5" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="grid gap-x-10 gap-y-6 rounded-[22px] bg-card/95 px-4 py-6 sm:px-7 lg:grid-cols-[1.23fr_1fr]">
        <div>
          <Heading />
          <HomeRows round />
        </div>
        <div className="border-t pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <Heading />
          <GradingSkeleton />
        </div>
      </div>
      <div className="grid items-start gap-x-10 gap-y-8 pt-3 sm:px-7 lg:grid-cols-[1.23fr_1fr]">
        <div>
          <Heading />
          <HomeRows />
        </div>
        <div className="lg:pl-8">
          <Heading />
          <ActivitySkeleton />
        </div>
      </div>
    </div>
  );
}
