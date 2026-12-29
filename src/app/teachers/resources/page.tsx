import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import { wrap } from "@/components/lessons/lessons-ui";
import { Diagram } from "@/components/warm-ups/diagram";
import { StudentPdf } from "@/components/warm-ups/materials";
import { Project } from "@/components/warm-ups/project";
import styles from "@/components/warm-ups/warm-ups.module.css";
import { activityPath, warmUps } from "@/data/warm-ups";
import { resourceMetadata } from "./metadata";

export const metadata = resourceMetadata();

export default function TeacherResources() {
  return (
    <div className={wrap + " pt-8 pb-20 sm:pt-12 sm:pb-24"} data-lessons-enter>
      <p className="mb-3 text-sm font-semibold text-accent-foreground">Scorpio Warm-Ups</p>
      <h1 className="text-balance text-[2rem] leading-tight font-medium tracking-[-0.045em] sm:text-5xl">
        Free AP Physics&nbsp;1 warm-ups
      </h1>
      <p className="mt-4 max-w-2xl text-pretty text-lg text-foreground/80">
        Project or print a question. Use the class vote to choose a follow-up from the teacher
        guide. No account needed.
      </p>
      <div className="mt-7 grid gap-5 min-[960px]:grid-cols-3">
        {warmUps.map((item) => (
          <article
            key={item.slug}
            className="group relative flex flex-col rounded-2xl border bg-card p-4 transition-all hover:border-primary/40 motion-safe:hover:-translate-y-0.5 min-[640px]:max-[959px]:grid min-[640px]:max-[959px]:grid-cols-[40%_1fr] min-[640px]:max-[959px]:gap-x-6"
          >
            <div data-preview="" className={styles.figure + " row-span-3 min-h-40"}>
              <Diagram item={item} />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {item.topic} · {item.subject}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 aria-hidden className="size-3.5" />5 min
              </span>
            </div>
            <h2 className="mt-2 mb-3 grow text-pretty text-[1.4rem] leading-[1.2] font-medium tracking-[-0.03em]">
              <Link
                className="block after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-ring"
                href={activityPath(item)}
              >
                {item.title}
                <span className="mt-2 flex items-center gap-1 text-sm tracking-normal text-accent-foreground">
                  Open activity and guide
                  <ArrowUpRight
                    aria-hidden
                    className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
                  />
                </span>
              </Link>
            </h2>
            <div className="relative flex flex-wrap gap-2 [&>[data-slot=button]]:grow [&>[data-slot=button]]:px-2">
              <Project item={item} />
              <StudentPdf item={item} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
