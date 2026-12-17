import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon as AnimatedChevronLeft } from "@animateicons/react/lucide/chevron-left-icon";
import { FieldLines } from "@/components/landing/field-lines";
import intro from "@/components/landing/hero-intro.module.css";
import { ModeToggle } from "@/components/mode-toggle";
import { ClickIcon } from "@/components/ui/click-icon";
import { Logo } from "@/components/ui/logo";

export function InviteCard({
  eyebrow,
  code,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  code?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-40 dark:opacity-50"
      >
        <FieldLines flip={false} />
      </div>

      <header className="relative z-10 flex items-center justify-between px-6 py-5 lg:px-10 lg:py-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          aria-label="Scorpio home"
        >
          <Logo size={22} aria-hidden="true" />
          <span className="font-inter text-[17px] font-black tracking-tight">Scorpio</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ClickIcon icon={AnimatedChevronLeft} className="h-4 w-4" />
            Home
          </Link>
          <ModeToggle />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-8">
        <div
          style={{ "--d": 40 } as React.CSSProperties}
          className={`${intro.step} w-full max-w-xl rounded-3xl border border-border/80 bg-card/95 p-8 shadow-lg shadow-black/[0.03] backdrop-blur-sm dark:shadow-black/25 sm:p-11`}
        >
          {(eyebrow || code) && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              {eyebrow ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium tracking-wide text-primary">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {eyebrow}
                </span>
              ) : (
                <span />
              )}
              {code && (
                <span className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-muted/70 px-3 py-1 font-mono text-xs text-muted-foreground">
                  <span>Code</span>
                  <span className="font-semibold tracking-wider text-foreground">{code}</span>
                </span>
              )}
            </div>
          )}

          <h1 className="break-words text-[clamp(1.75rem,3.4vw,2.35rem)] font-medium leading-[1.1] tracking-[-0.04em] text-foreground">
            {title}
          </h1>
          {description && (
            <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}

          {children && <div className="mt-8 border-t border-border/60 pt-7">{children}</div>}
        </div>
      </main>

      <footer className="relative z-10 px-6 pb-6 text-center">
        <p className="text-xs tracking-[-0.01em] text-muted-foreground/80">To reason is human.</p>
      </footer>
    </div>
  );
}
