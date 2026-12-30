"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { HomeScrollReveal } from "@/components/landing/home-interactions";
import reveal from "@/components/landing/home-reveal.module.css";
import { ColumnGuides } from "@/components/landing/line-art";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import {
  card,
  CircleLink,
  PrimaryPill,
  SecondaryPill,
  Section,
  Split,
  statement,
} from "@/components/landing/split-kit";

/*
 * Demos, in the home page's format: three sections. The tour video with its chapters, the two
 * demos you can open without an account (each card is one link), and how Raise did in testing.
 */

const chapters = [
  { time: 0, label: "Tour", sub: "Classes, assignments, the student view" },
  { time: 75, label: "Hints, not answers", sub: "How Raise responds to a stuck student" },
  { time: 160, label: "Math input", sub: "Writing equations and units" },
  { time: 230, label: "Teacher workflow", sub: "Assigning, grading and reteaching" },
];

const stats = [
  { value: "0%", label: "Answers given away", desc: "25 physics problems, all Raise rules on" },
  { value: "4.62 / 5", label: "Teaching quality", desc: "Blind review by a physics PhD" },
  { value: "0.92", label: "Math notation", desc: "Typeset symbols per 100 words" },
  { value: "625", label: "Test runs", desc: "Internal checks of Raise's rules" },
];

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function DemosPage() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const seekTo = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      videoRef.current.play().catch(() => {});
    }
  };

  return (
    <div id="demos-page" className={`${reveal.scope} relative isolate min-h-screen bg-background`}>
      <SiteHeader />

      <main className="relative isolate overflow-x-clip pt-14">
        <ColumnGuides />
        <HomeScrollReveal />

        {/* ── Tour ──────────────────────────────────────────────────────── */}
        <Section labelledBy="demos-heading">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="demos-heading" heading="Demos">
              <p className={statement}>
                Explore a sample AP Physics class.
                <span className="block text-muted-foreground">
                  Watch the tour or try the teacher demo.
                </span>
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <PrimaryPill href="/demos/teacher">Open teacher demo</PrimaryPill>
                <SecondaryPill href="/ai">Test Raise</SecondaryPill>
              </div>
            </Split>
          </div>

          <figure data-scroll-reveal className="mt-20 sm:mt-28">
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              <video
                ref={videoRef}
                controls
                preload="metadata"
                poster="/demos/scorpio-demo-poster.jpg"
                aria-label="Scorpio tour video. Chapters are listed below the video."
                className="aspect-video w-full"
              >
                <source src="/demos/scorpio-demo.webm" type="video/webm" />
                <source src="/demos/scorpio-demo.mp4" type="video/mp4" />
              </video>
            </div>
            <figcaption className="sr-only">Video chapters</figcaption>
            <ol
              role="list"
              className="mt-8 grid list-none gap-x-12 gap-y-6 border-t border-border/60 pt-8 sm:grid-cols-2 lg:grid-cols-4"
            >
              {chapters.map((c) => (
                <li key={c.label}>
                  <button
                    type="button"
                    onClick={() => seekTo(c.time)}
                    className="group flex w-full cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  >
                    <span className="font-mono text-xs tabular-nums text-muted-foreground transition-colors group-hover:text-primary">
                      {formatTime(c.time)}
                    </span>
                    <span className="mt-2 text-[15px] font-medium">{c.label}</span>
                    <span className="mt-1 text-sm text-muted-foreground">{c.sub}</span>
                  </button>
                </li>
              ))}
            </ol>
          </figure>
        </Section>

        {/* ── Try it ────────────────────────────────────────────────────── */}
        <Section labelledBy="try-heading">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="try-heading" heading="Try it yourself">
              <p className={statement}>
                Two demos, no account needed
                <span className="block text-muted-foreground">
                  A sample class with data, and Raise answering your own questions
                </span>
              </p>
            </Split>
          </div>

          <ul role="list" className="mt-20 grid list-none gap-2 sm:mt-28 md:grid-cols-2">
            <li data-scroll-reveal className="grid">
              <Link
                href="/demos/teacher"
                className={`${card} group flex flex-col transition-colors duration-300 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-lg font-medium">Teacher dashboard</h3>
                  <p className="text-sm text-muted-foreground">Sample data</p>
                </div>
                <div className="mt-6 overflow-hidden rounded-lg border border-border">
                  <Image
                    src="/demos/teacher-dashboard-light.webp"
                    alt="Scorpio teacher dashboard with a sample class"
                    width={1920}
                    height={1080}
                    className="h-auto w-full dark:hidden"
                  />
                  <Image
                    src="/demos/teacher-dashboard-dark.webp"
                    alt="Scorpio teacher dashboard with a sample class"
                    width={1920}
                    height={1080}
                    className="hidden h-auto w-full dark:block"
                  />
                </div>
                <p className="mt-6 flex-1 text-[15px] text-muted-foreground">
                  Click through a physics class: assignments, grades and the reteach list.
                </p>
                <p className="mt-6 flex items-center justify-between gap-2 text-sm text-muted-foreground transition-colors group-hover:text-foreground">
                  Open the teacher demo
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  />
                </p>
              </Link>
            </li>
            <li
              data-scroll-reveal
              className="grid"
              style={{ "--reveal-delay": "120ms" } as React.CSSProperties}
            >
              <Link
                href="/ai"
                className={`${card} group flex flex-col transition-colors duration-300 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-lg font-medium">Test Raise</h3>
                  <p className="text-sm text-muted-foreground">Three questions</p>
                </div>
                <div className="relative mt-6 aspect-video overflow-hidden rounded-lg border border-border">
                  <Image
                    src="/ai-tutor.png"
                    alt="Raise answering a student's physics question with a hint"
                    fill
                    sizes="(min-width: 768px) 560px, 100vw"
                    className="object-cover object-left-top"
                  />
                </div>
                <p className="mt-6 flex-1 text-[15px] text-muted-foreground">
                  Ask a physics question and see Raise reply with a hint instead of the answer. Off
                  for students unless a teacher turns it on.
                </p>
                <p className="mt-6 flex items-center justify-between gap-2 text-sm text-muted-foreground transition-colors group-hover:text-foreground">
                  Ask Raise a question
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  />
                </p>
              </Link>
            </li>
          </ul>
        </Section>

        {/* ── Results ───────────────────────────────────────────────────── */}
        <Section labelledBy="results-heading" className="border-b-0">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="results-heading" heading="Results">
              <p className={statement}>
                Tested before it reaches a class
                <span className="block text-muted-foreground">
                  How Raise did on our own test set
                </span>
              </p>
            </Split>
          </div>

          <dl
            data-scroll-reveal
            className={`${reveal.stagger} mt-20 grid gap-10 border-t border-border/60 pt-12 sm:mt-28 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12`}
          >
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col">
                <dt className="text-[15px] font-medium">{s.label}</dt>
                <dd className="order-first mb-4 text-[clamp(2rem,3.4vw,2.6rem)] font-medium leading-none tracking-[-0.04em] tabular-nums">
                  {s.value}
                </dd>
                <dd className="mt-1 text-sm text-muted-foreground">{s.desc}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:gap-8">
            <CircleLink href="/research">Read the study</CircleLink>
            <CircleLink href="/demos/comprehensive_metrics.pdf" external>
              Metrics (PDF)
            </CircleLink>
          </div>
        </Section>
      </main>

      <SiteFooter />
    </div>
  );
}
