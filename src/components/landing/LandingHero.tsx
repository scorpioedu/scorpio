import Link from "next/link";
import { Fragment } from "react";
import { apUnits } from "@/data/ap";
import { CURRICULA } from "@/data/curricula";
import { DocsLines } from "@/components/docs-lines";
import { COURSE_LIST, CourseRotator } from "@/components/landing/course-rotator";
import { HeroFlow } from "@/components/landing/hero-flow";
import { Button } from "@/components/ui/button";
import intro from "./hero-intro.module.css";

const at = (ms: number) => ({ "--d": ms }) as React.CSSProperties;

/** Line one ends in the rotating course name, which enters as its last word. */
const LINE_ONE = ["Assign", "AP", "Physics"];
const LINE_TWO = ["A", "problem", "set", "for", "every", "unit."];
/** Line two starts after line one's last word has begun to settle. */
const LINE_TWO_AT = 120 + (LINE_ONE.length + 1) * 55 + 160;

function Words({ words, start }: { words: string[]; start: number }) {
  return words.map((word, i) => (
    <Fragment key={word}>
      {i > 0 && " "}
      <span className={intro.word} style={{ "--d": start, "--i": i } as React.CSSProperties}>
        {word}
      </span>
    </Fragment>
  ));
}

/**
 * Schools whose physics classes use Scorpio. Sage Ridge first, then the current pilots.
 * A school shows only once its teacher has said yes to the logo being on the site; set `shown`
 * to true then. St. John's and Galena are archived until they do (Galena also waits on WCSD's
 * tech moratorium).
 */
const schools = [
  {
    name: "Sage Ridge School",
    href: "https://www.sageridge.org/",
    src: "/school-logos/SageRidgeSchool.svg",
    w: 244,
    h: 130,
    height: 34,
    shown: true,
  },
  {
    name: "Chantilly High School",
    href: "https://chantillyhs.fcps.edu/",
    src: "/school-logos/ChantillyHighSchool.png",
    w: 247,
    h: 142,
    height: 32,
    shown: true,
  },
  {
    name: "St. John's College High School",
    href: "https://www.stjohnschs.org/",
    src: "/school-logos/StJohnsCollegeHighSchool.svg",
    w: 1205,
    h: 241,
    height: 20,
    shown: false,
  },
  {
    name: "Galena High School",
    href: "https://galena.washoeschools.net/",
    src: "/school-logos/GalenaHighSchool.png",
    w: 287,
    h: 459,
    height: 38,
    shown: false,
  },
];

const course = CURRICULA[0];
const unit = apUnits(course.apCourse).find((u) => u.unit === 2);
const unitLabel = unit?.title ?? "Dynamics";
/** The unit's problem sets, by name, for the product picture. */
const flowSets = course.sets
  .filter((s) => s.unit === (unit?.unit ?? 2))
  .map((s) => ({ key: s.key, title: s.title }));

