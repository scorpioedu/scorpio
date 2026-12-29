import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ModeToggle } from "@/components/mode-toggle";
import styles from "./auth-split.module.css";

export function AccountHeading({
  children,
  description,
}: {
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <header className="mb-6">
      <h1 className="break-words font-inter text-3xl font-bold tracking-tight sm:text-4xl">
        {children}
      </h1>
      {description && (
        <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </header>
  );
}

export function AuthSplit({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  const panelWidth = wide ? "max-w-lg" : "max-w-[25rem]";

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <main className="flex min-w-0 flex-col">
        <div className="flex items-center justify-between px-6 py-4 sm:px-8 sm:py-6 [@media(max-height:40rem)_and_(width<64rem)]:py-2">
          <Link
            href="/"
            aria-label="Scorpio home"
            className="inline-flex min-h-11 items-center gap-2 font-inter text-xl font-black tracking-tight transition-opacity hover:opacity-75"
          >
            <Logo size={22} aria-hidden="true" />
            Scorpio
          </Link>
          <ModeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-5 sm:px-10 lg:pb-16 [@media(max-height:40rem)_and_(width<64rem)]:py-1">
          <div className={`${styles.panel} w-full min-w-0 ${panelWidth}`}>{children}</div>
        </div>
        <div className="px-6 pt-4 sm:px-10 lg:hidden [@media(max-height:40rem)]:pt-1">
          <div className={`mx-auto flex items-center justify-between gap-4 ${panelWidth}`}>
            <p className="text-[clamp(1.5rem,7.5vw,2.5rem)] font-medium leading-[1.02] tracking-[-0.045em]">
              To reason <span className="block">is human.</span>
            </p>
            <div className={styles.miniature} aria-hidden="true" />
          </div>
        </div>
      </main>
      <aside className="sticky top-0 hidden h-dvh overflow-hidden border-l border-border/60 bg-muted/20 p-10 lg:block">
        <p className="relative z-10 text-right text-[clamp(1.85rem,2.7vw,2.5rem)] font-medium leading-[1.08] tracking-[-0.04em]">
          To reason is human.
        </p>
        <div className={styles.sculpture} aria-hidden="true" />
      </aside>
    </div>
  );
}
