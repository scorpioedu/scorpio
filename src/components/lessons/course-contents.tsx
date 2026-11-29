"use client";

// The body of /lessons: the four courses as tabs, and under them the chosen course's contents, every
// unit and topic as a link (a textbook's contents page). All four courses are in the HTML, so the
// links work without JavaScript and search engines see every topic; the tabs only choose which one
// shows. The choice is remembered on the device, and /lessons#ap-physics-2 opens that course.
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowRightIcon as AnimatedArrowRight } from "@animateicons/react/lucide/arrow-right-icon";
import { cn } from "@/lib/utils";

export interface ContentsCourse {
  id: string;
  name: string;
  href: string;
  topicCount: number;
  units: {
    unit: number;
    title: string;
    href: string;
    topics: { id: string; title: string; href: string }[];
  }[];
}

const STORAGE_KEY = "scorpio:lessons-course";

/** "AP Physics C: Electricity and Magnetism" -> "C: E&M": the tab's big name. */
function shortCourseName(name: string): string {
  return name.replace(/^AP Physics\s*/, "").replace("Electricity and Magnetism", "E&M");
}

/** The course to open first: the one named in the address, else the one picked last time. */
function readStart(): string | null {
  const hash = window.location.hash.slice(1);
  if (hash) return hash;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // Storage can be blocked; the first course stays open.
  }
}

function subscribeStart(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function CourseContents({ courses }: { courses: ContentsCourse[] }) {
  // The server renders the first course; the browser then opens the remembered one.
  const start = useSyncExternalStore(subscribeStart, readStart, () => null);
  const [picked, setPicked] = useState<string | null>(null);
  const known = (id: string | null) => (id && courses.some((c) => c.id === id) ? id : null);
  const active = picked ?? known(start) ?? courses[0]?.id ?? "";
  const tabs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const pick = (id: string, focus = false) => {
    setPicked(id);
    if (focus) tabs.current.get(id)?.focus();
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Not remembered, nothing else changes.
    }
  };

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const last = courses.length - 1;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : -1;
    if (to < 0) return;
    e.preventDefault();
    pick(courses[to].id, true);
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label="Courses"
        className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4"
      >
        {courses.map((c, i) => {
          const on = c.id === active;
          return (
            <button
              key={c.id}
              ref={(el) => {
                if (el) tabs.current.set(c.id, el);
                else tabs.current.delete(c.id);
              }}
              type="button"
              role="tab"
              id={`tab-${c.id}`}
              aria-selected={on}
              aria-controls={`contents-${c.id}`}
              aria-label={`${c.name}: ${c.units.length} units, ${c.topicCount} topics`}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(c.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "cursor-pointer rounded-2xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-4 sm:py-3.5",
                on
                  ? "border-primary bg-primary/10"
                  : "border-border bg-card hover:border-foreground/25 hover:bg-muted",
              )}
            >
              <span className="hidden text-xs text-muted-foreground sm:block">AP Physics</span>
              <span className="block whitespace-nowrap text-base font-medium leading-tight tracking-[-0.025em] sm:text-xl">
                {shortCourseName(c.name)}
              </span>
              <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                {c.units.length} units · {c.topicCount} topics
              </span>
            </button>
          );
        })}
      </div>

      {courses.map((c) => {
        const first = c.units[0]?.topics[0];
        return (
          <section
            key={c.id}
            role="tabpanel"
            id={`contents-${c.id}`}
            aria-labelledby={`tab-${c.id}`}
            hidden={c.id !== active}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-5 pt-7">
              <h2 className="text-xl font-medium tracking-[-0.02em]">
                <Link href={c.href} className="underline-offset-4 hover:underline">
                  {c.name}
                </Link>
              </h2>
              <p className="hidden text-sm text-muted-foreground md:block">
                Each topic: a lesson, then practice problems
              </p>
              {first && (
                <Link
                  href={first.href}
                  className="group ml-auto inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-4 text-sm font-medium transition-colors hover:border-foreground/30 hover:bg-muted"
                >
                  Start at {first.id}
                  <ClickIcon
                    icon={AnimatedArrowRight}
                    aria-hidden
                    className="size-3.5 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              )}
            </div>

            <div className="gap-x-8 sm:columns-2 lg:columns-4">
              {c.units.map((u) => (
                <div key={u.unit} className="mb-7 break-inside-avoid">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold leading-snug">
                    <Link href={u.href} className="group/unit flex items-baseline gap-2">
                      <span className="shrink-0 font-mono text-xs tabular-nums text-primary">
                        {u.unit}
                      </span>
                      <span className="underline-offset-4 group-hover/unit:underline">
                        {u.title}
                      </span>
                    </Link>
                  </h3>
                  <ol role="list" className="mt-1.5 list-none p-0">
                    {u.topics.map((t) => (
                      <li key={t.id}>
                        <Link
                          href={t.href}
                          className="group/topic flex items-baseline gap-2.5 rounded-sm py-1 text-sm leading-snug text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                        >
                          <span className="w-8 shrink-0 font-mono text-xs tabular-nums">
                            {t.id}
                          </span>
                          <span className="text-pretty underline-offset-4 group-hover/topic:underline">
                            {t.title}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
