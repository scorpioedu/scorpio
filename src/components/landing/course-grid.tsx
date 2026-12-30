import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { apUnits } from "@/data/ap";
import { CURRICULA } from "@/data/curricula";
import { publicCourses } from "@/lib/guides/public";
import styles from "./course-grid.module.css";
import { Section } from "./split-kit";

export async function CourseGrid() {
  const lessonHref = new Map((await publicCourses()).map((c) => [c.id, c.href]));
  const courses = CURRICULA.map((course) => {
    const sets = course.sets.filter((set) => set.draftIds.length > 0);
    return {
      id: course.id,
      name: course.name.replace("Electricity and Magnetism", "E&M"),
      href: lessonHref.get(course.id) ?? "/lessons",
      units: apUnits(course.apCourse).length,
      sets: sets.length,
      coveredUnits: new Set(sets.map((set) => set.unit)).size,
    };
  });
  const totalSets = courses.reduce((total, course) => total + course.sets, 0);
  const totalUnits = courses.reduce((total, course) => total + course.coveredUnits, 0);

  return (
    <Section id="courses" labelledBy="courses-heading">
      <div className="grid md:grid-cols-[37%_minmax(0,1fr)] md:gap-x-[4%]">
        <h2
          id="courses-heading"
          className="sr-only text-lg font-medium tracking-tight text-muted-foreground md:not-sr-only md:col-start-1 md:row-start-1 md:pt-3"
        >
          Courses
        </h2>
        <p
          data-scroll-reveal
          className="text-[clamp(2rem,10vw,3.5rem)] leading-[1.03] font-medium tracking-[-0.05em] md:col-start-2 md:row-start-1 md:text-[clamp(2.5rem,5.35vw,4.25rem)]"
        >
          {totalSets} problem sets <span className="block">across {totalUnits} units.</span>
        </p>
        <div aria-hidden="true" data-halftone="bulb" data-scroll-reveal className={styles.bulb} />
        <div id="lessons" className="scroll-mt-20 md:col-start-2 md:row-start-2">
          <p className="text-[17px] tracking-[-0.015em] text-muted-foreground md:mt-8 md:text-xl">
            Choose a course to study for free.
          </p>
          <ul role="list" className="mt-5 list-none divide-y divide-border border-y md:mt-14">
            {courses.map((course) => (
              <li key={course.id}>
                <Link
                  href={course.href}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-8 lg:py-7 xl:gap-x-12"
                >
                  <h3 className="text-[19px] leading-tight font-medium tracking-[-0.03em] transition-colors group-hover:text-accent-foreground md:text-[clamp(1.25rem,2vw,1.55rem)]">
                    {course.name}
                  </h3>
                  <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums lg:gap-x-8 lg:text-base xl:gap-x-12">
                    <span>{course.units} units</span>
                    <span aria-hidden="true" className="lg:hidden">
                      ·
                    </span>
                    <span>{course.sets ? `${course.sets} problem sets` : "Planned"}</span>
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="col-start-2 row-span-2 row-start-1 size-5 text-accent-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 lg:col-start-3 lg:row-span-1 lg:size-6"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