export function LandingHero() {
  return (
    <section
      id="home"
      className="relative isolate flex min-h-svh flex-col justify-center border-b border-border/60 pb-12 pt-24 sm:pb-14 sm:pt-28"
    >
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <h1 className="text-[min(clamp(2.15rem,4.2vw,3.5rem),calc((100vw-2.5rem)/13.8))] font-medium leading-[1.12] tracking-[-0.045em] sm:leading-[1.08]">
          {/* Screen readers get every course at once; the rotating line is for the eye only. */}
          <span className="sr-only">Assign AP Physics {COURSE_LIST}.</span>
          <span aria-hidden="true" className="block whitespace-nowrap motion-reduce:hidden">
            <Words words={LINE_ONE} start={120} />{" "}
            <CourseRotator start={120} index={LINE_ONE.length} />
          </span>
          {/* Reduced motion: nothing rotates, so the line names every course. */}
          <span aria-hidden="true" className="hidden max-w-[24ch] text-balance motion-reduce:block">
            Assign AP Physics {COURSE_LIST}
          </span>
          <span className="block whitespace-nowrap text-muted-foreground">
            <Words words={LINE_TWO} start={LINE_TWO_AT} />
          </span>
        </h1>

        <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
          <Button
            asChild
            style={at(900)}
            className={`${intro.step} group relative isolate h-12 w-full justify-between gap-2 rounded-full pl-5 pr-1.5 shadow-sm shadow-primary/20 hover:bg-primary sm:w-auto sm:justify-center dark:bg-primary/80 dark:hover:bg-primary/80 motion-safe:active:scale-[0.98] motion-reduce:transition-none`}
          >
            <Link href="/request-access">
              {/* The accent expands behind the label without moving it. */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1.5 right-1.5 -z-10 w-9 rounded-full bg-black/14 transition-[width] duration-300 ease-out group-hover:w-[calc(100%-0.75rem)] group-focus-visible:w-[calc(100%-0.75rem)] motion-reduce:transition-none"
              />
              <span className="flex-1 pl-3 text-center sm:flex-none sm:pl-0">
                Request teacher access
              </span>
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center text-white"
              >
                <svg
                  viewBox="0 0 24 20"
                  className="size-5 transition-transform duration-300 ease-out motion-safe:group-hover:translate-x-0.5 motion-safe:group-focus-visible:translate-x-0.5 motion-reduce:transition-none"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray="0.01 4.2"
                >
                  <path
                    d="m4 4 6 6-6 6"
                    className="opacity-55 transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80 motion-reduce:transition-none"
                  />
                  <path d="m12 4 6 6-6 6" />
                </svg>
              </span>
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            style={at(940)}
            className={`${intro.step} h-12 w-full rounded-full px-6 sm:w-auto motion-safe:active:scale-[0.98] motion-reduce:transition-none`}
          >
            <Link href="/signup?role=student">Join as a student</Link>
          </Button>
        </div>

        <div className="mt-10 grid items-center gap-10 sm:mt-12 xl:grid-cols-12 xl:gap-12">
          {/* The window sits on the same contour lines as the docs and sign-in pages. */}
          <div
            style={at(1100)}
            className={`${intro.step} ${intro.frame} relative isolate overflow-clip rounded-2xl border border-border bg-muted p-3 sm:p-6 lg:p-8 xl:col-span-8`}
          >
            <DocsLines className="pointer-events-none absolute inset-x-0 -top-[45%] -z-10 h-[190%] w-full text-foreground opacity-35 dark:opacity-55" />
            <HeroFlow
              course={course.name}
              unit={unit?.unit ?? 2}
              unitTitle={unitLabel}
              sets={flowSets}
            />
          </div>

          <div
            style={at(1240)}
            className={`${intro.step} gap-10 sm:grid sm:grid-cols-2 xl:col-span-4 xl:block`}
          >
            <p className="text-pretty text-[clamp(1.4rem,2.2vw,1.85rem)] font-medium leading-[1.2] tracking-[-0.03em]">
              Assign a unit today.{" "}
              <span className="text-muted-foreground">
                Marked as students work, with a list of what to reteach.
              </span>
            </p>
            {/* Sage Ridge was the first school, on an early version built before the AP courses.
                Never call it an AP Physics 1 pilot or name a course for it. */}
            <div className="mt-8 border-t border-border pt-6 sm:mt-0 sm:border-t-0 sm:pt-0 xl:mt-8 xl:border-t xl:pt-6">
              <p className="text-sm text-muted-foreground">To reason is human · Not for profit</p>
              <p className="mt-2 text-pretty text-[15px] leading-relaxed">
                Built by a high school junior, and used in physics classes at these schools.
              </p>
              <ul
                role="list"
                className="mt-6 flex list-none flex-wrap items-center gap-x-5 gap-y-4"
              >
                {schools
                  .filter((school) => school.shown)
                  .map((school) => (
                    <li key={school.name}>
                      <a
                        href={school.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={school.name}
                        title={school.name}
                        className="block text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                      >
                        {/* The logo is a mask filled with the text colour, so every school's mark
                          matches the theme and the others beside it. */}
                        <span
                          aria-hidden="true"
                          className="block bg-current"
                          style={{
                            height: school.height,
                            aspectRatio: `${school.w} / ${school.h}`,
                            maskImage: `url(${school.src})`,
                            WebkitMaskImage: `url(${school.src})`,
                            maskSize: "contain",
                            WebkitMaskSize: "contain",
                            maskRepeat: "no-repeat",
                            WebkitMaskRepeat: "no-repeat",
                            maskPosition: "center",
                            WebkitMaskPosition: "center",
                          }}
                        />
                      </a>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
