import type { Metadata } from "next";
import { HalftoneIllustration } from "@/components/halftone-illustration";
import { LandingFAQ } from "@/components/landing-faq";
import { HomeScrollReveal } from "@/components/landing/home-interactions";
import reveal from "@/components/landing/home-reveal.module.css";
import { ColumnGuides } from "@/components/landing/line-art";
import { freeMonthly } from "@/components/landing/plan-cards";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import {
  CircleLink,
  PrimaryPill,
  SecondaryPill,
  Section,
  Split,
  label,
  statement,
} from "@/components/landing/split-kit";
import { publicPageMetadata } from "@/lib/public-metadata";

export const metadata: Metadata = publicPageMetadata({
  path: "/features",
  title: "Features",
  description:
    "What Scorpio does: four AP Physics courses, answers marked as students work, a class misconception report, shared Waypoints, free lessons, and AI only if a teacher turns it on.",
});

/*
 * Features, in the home page's format: what every teacher gets, then AI (off for students unless a
 * teacher turns it on), then the questions not already answered here. Every claim matches the FAQ
 * in landing-faq.tsx; keep them in step. Nothing here says an integration or certification exists
 * that does not.
 */

const core = [
  {
    title: "Four AP courses, already written",
    body: "Problem sets for every unit of AP Physics 1, 2, C: Mechanics and C: E&M, each problem checked by a person. Write your own for any physics course.",
  },
  {
    title: "Marked as students work",
    body: "Multiple-choice and numeric answers are marked the moment they come in, with no AI. Students type answers with units, and numbers are checked against the key with unit conversion, so 45 km/h counts for 12.5 m/s.",
  },
  {
    title: "A list of what to reteach",
    body: "The class misconception report shows which wrong ideas your class holds, so tomorrow's lesson starts in the right place.",
  },
  {
    title: "Waypoints",
    body: "Shared assignments. Copy any global Waypoint into your class and edit it, or share your own with your department.",
  },
  {
    title: "Free lessons and Study",
    body: "A lesson for every unit with worked examples, then practice checked as students answer. No AI, and no account needed.",
  },
  {
    title: "Classes and grades",
    body: "Students join with a class code. Export grades as CSV. Google Classroom and Canvas are not built yet; tell us which your school uses.",
  },
];

const ai = [
  {
    title: "Draft problems and rubrics",
    body: "AI drafts a problem or a rubric for you to edit before students ever see it.",
  },
  {
    title: "Draft grades you check",
    body: "AI can draft a grade for a written answer. The student sees it only after you have checked it.",
  },
  {
    title: "Raise, hints not answers",
    body: "Raise is constrained specifically to protect human reasoning — off unless you turn it on per class, and even when on it refuses to think for students. In our study of 25 test questions it gave no direct answers.",
  },
];

const blurb = "mt-3 text-pretty text-[15px] leading-[1.6] text-muted-foreground";

export default function FeaturesPage() {
  return (
    <div
      id="features-page"
      className={`${reveal.scope} relative isolate min-h-screen bg-background`}
    >
      <SiteHeader />

      <main className="relative isolate overflow-x-clip pt-14">
        <ColumnGuides />
        <HomeScrollReveal />

        {/* ── What every teacher gets ───────────────────────────────────── */}
        <Section labelledBy="features-heading">
          <div
            data-scroll-reveal
            className={`${reveal.stagger} grid gap-6 md:grid-cols-2 md:gap-12`}
          >
            <div>
              <h2 id="features-heading" className={label}>
                Features
              </h2>
              <HalftoneIllustration kind="assembly" className="mt-5 w-full max-w-sm" />
            </div>
            <div>
              <p className={statement}>
                Everything a physics class needs
                <span className="block text-muted-foreground">
                  Every feature, free for every teacher
                </span>
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <PrimaryPill href="/request-access">Request teacher access</PrimaryPill>
                <SecondaryPill href="/demos/teacher">Open teacher demo</SecondaryPill>
              </div>
            </div>
          </div>

          <ul
            role="list"
            data-scroll-reveal
            className={`${reveal.stagger} mt-20 grid list-none gap-x-12 gap-y-12 border-t border-border/60 pt-12 sm:mt-28 md:grid-cols-2 lg:grid-cols-3`}
          >
            {core.map((f, i) => (
              <li key={f.title}>
                <p className="font-mono text-xs tabular-nums text-primary">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 text-lg font-medium">{f.title}</h3>
                <p className={blurb}>{f.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* ── AI ────────────────────────────────────────────────────────── */}
        <Section id="ai" labelledBy="ai-heading">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="ai-heading" heading="AI, if you want it">
              <p className={statement}>
                Off for students unless you turn it on
                <span className="block text-muted-foreground">
                  and nothing AI writes reaches a student unchecked
                </span>
              </p>
            </Split>
          </div>

          <ul
            role="list"
            data-scroll-reveal
            className={`${reveal.stagger} mt-20 grid list-none gap-x-12 gap-y-12 border-t border-border/60 pt-12 sm:mt-28 md:grid-cols-3`}
          >
            {ai.map((f) => (
              <li key={f.title}>
                <h3 className="text-lg font-medium">{f.title}</h3>
                <p className={blurb}>{f.body}</p>
              </li>
            ))}
          </ul>

          <div className="mt-12 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              AI is paid at cost from a prepaid balance, with {freeMonthly} free every month. Leave
              it off and Scorpio costs nothing.
            </p>
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-8">
              <CircleLink href="/pricing">How AI credit works</CircleLink>
              <CircleLink href="/research">Read the study</CircleLink>
            </div>
          </div>
        </Section>

        {/* AI, Raise, topics and Waypoints are answered above. */}
        <LandingFAQ minimal omit={["02", "03", "04", "05"]} />
      </main>

      <SiteFooter />
    </div>
  );
}
