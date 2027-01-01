"use client";

import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { warmUpIntent, warmUpPath } from "@/lib/warm-up-intent";
import reveal from "./home-reveal.module.css";

const exploreGroups = [
  {
    title: "Product",
    items: [
      { label: "Features", href: "/features" },
      { label: "How it works", href: "/#features" },
      { label: "Pricing", href: "/pricing" },
      { label: "AI in Scorpio", href: "/features#ai" },
      { label: "Demos", href: "/demos" },
    ],
  },
  {
    title: "Resources",
    items: [
      { label: "Teacher resources", href: "/teachers/resources" },
      { label: "Research", href: "/research" },
      { label: "Sustainability", href: "/sustainability" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

const linkClass =
  "flex h-9 items-center gap-1 rounded-[6px] px-3 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:text-foreground";

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface SiteHeaderProps {
  activeSection?: string;
  /** Slide the header away while scrolling down and back on any scroll up. On by default. */
  autoHide?: boolean;
}

export function SiteHeader({ activeSection, autoHide = true }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [explore, setExplore] = useState<"hover" | "pinned" | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const exploreRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const activity = warmUpIntent(pathname.match(/^\/teachers\/resources\/([^/]+)$/)?.[1]);
  const directLinks = [
    { label: "Study", href: "/lessons" },
    { label: "Teacher demo", href: warmUpPath("/demos/teacher", activity?.slug) },
    { label: "Teacher access", href: warmUpPath("/request-access", activity?.slug) },
  ];
  const currentLink = directLinks.find(({ href }) => pathname.startsWith(href));
  const inExplore = isHomePage
    ? ["features", "pricing", "faq"].includes(activeSection ?? "")
    : !currentLink;

  useEffect(() => {
    if (!explore) return;
    const dismiss = (event: PointerEvent) => {
      if (!exploreRef.current?.contains(event.target as Node)) setExplore(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (exploreRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
      setExplore(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      window.clearTimeout(closeTimer.current);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [explore]);

  // Release the mobile sheet's focus trap if a tablet switches to the desktop layout.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const reset = () => {
      setMenuOpen(false);
      setExplore(null);
    };
    desktop.addEventListener("change", reset);
    return () => desktop.removeEventListener("change", reset);
  }, []);

  // A plain scroll listener: it reads the position on every event, so a quick reversal is never missed.
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const prev = lastY;
      lastY = y;
      setIsScrolled(y > 8);
      if (!autoHide) return;
      // Hide after scrolling down past the top; show again on any real scroll up.
      let next: boolean | null = null;
      if (y <= 120) next = false;
      else if (y > prev + 2) next = true;
      else if (y < prev - 2) next = false;
      if (next === null) return;
      setHidden(next);
      // Sticky bars under the header (the lesson contents) move up with it.
      if (next) document.documentElement.setAttribute("data-header-hidden", "");
      else document.documentElement.removeAttribute("data-header-hidden");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [autoHide]);

  // Leaving the page must not leave the "header hidden" flag behind for the next one.
  useEffect(() => () => document.documentElement.removeAttribute("data-header-hidden"), []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-transform duration-300 ease-out motion-reduce:transition-none",
        hidden && !explore && !menuOpen && "-translate-y-full focus-within:translate-y-0",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 border-b bg-background/75 backdrop-blur-md transition-[opacity,border-color] duration-200 motion-reduce:transition-none",
          isScrolled || explore ? "border-border/60 opacity-100" : "border-transparent opacity-0",
        )}
      />

      <div
        className={cn(
          "relative mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-5 sm:px-8 lg:gap-5",
          isHomePage && reveal.enter,
        )}
      >
        <Link
          href="/"
          onClick={(e) => {
            if (isHomePage) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: reducedMotion() ? "instant" : "smooth" });
            }
          }}
          className="flex w-fit shrink-0 items-center gap-2 rounded-md text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <Logo size={20} aria-hidden="true" />
          <span className="font-inter text-[17px] font-black tracking-tight">Scorpio</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center lg:flex">
          <div
            ref={exploreRef}
            className="relative"
            onPointerEnter={(event) => {
              window.clearTimeout(closeTimer.current);
              if (event.pointerType === "mouse") setExplore((open) => open ?? "hover");
            }}
            onPointerLeave={() => {
              if (explore !== "hover") return;
              // Leave time to cross the gap diagonally into the Resources column.
              closeTimer.current = window.setTimeout(() => {
                if (!exploreRef.current?.contains(document.activeElement)) setExplore(null);
              }, 180);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setExplore(null);
            }}
          >
            <button
              ref={triggerRef}
              type="button"
              aria-expanded={!!explore}
              aria-controls="explore-menu"
              onClick={() => setExplore(explore === "pinned" ? null : "pinned")}
              className={cn(linkClass, (explore || inExplore) && "text-foreground")}
            >
              Explore
              <ChevronDown
                aria-hidden="true"
                className={cn("size-3.5 opacity-65", explore && "rotate-180")}
              />
            </button>
            {explore && (
              <div id="explore-menu" className="absolute -left-2 top-full pt-2.5">
                <div className="grid max-h-[calc(100dvh-5rem)] w-[24rem] grid-cols-2 divide-x divide-border/75 overflow-y-auto rounded-[10px] border border-border bg-popover py-3 text-popover-foreground shadow-lg shadow-black/10">
                  <ExploreGroups onPick={() => setExplore(null)} />
                </div>
              </div>
            )}
          </div>
          {directLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={currentLink === item ? "page" : undefined}
              className={linkClass}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <div className="hidden lg:block">
            <ModeToggle />
          </div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-11 px-3 text-muted-foreground hover:bg-transparent hover:text-foreground lg:h-9 lg:text-[13px]"
          >
            <Link href="/login" prefetch={false}>
              Sign in
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="hidden h-8 rounded-[7px] px-3.5 text-[13px] lg:inline-flex"
          >
            <Link href="/signup" prefetch={false}>
              Sign up
            </Link>
          </Button>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Open menu">
                <Menu aria-hidden="true" className="size-4" />
              </Button>
            </SheetTrigger>

            <SheetContent
              side="right"
              hideClose
              aria-describedby={undefined}
              className="flex h-full w-full max-w-[320px] flex-col gap-0 border-l border-border bg-background p-0 lg:hidden"
            >
              <div className="flex h-14 shrink-0 items-center gap-1 border-b border-border pl-5 pr-3">
                <SheetTitle className="mr-auto flex items-center gap-2">
                  <Logo size={18} aria-hidden="true" />
                  <span className="font-inter text-base font-black tracking-tight">Scorpio</span>
                </SheetTitle>
                <ModeToggle />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMenuOpen(false)}
                  className="size-11"
                  aria-label="Close menu"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </div>

              <nav
                aria-label="Main"
                className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-3"
              >
                <ul role="list" className="list-none">
                  {directLinks.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        aria-current={currentLink === item ? "page" : undefined}
                        className="block min-h-11 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors hover:bg-muted aria-[current=page]:text-accent-foreground"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
                <ExploreGroups onPick={() => setMenuOpen(false)} />
              </nav>

              <div className="grid grid-cols-2 gap-2 border-t border-border p-4">
                <Button asChild variant="secondary" className="h-11 rounded-[7px]">
                  <Link href="/login" prefetch={false} onClick={() => setMenuOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild className="h-11 rounded-[7px]">
                  <Link href="/signup" prefetch={false} onClick={() => setMenuOpen(false)}>
                    Sign up
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function ExploreGroups({ onPick }: { onPick: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {exploreGroups.map((group) => (
        <div key={group.title} className="lg:px-2">
          <p className="px-3 pb-2 pt-1 text-xs font-medium text-muted-foreground">{group.title}</p>
          <ul role="list" className="list-none">
            {group.items.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  onNavigate={(event) => {
                    onPick();
                    // Re-selecting the current hash should still return to that section.
                    const [page, hash] = href.split("#");
                    if (page !== pathname || !hash) return;
                    const section = document.getElementById(hash);
                    if (!section) return;
                    event.preventDefault();
                    section.scrollIntoView({ behavior: reducedMotion() ? "instant" : "smooth" });
                  }}
                  aria-current={pathname === href ? "page" : undefined}
                  className="block min-h-11 rounded-[5px] px-3 py-2.5 text-[15px] lg:min-h-0 text-foreground/90 transition-colors hover:bg-muted/80 hover:text-foreground focus-visible:bg-muted/80 focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:font-semibold lg:py-2 lg:text-sm"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
