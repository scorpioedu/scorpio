"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, Check } from "lucide-react";
import { hasUnitGuide, studentGuideHref } from "@/lib/guides";
import type { StudentRoadmap } from "@/lib/student-roadmap";
import { cn } from "@/lib/utils";

export const roadmapPanel = "mb-6 rounded-[17px] bg-card px-4 pt-4 pb-3 sm:px-[22px]";
export const roadmapGrid = "mt-3 grid grid-cols-4 gap-x-2 gap-y-1";

// The teacher controls unit order and can remove individual sets from the plan.
export function HomeRoadmap({ roadmap }: { roadmap: StudentRoadmap }) {
  const [selection, setSelection] = useState<number | null>(null);
  const { units, curriculumId, done, planned } = roadmap;
  const current =
    units.find((u) => u.state === "current") ??
    units.find((u) => u.state !== "done") ??
    units.at(-1);
  const selected = units.find((u) => u.unit === selection) ?? current;
  if (!selected || !planned) return null;
  const guide = hasUnitGuide(curriculumId, selected.unit);
  return (
    <section aria-label="Course progress" className={roadmapPanel}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href="/student/study"
          className="inline-flex items-center gap-1.5 text-[15px] font-semibold tracking-tight hover:text-accent-foreground"
        >
          Course progress <ArrowUpRight className="size-3.5 text-muted-foreground" />
        </Link>
        <span
          className="ml-auto text-[13px] text-muted-foreground sm:ml-0"
          title="Includes planned sets that haven't been assigned yet"
        >
          <b className="font-medium text-foreground">{done}</b> of {planned} sets
        </span>
        <Link
          className="flex w-full min-w-0 items-center gap-1.5 text-sm text-accent-foreground hover:text-foreground sm:ml-auto sm:w-auto"
          href={guide ? studentGuideHref(curriculumId, selected.unit) : "/student/study"}
        >
          <BookOpen className="size-4 shrink-0" />
          <span>{selected.label.replace(": ", " · ")}</span>
          <ArrowUpRight className="size-3.5 shrink-0" />
        </Link>
      </div>
      <div
        className={cn(
          roadmapGrid,
          units.length <= 8
            ? "lg:[grid-template-columns:repeat(var(--units),minmax(0,1fr))]"
            : "lg:grid-cols-6",
        )}
        style={{ "--units": units.length } as React.CSSProperties}
      >
        {units.map((u) => {
          const active = u.unit === selected.unit;
          const label = `${u.label}, ${u.done} of ${u.planned} sets turned in`;
          return (
            <button
              key={u.unit}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={active}
              onClick={() => setSelection(u.unit)}
              className="group min-h-10 min-w-0 cursor-pointer space-y-1.5 rounded-sm py-1 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold aria-pressed:text-accent-foreground"
            >
              <span className="flex items-center gap-1">
                {u.done === u.planned && (
                  <Check className="size-3.5 text-accent-foreground" aria-hidden />
                )}
                Unit {u.unit}
              </span>
              <span className="flex gap-0.5" aria-hidden>
                {Array.from({ length: u.planned }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-1.5 min-w-0 flex-1 rounded-[2px] transition-colors group-hover:brightness-125",
                      i < u.done ? "bg-primary" : active ? "bg-primary/45" : "bg-foreground/10",
                    )}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
