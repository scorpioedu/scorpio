import { Skeleton } from "@/components/ui/skeleton";

function FieldPlaceholder({ short }: { short: boolean }) {
  return (
    <div className="space-y-2">
      <Skeleton className={short ? "h-3.5 w-14" : "h-3.5 w-20"} />
      <Skeleton className="h-10 rounded-full" />
    </div>
  );
}

export function FormSkeleton({
  fields,
  label,
  access = false,
}: {
  fields: 1 | 2 | 3 | 4;
  label: string;
  access?: boolean;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      data-auth-loading=""
      className="space-y-5"
    >
      {fields > 1 && !access && <Skeleton className="mb-6 h-10 rounded-full" />}
      <div
        className={access ? "grid gap-4 sm:grid-cols-2" : fields === 2 ? "space-y-5" : "space-y-4"}
      >
        {Array.from({ length: fields }, (_, index) => (
          <FieldPlaceholder key={index} short={index % 2 === 0} />
        ))}
      </div>
      {access && <Skeleton className="h-9 w-3/4" />}
      {(access || fields === 3) && <Skeleton className="h-5 w-32" />}
      <Skeleton className="h-10 rounded-full bg-primary/15 dark:bg-primary/20" />
      {fields === 3 && <Skeleton className="mx-auto h-3 w-2/3" />}
      <Skeleton className="mx-auto h-4 w-2/5" />
    </div>
  );
}

export function InviteActionsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Checking your account…"
      data-auth-loading=""
      className="grid gap-3"
    >
      <Skeleton className="h-10 rounded-full bg-primary/15 dark:bg-primary/20" />
      <Skeleton className="h-10 rounded-full" />
    </div>
  );
}
