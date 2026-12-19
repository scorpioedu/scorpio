import { Fragment } from "react";
import Link from "next/link";
import { ClickIcon } from "@/components/ui/click-icon";
import { ChevronLeftIcon as AnimatedChevronLeft } from "@animateicons/react/lucide/chevron-left-icon";
import { Logo } from "@/components/ui/logo";
import { FieldLines } from "@/components/landing/field-lines";
import { BranchTree } from "@/components/landing/branch-tree";
import { ModeToggle } from "@/components/mode-toggle";
import intro from "./hero-intro.module.css";

const SLOGAN_WORDS = ["To", "reason", "is", "human."];

/** `side` is where the brand panel sits; login and sign up use opposite sides so they read as different pages. */
export function AuthSplit({
  children,
  wide = false,
  side = "right",
  visual = "field",
  activeRole = "student",
  step = 1,
}: {
  children: React.ReactNode;
  wide?: boolean;
  side?: "left" | "right";
  visual?: "field" | "tree";
  activeRole?: "student" | "teacher";
  step?: 1 | 2;
}) {
  const right = side === "right";
  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-background">
      {/* Brand panel */}
      <aside
        className={`relative hidden lg:flex flex-col justify-between overflow-hidden border-border/60 bg-muted/20 p-10 ${right ? "border-l lg:order-2" : "border-r"}`}
      >
        <p className="pointer-events-none relative z-10 ml-auto max-w-sm text-right text-[clamp(1.85rem,2.7vw,2.5rem)] font-medium leading-[1.08] tracking-[-0.04em] text-foreground">
          <span className="sr-only">To reason is human.</span>
          {SLOGAN_WORDS.map((word, i) => (
            <Fragment key={word}>
              {i > 0 && " "}
              <span
                aria-hidden="true"
                className={intro.word}
                style={{ "--d": 260, "--i": i } as React.CSSProperties}
              >
                {word}
              </span>
            </Fragment>
          ))}
        </p>

        {visual === "tree" ? (
          <BranchTree activeRole={activeRole} step={step} />
        ) : (
          <FieldLines flip={right} />
        )}
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col">
        <div className="flex items-center justify-between p-6 lg:p-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground/80 hover:text-foreground transition-colors"
          >
            <ClickIcon icon={AnimatedChevronLeft} className="h-4 w-4" />
            Home
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="flex items-center gap-2 text-foreground lg:hidden"
              aria-label="Scorpio home"
            >
              <Logo size={20} aria-hidden="true" />
              <span className="font-inter text-base font-black tracking-tight">Scorpio</span>
            </Link>
            <ModeToggle />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-8 lg:px-14 lg:pb-10">
          <div className={wide ? "w-full max-w-lg" : "w-full max-w-sm"}>{children}</div>
        </div>
        <p
          style={{ "--d": 320 } as React.CSSProperties}
          className={`${intro.step} px-6 pb-6 text-center text-xs tracking-[-0.01em] text-muted-foreground/80 lg:hidden`}
        >
          To reason is human.
        </p>
      </main>
    </div>
  );
}
