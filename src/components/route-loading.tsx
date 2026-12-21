import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const panel = "min-w-0 rounded-xl border border-border/80 bg-card";
const widths = ["w-2/3", "w-1/2", "w-4/5", "w-3/5", "w-2/5", "w-3/4"];

function Rows({ count = 5, table = false }: { count?: number; table?: boolean }) {
  return (
    <div className="divide-y divide-border/70">
      {table && (
        <div className="flex justify-between bg-muted/40 px-5 py-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-14" />
        </div>
      )}
      {widths.slice(0, count).map((width) => (
        <div key={width} className="flex items-center gap-3 px-4 py-4 sm:px-5">
          <Skeleton className={table ? "size-4 rounded" : "size-9 rounded-lg"} />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={cn("h-3.5 max-w-72", width)} />
            <Skeleton className="h-2.5 w-1/3 max-w-32" />
          </div>
          {table && (
            <>
              <Skeleton className="hidden h-3 w-[16%] sm:block" />
              <Skeleton className="hidden h-3 w-[12%] md:block" />
            </>
          )}
          <Skeleton className="h-5 w-14 rounded-full sm:w-20" />
        </div>
      ))}
    </div>
  );
}

function Metrics() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cn(panel, "space-y-3 p-4")}>
          <Skeleton className="h-3 w-2/3 max-w-28" />
          <Skeleton className="h-6 w-1/3 max-w-16" />
        </div>
      ))}
    </div>
  );
}

function TextBlock() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-3/5" />
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn(panel, "overflow-hidden")}>
      <div className="flex items-center justify-between border-b bg-muted/30 px-5 py-4">
        <Skeleton className="h-4 w-1/3 max-w-36" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      {children}
    </div>
  );
}

export type LoadingLayout =
  | "dashboard"
  | "grading"
  | "study"
  | "report"
  | "list"
  | "table"
  | "rows"
  | "compact"
  | "records"
  | "reader"
  | "editor"
  | "practice"
  | "chat"
  | "cards"
  | "invite"
  | "actions";

function Content({ layout }: { layout: LoadingLayout }) {
  switch (layout) {
    case "actions":
      return (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-12 w-full rounded-full sm:w-44" />
          <Skeleton className="h-12 w-full rounded-full sm:w-32" />
        </div>
      );
    case "invite":
      return (
        <div className="mx-auto w-full max-w-md space-y-6">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-3/4" />
          <TextBlock />
          <Content layout="actions" />
        </div>
      );
    case "compact":
      return <Rows count={2} />;
    case "rows":
      return <Rows />;
    case "records":
      return <Rows table />;
    case "table":
    case "list":
      return (
        <Panel>
          <Rows table={layout === "table"} />
        </Panel>
      );
    case "grading":
      return (
        <div className="space-y-3 p-5">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/5" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
          <Skeleton className="h-4 w-2/5" />
        </div>
      );
    case "dashboard":
      return (
        <>
          <Metrics />
          <Panel>
            <Content layout="grading" />
          </Panel>
          <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
            <div className="grid gap-5">
              <Panel>
                <Rows count={2} />
              </Panel>
              <Panel>
                <Rows count={3} />
              </Panel>
            </div>
            <Panel>
              <Rows count={3} />
            </Panel>
          </div>
        </>
      );
    case "report":
      return (
        <>
          <Metrics />
          <Panel>
            <Rows table />
          </Panel>
        </>
      );
    case "cards":
    case "study":
      return (
        <>
          <div
            className={cn(
              "grid gap-4",
              layout === "study" ? "lg:grid-cols-[3fr_2fr]" : "sm:grid-cols-2 lg:grid-cols-3",
            )}
          >
            {widths.slice(0, layout === "study" ? 2 : 6).map((width) => (
              <div key={width} className={cn(panel, "space-y-5 p-5")}>
                <Skeleton className="size-9 rounded-xl" />
                <Skeleton className={cn("h-5", width)} />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-7 w-24 rounded-full" />
              </div>
            ))}
          </div>
          {layout === "study" && (
            <Panel>
              <Rows count={3} />
            </Panel>
          )}
        </>
      );
    case "reader":
      return (
        <div className="mx-auto max-w-3xl space-y-8 p-5 sm:p-8">
          <Skeleton className="h-8 w-2/3" />
          <TextBlock />
          <TextBlock />
          <Skeleton className="h-5 w-2/5" />
          <TextBlock />
        </div>
      );
    case "editor":
    case "practice":
      return (
        <div
          className={cn(
            "mx-auto grid gap-5",
            layout === "practice" ? "max-w-3xl" : "lg:grid-cols-[2fr_1fr]",
          )}
        >
          <Panel>
            <div className="space-y-6 p-5">
              <TextBlock />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="ml-auto h-9 w-28 rounded-full" />
            </div>
          </Panel>
          {layout === "editor" && (
            <Panel>
              <Rows count={3} />
            </Panel>
          )}
        </div>
      );
    case "chat":
      return (
        <div className="flex h-dvh">
          <div className="hidden w-64 border-r bg-muted/20 md:block">
            <Rows />
          </div>
          <div className="mx-auto flex max-w-3xl flex-1 flex-col justify-center gap-6 px-5">
            <Skeleton className="mx-auto h-8 w-1/2" />
            <div className={cn(panel, "space-y-8 p-4")}>
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="ml-auto size-8 rounded-full" />
            </div>
          </div>
        </div>
      );
  }
}

/** Use the body alone when the page already has its own heading and controls. */
export function RouteLoading({
  label,
  layout,
  heading = false,
  className,
}: {
  label: string;
  layout: LoadingLayout;
  heading?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={cn("min-w-0 space-y-5 print:hidden", className)}
    >
      <span className="sr-only">{label}</span>
      {heading && (
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-1/2 max-w-56" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      )}
      <Content layout={layout} />
    </div>
  );
}
