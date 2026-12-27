import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { apUnits } from "@/data/ap";
import { CURRICULA, hasContent } from "@/data/curricula";
import { publicCourses } from "@/lib/guides/public";
import reveal from "./home-reveal.module.css";
import { card, Section, Split, statement } from "./split-kit";

const SHOWN_UNITS = 3;

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six"];

/**
 * The AP courses, read from the curriculum data so the counts never drift from what teachers get.
 * Only courses with problems are counted as written; one that is only an outline says "Planned".
 * Each card is one link to that course's free lessons, which is how students reach them from here.
 */
export async function CourseGrid() {
  const written = CURRICULA.filter(hasContent).length;
  const lessonHref = new Map((await publicCourses()).map((c) => [c.id, c.href]));
  return (
    <Section id="courses" labelledBy="courses-heading">
      <div data-scroll-reveal className={reveal.stagger}>
        <Split id="courses-heading" heading="Courses">
          <p className={statement}>
            {COUNT[written] ?? written} AP Physics {written === 1 ? "course" : "courses"}, already
            written
          </p>
        </Split>
      </div>

      <ul
        id="lessons"
        role="list"
        className="mt-9 grid scroll-mt-20 list-none grid-cols-[minmax(0,1fr)] gap-2 sm:mt-20 md:grid-cols-2 xl:grid-cols-4"
      >
        {CURRICULA.map((c, i) => {
          const units = apUnits(c.apCourse);
          const sets = c.sets.filter((s) => s.draftIds.length > 0).length;
          const planned = !hasContent(c);
          return (
            <li
              key={c.id}
              data-scroll-reveal
              style={{ "--reveal-delay": `${i * 70}ms` } as React.CSSProperties}
              className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-0"
            >
              <Link
                href={lessonHref.get(c.id) ?? "/lessons"}
                className={`${card} group row-span-4 max-sm:p-5 grid min-w-0 grid-rows-subgrid gap-y-0 transition-colors duration-300 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-balance text-lg font-medium tracking-tight">
                    {/* The full E&M name wraps to three lines in a narrow card. */}
                    {c.name.replace("Electricity and Magnetism", "E&M")}
                  </h3>
                  <p className="shrink-0 text-sm text-muted-foreground">{units.length} units</p>
                </div>

                <p className="mt-2 flex items-baseline gap-2 sm:mt-6">
                  <span
                    className={`text-[1.75rem] sm:text-[2.1rem] font-medium tabular-nums tracking-tight ${planned ? "text-muted-foreground" : ""}`}
                  >
                    {planned ? "Planned" : sets}
                  </span>
                  <span className="text-muted-foreground">
                    {planned ? "not written yet" : "problem sets"}
                  </span>
                </p>

                <ol
                  role="list"
                  className={`${reveal.ticks} mt-3 grid list-none grid-cols-[minmax(0,1fr)] gap-1.5 border-t border-border pt-3 text-[15px] sm:mt-6 sm:gap-2.5 sm:pt-5`}
                >
                  {units.slice(0, SHOWN_UNITS).map((u) => (
                    <li key={u.unit} className="flex gap-3">
                      <span className="w-5 shrink-0 text-right font-mono text-xs leading-6 tabular-nums text-primary">
                        {String(u.unit).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 truncate">{u.title}</span>
                    </li>
                  ))}
                </ol>

                <p className="mt-4 flex items-center justify-between gap-2 text-sm sm:mt-6 text-muted-foreground transition-colors group-hover:text-foreground">
                  Student? Study it free
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  />
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
