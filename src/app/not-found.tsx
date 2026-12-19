"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { HouseIcon as AnimatedHouse } from "@animateicons/react/lucide/house-icon";
import { FieldLines } from "@/components/landing/field-lines";
import intro from "@/components/landing/hero-intro.module.css";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import { Logo } from "@/components/ui/logo";

export default function NotFound() {
  const router = useRouter();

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
        <ModeToggle />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-8">
        <div
          style={{ "--d": 40 } as React.CSSProperties}
          className={`${intro.step} w-full max-w-xl rounded-3xl border border-border/80 bg-card/95 p-8 shadow-lg shadow-black/[0.03] backdrop-blur-sm dark:shadow-black/25 sm:p-11`}
        >
          <div className="mb-6 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium tracking-wide text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              Page not found
            </span>
            <span className="rounded-lg border border-border/70 bg-muted/70 px-3 py-1 font-mono text-xs font-semibold tracking-wider text-muted-foreground">
              404
            </span>
          </div>

          <h1 className="text-[clamp(1.75rem,3.4vw,2.35rem)] font-medium leading-[1.1] tracking-[-0.04em] text-foreground">
            This page doesn&apos;t exist.
          </h1>
          <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
            The link may be out of date, or the page may have moved.
          </p>

          <div className="mt-8 flex flex-col gap-3 border-t border-border/60 pt-7 sm:flex-row">
            <Button
              asChild
              className="h-12 flex-1 gap-2 rounded-full px-6 text-[15px] font-medium shadow-sm shadow-primary/20"
            >
              <Link href="/">
                <ClickIcon icon={AnimatedHouse} className="size-4" />
                Back home
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-12 gap-2 rounded-full px-6 text-[15px] font-medium"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.push("/");
              }}
            >
              <ClickIcon icon={AnimatedArrowLeft} className="size-4" />
              Go back
            </Button>
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 pb-6 text-center">
        <p className="text-xs tracking-[-0.01em] text-muted-foreground/80">To reason is human.</p>
      </footer>
    </div>
  );
}
