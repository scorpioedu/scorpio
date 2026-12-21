import { Skeleton } from "@/components/ui/skeleton";

export function FormSkeleton({ fields, label }: { fields: 1 | 2 | 4; label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="mt-7 space-y-4">
      {fields > 1 && <Skeleton className="h-10 rounded-full" />}
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className={index % 2 ? "h-3 w-20" : "h-3 w-28"} />
          <Skeleton className="h-11 rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-11 rounded-full bg-primary/15" />
      <Skeleton className="mx-auto h-3 w-2/5" />
    </div>
  );
}
