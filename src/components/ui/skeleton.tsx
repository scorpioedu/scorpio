import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "rounded-md bg-foreground/[0.085] dark:bg-foreground/[0.12] motion-safe:animate-[pulse_2s_ease-in-out_2]",
        className,
      )}
      {...props}
    />
  );
}
