"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTopBarSlot } from "@/components/top-bar-slot";

interface WorkspaceHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Beside the title, before it (a course's badge). */
  leading?: ReactNode;
  children?: ReactNode;
}

/**
 * A page's title, description and buttons. On desktop inside the teacher or student layout the title
 * and buttons go up into the top bar (see AppTopBar), and the description stays as one quiet line
 * above the page. Elsewhere (phones, full-screen pages, the landing previews) it is a page header.
 */
export function WorkspaceHeader(props: WorkspaceHeaderProps) {
  const slot = useTopBarSlot();
  const isMobile = useIsMobile();
  const inBar = !!slot?.element && !isMobile;
  const setClaimed = slot?.setClaimed;

  useEffect(() => {
    if (!inBar || !setClaimed) return;
    setClaimed((count) => count + 1);
    return () => setClaimed((count) => count - 1);
  }, [inBar, setClaimed]);

  if (!inBar || !slot?.element) return <PageHeader {...props} />;

  const { title, description, leading, children } = props;
  return (
    <>
      {createPortal(
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {leading && (
              <span className="flex shrink-0 [&>span]:size-7 [&>span]:rounded-lg [&_svg]:size-4">
                {leading}
              </span>
            )}
            <h1 className="min-w-0 truncate text-sm font-semibold text-foreground">{title}</h1>
          </div>
          {children && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{children}</div>
          )}
        </>,
        slot.element,
      )}
      {description && (
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
    </>
  );
}

function PageHeader({ title, description, leading, children }: WorkspaceHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-4">
        {leading}
        <div className="min-w-0 space-y-1.5">
          <h1 className="break-words text-3xl font-semibold tracking-tight">{title}</h1>
          {description && (
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      {/* Controls sit on the right whether or not they fit beside the title (sm:ml-auto keeps a
          wrapped row on the right too); on phones they stay left on their own row. */}
      {children && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end">
          {children}
        </div>
      )}
    </header>
  );
}

export function WorkspaceSummary({
  label,
  items,
}: {
  label: string;
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <dl
      aria-label={label}
      className={`grid gap-px overflow-hidden rounded-2xl border border-border bg-border ${items.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 space-y-1 bg-card px-4 py-3 sm:px-5">
          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd className="break-words text-lg font-semibold tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
