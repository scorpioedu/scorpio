import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import { wrap } from "@/components/lessons/lessons-ui";
import { StudentPdf } from "@/components/warm-ups/materials";
import { Project } from "@/components/warm-ups/project";
import { activityPath, pdfPath, warmUps } from "@/data/warm-ups";
import { resourceMetadata } from "./metadata";
import styles from "./resources.module.css";

export const metadata = resourceMetadata();

// The wrench is cover art. The projected question and worksheet use the measured rod diagram.
function TorqueCover() {
  return (
    <svg
      role="img"
      aria-label="A wrench turning counterclockwise about a pivot"
      viewBox="0 0 620 500"
      className="w-full"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="translate(80 410)">
        <g stroke="var(--muted-foreground)" strokeWidth="1.35" opacity=".55">
          <path d="M0 0H520M0 0L159 -342" strokeDasharray="6 9" />
          <path d="M0 0H-59M0 60V-73" />
          {Array.from({ length: 42 }, (_, i) => (
            <line
              key={i}
              transform={`rotate(${-2 * i})`}
              x1={i % 5 ? 382 : 374}
              x2={390}
              strokeWidth={i % 5 ? 1.1 : 1.75}
            />
          ))}
        </g>
        <path
          d="M402 0A402 402 0 0 0 137.5 -377.75M152 -361L136 -378L159 -383M124 0A124 124 0 0 0 110.5 -56"
          stroke="var(--accent-foreground)"
          strokeWidth="3"
        />
        <circle r="7" fill="var(--accent-foreground)" />
        <circle r="14" stroke="var(--accent-foreground)" strokeWidth="1.5" />
      </g>
      <rect width="620" height="500" fill="currentColor" className={styles.wrench} />
    </svg>
  );
}

export default function TeacherResources() {
  const featured = warmUps.find((item) => item.slug === "torque-angle");
  const more = warmUps.filter((item) => item !== featured);

  return (
    <div className={wrap + " pt-6 pb-20 sm:pt-14 sm:pb-24"} data-lessons-enter>
      <div className="flex items-baseline justify-between border-b pb-4 sm:pb-5">
        <h1 className="text-[1.0625rem] font-semibold tracking-tight sm:text-[1.3125rem]">
          AP Physics 1 warm-ups
        </h1>
        <p className="hidden text-muted-foreground sm:block">Free to use without an account</p>
      </div>

      {featured && (
        <article className="grid items-center border-b py-5 md:grid-cols-2 md:gap-x-6 md:border-0 md:py-8">
          <div className="md:self-end">
            <div className="flex items-center justify-between text-sm md:justify-start md:gap-6 md:text-base">
              <span className="font-semibold text-accent-foreground">
                {featured.topic} &nbsp;/&nbsp; {featured.subject}
              </span>
              <span className="flex items-center gap-2 text-muted-foreground md:border-l md:pl-5">
                <Clock3 aria-hidden className="size-4" />5 min
              </span>
            </div>
            <h2 className="mt-3 text-[clamp(2rem,9.5vw,3rem)] leading-[1.055] font-[535] tracking-[-0.05em] md:mt-6 md:text-[clamp(2.25rem,4.6vw,3.6875rem)]">
              <Link
                className="transition-colors hover:text-accent-foreground"
                href={activityPath(featured)}
              >
                {featured.title}
              </Link>
            </h2>
          </div>

          <div
            data-preview=""
            className="mx-auto w-full max-w-[27rem] md:col-start-2 md:row-span-2 md:row-start-1 md:max-w-none"
          >
            <TorqueCover />
          </div>

          <div className="mt-1 md:mt-9 md:self-start">
            <div className={styles.actions}>
              <Project item={featured} />
              <StudentPdf item={featured} />
            </div>
            <a
              className="group mt-2 inline-flex min-h-11 items-center gap-2 font-medium text-accent-foreground hover:underline md:mt-4 md:text-[1.0625rem]"
              href={pdfPath(featured, "teacher")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open teacher guide<span className="sr-only"> (PDF in a new tab)</span>
              <ArrowUpRight
                aria-hidden
                className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
              />
            </a>
          </div>
        </article>
      )}

      <section aria-labelledby="more-title">
        <h2 id="more-title" className="py-5 text-[1.375rem] font-semibold tracking-tight md:pt-1">
          {featured ? "More warm-ups" : "All warm-ups"}
        </h2>
        <ul className="divide-y border-y">
          {more.map((item) => (
            <li
              key={item.slug}
              className="group relative grid items-center gap-x-4 gap-y-2 py-4 pr-9 md:grid-cols-[24%_1fr] md:py-[1.125rem]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-muted-foreground md:text-base">
                <span className="md:w-10">{item.topic}</span>
                <span className="md:hidden">/</span>
                {item.subject}
              </span>
              <h2 className="text-[1.1875rem] leading-tight font-medium tracking-[-0.025em] md:text-xl">
                <Link
                  className="transition-colors after:absolute after:inset-0 group-hover:text-accent-foreground"
                  href={activityPath(item)}
                >
                  {item.title}
                  <ArrowUpRight
                    aria-hidden
                    className="absolute top-1/2 right-1 size-5 -translate-y-1/2 transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-[60%]"
                  />
                </Link>
              </h2>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
