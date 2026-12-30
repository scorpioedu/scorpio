"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { HouseIcon as AnimatedHouse } from "@animateicons/react/lucide/house-icon";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import { Logo } from "@/components/ui/logo";
import styles from "./not-found.module.css";

function FallingApple() {
  return (
    <div aria-hidden="true" className={styles.illustration}>
      <svg viewBox="-320 -400 640 420" className="block w-full" fill="currentColor">
        <g fontSize="299" fontWeight="640">
          <text x="-120" textAnchor="end">
            4
          </text>
          <text x="133">4</text>
        </g>
        <g
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-accent-foreground"
        >
          <path
            d="M-70 -306v70 M-39 -383v118 M2 -332v39 M46 -391v106 M78 -348v33 M114 -305v62"
            strokeWidth="2.2"
            strokeDasharray="1 6"
            opacity=".77"
          />
          <path d="M-122 -296v84m-9 -11 9 11 9 -11" strokeWidth="2.6" />
        </g>
      </svg>
    </div>
  );
}

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:h-21 sm:px-8">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          aria-label="Scorpio home"
        >
          <Logo size={22} aria-hidden="true" />
          <span className="font-inter text-[18px] font-black tracking-tight">Scorpio</span>
        </Link>
        <ModeToggle />
      </header>

      <main className={styles.main}>
        <FallingApple />
        <h1 className="mt-10 text-4xl leading-[1.1] font-[550] tracking-[-0.045em] sm:mt-11 sm:text-5xl">
          <span className="sr-only">404 — </span>Page not found
        </h1>
        <p className="mt-3 text-[17px] text-muted-foreground sm:text-xl">
          This link may be out of date.
        </p>
        <div className="mt-8 flex w-full max-w-80 flex-wrap justify-center gap-3 sm:mt-9 sm:max-w-[338px]">
          <Button asChild className="h-12.5 flex-[1.1] gap-3 text-base">
            <Link href="/">
              <ClickIcon icon={AnimatedHouse} aria-hidden="true" />
              Back home
            </Link>
          </Button>
          <Button
            variant="secondary"
            className="h-12.5 flex-1 gap-3 text-base"
            onClick={() => {
              if (window.history.length > 1) router.back();
              else router.push("/");
            }}
          >
            <ClickIcon icon={AnimatedArrowLeft} aria-hidden="true" />
            Go back
          </Button>
        </div>
      </main>

      <footer className="flex min-h-16 items-center justify-center text-[15px] text-muted-foreground sm:min-h-21">
        To reason is human.
      </footer>
    </div>
  );
}
