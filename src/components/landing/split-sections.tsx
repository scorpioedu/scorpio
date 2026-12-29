import { HalftoneFree } from "./reaching-hands";
import reveal from "./home-reveal.module.css";
import { freeMonthly } from "./plan-cards";
import { CircleLink, PrimaryPill, SecondaryPill, Split, statement } from "./split-kit";

/* ── Free, not for profit, pilots ───────────────────────────────────────── */

/*
 * One section for how Scorpio is run and what it costs, ending in the sign-up buttons: not for
 * profit, free to teach with, AI off for students and at cost, and a pilot for departments. Scorpio is not a registered nonprofit and has
 * not applied for 501(c)(3) status, so the copy says "not for profit" about how it is run and
 * never "nonprofit organization", "charity", "donate" or that an application is underway.
 * Keep the AI facts in step with plan-cards.tsx; the full numbers live on /pricing.
 */
export function FreeForever() {
  return (
    <section aria-labelledby="pricing-heading" className="scroll-mt-20 border-b border-border/60">
      <div id="pricing" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <span id="mission" aria-hidden="true" />
        <div data-scroll-reveal className={reveal.stagger}>
          <Split id="pricing-heading" heading="Not for profit">
            <p className={statement}>
              Free to teach with
              <span className="block text-muted-foreground">
                Nobody takes a profit, and AI is yours to switch on
              </span>
            </p>
          </Split>
        </div>

        <FreeWord className="mt-20 sm:mt-28" />

        <div
          data-scroll-reveal
          className={`${reveal.stagger} mt-20 grid gap-10 border-t border-border/60 pt-12 sm:mt-28 md:grid-cols-3 md:gap-12`}
        >
          <div className="flex flex-col items-start">
            <h3 className="text-lg font-medium">No investors</h3>
            <p className={blurb}>
              Scorpio has no investors and no shareholders. Every course, problem set and report is
              open from the first day, with no seats or tiers.
            </p>
            <CircleLink href="/about" className="mt-6">
              Read about Scorpio
            </CircleLink>
          </div>
          <div className="flex flex-col items-start">
            <h3 className="text-lg font-medium">AI on your terms</h3>
            <p className={blurb}>
              To reason is human. AI stays off for students unless you turn it on, and a person
              checks every course problem. AI grades are drafts you check first. Use AI and you pay
              what it costs us, with {freeMonthly} free every month.
            </p>
            <CircleLink href="/pricing" className="mt-6">
              How AI credit works
            </CircleLink>
          </div>
          <div id="pilot" className="flex scroll-mt-20 flex-col items-start">
            <h3 className="text-lg font-medium">Pilot in your department</h3>
            <p className={blurb}>
              Start with one class and one unit. We set up your teachers and classes with you, and
              after the unit you decide whether to keep going.
            </p>
            <CircleLink href="/request-access?pilot=1" className="mt-6">
              Apply for a pilot
            </CircleLink>
          </div>
        </div>

        <div
          id="cta"
          data-scroll-reveal
          className={`${reveal.stagger} mt-20 scroll-mt-20 border-t border-border/60 pt-16 sm:mt-28 sm:pt-20`}
        >
          <Split id="cta-heading" heading="Get started">
            <p className={statement}>
              Try it with one unit
              <span className="block text-muted-foreground">
                Teachers request access, students join with a class code
              </span>
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <PrimaryPill href="/request-access">Request teacher access</PrimaryPill>
              <SecondaryPill href="mailto:rushil@scorpioedu.org?subject=Department%20demo">
                Request a department demo
              </SecondaryPill>
            </div>
          </Split>
        </div>
      </div>
    </section>
  );
}

const blurb = "mt-3 flex-1 text-pretty text-[15px] leading-[1.6] text-muted-foreground";

/** "For every teacher, Scorpio is" over the halftone "free" and the three plain facts. Home and /pricing. */
export function FreeWord({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <p
        data-scroll-reveal
        className="mx-auto w-fit text-balance text-center text-[clamp(1.35rem,3vw,2rem)] font-medium tracking-[-0.04em]"
      >
        For every teacher, Scorpio is<span className="sr-only"> free</span>
      </p>
      <div className="mx-auto mt-6 max-w-3xl sm:mt-8">
        <HalftoneFree />
      </div>
      <ul
        data-scroll-reveal
        role="list"
        className="mx-auto mt-8 flex w-fit list-none flex-col gap-3 text-base sm:mt-12 md:flex-row md:items-center md:gap-6 lg:text-lg"
      >
        {["$0, no card needed", "Every course, no trial timer", "No per-student fees"].map(
          (t, i) => (
            <li key={t} className="flex items-center gap-3 md:gap-6">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 24"
                fill="currentColor"
                className={`h-3.5 w-3 ${i === 0 ? "md:hidden" : ""}`}
              >
                <path d="M10 0C11.3 9 12 10.6 20 12C12 13.4 11.3 15 10 24C8.7 15 8 13.4 0 12C8 10.6 8.7 9 10 0Z" />
              </svg>
              {t}
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
