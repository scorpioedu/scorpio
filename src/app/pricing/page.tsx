import { LandingFAQ } from "@/components/landing-faq";
import { HomeScrollReveal } from "@/components/landing/home-interactions";
import reveal from "@/components/landing/home-reveal.module.css";
import { ColumnGuides } from "@/components/landing/line-art";
import {
  aiCompany,
  aiHintCost,
  aiModelName,
  aiRates,
  freeMonthly,
  PlanCards,
} from "@/components/landing/plan-cards";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import {
  CircleLink,
  PrimaryPill,
  SecondaryPill,
  label,
  Section,
  Split,
  statement,
} from "@/components/landing/split-kit";
import { HalftoneFree } from "@/components/landing/reaching-hands";
import { creditAmount, minimumTopUp } from "@/lib/public-pricing";
import {
  ANNUAL_CAP_CENTS,
  MIN_STUDENTS,
  REFERRER_CENTS,
  WELCOME_CENTS,
} from "../../../functions/src/referral-rules";

/*
 * Pricing, in the home page's format: three sections. Free (the halftone "free" and the two plan
 * cards), AI at cost (three plain facts, the rates table and the referral), then the questions.
 * Prices follow the same policy constants as the homepage and the billing service.
 */

const facts = [
  {
    title: `${freeMonthly} free every month`,
    body: "Every network gets it, whether or not you top up. It does not carry over.",
  },
  {
    title: `Top up from ${minimumTopUp}`,
    body: "Polar's processing fee is shown before you pay. Paid credit never expires, and schools can pay by invoice.",
  },
  {
    title: "Refer a colleague",
    body: `Refer a teacher in another network. Once they have ${MIN_STUDENTS} students and class results, their network gets ${creditAmount(WELCOME_CENTS)} in AI credit and yours gets ${creditAmount(REFERRER_CENTS)}, up to ${creditAmount(ANNUAL_CAP_CENTS)} per year for your referrals.`,
  },
];

export default function PricingPage() {
  return (
    <div
      id="pricing-page"
      className={`${reveal.scope} relative isolate min-h-screen bg-background`}
    >
      <SiteHeader />

      <main id="main" className="relative isolate overflow-x-clip pt-14">
        <ColumnGuides />
        <HomeScrollReveal />

        {/* ── Free ──────────────────────────────────────────────────────── */}
        <section aria-labelledby="pricing-heading" className="border-b border-border/60">
          <div className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-16 lg:py-[5.5rem]">
            <div className="grid gap-4 md:grid-cols-2 md:gap-12">
              <div className="flex items-start justify-between md:block">
                <h1 id="pricing-heading" className={label}>
                  Pricing
                </h1>
                <div className="-mt-2 w-[55%] max-w-48 md:-ml-2 md:mt-4 md:w-[85%] md:max-w-none">
                  <HalftoneFree />
                </div>
              </div>
              <div>
                <p className={statement}>
                  Teaching with Scorpio is free.
                  <span className="block text-muted-foreground">AI is optional.</span>
                </p>
                <p className="mt-4 max-w-[455px] text-base leading-relaxed text-foreground/80 md:mt-5 md:text-lg">
                  Assign problems, grade work, and see what to reteach. Each network also gets{" "}
                  {freeMonthly} in AI credit every month.
                </p>
                <div className="mt-6 flex flex-wrap gap-3 md:mt-8">
                  <PrimaryPill href="/request-access">Request teacher access</PrimaryPill>
                  <SecondaryPill href="/contact">Ask about invoices</SecondaryPill>
                </div>
              </div>
            </div>

            <div className="mt-8 md:mt-20">
              <PlanCards />
            </div>
          </div>
        </section>

        {/* ── AI at cost ────────────────────────────────────────────────── */}
        <Section labelledBy="billing-heading">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="billing-heading" heading="AI at cost">
              <p className={statement}>
                {`You pay what ${aiCompany} charges us`}
                <span className="block text-muted-foreground">
                  from a balance you top up, never marked up
                </span>
              </p>
            </Split>
          </div>

          <div
            data-scroll-reveal
            className={`${reveal.stagger} mt-20 grid gap-10 border-t border-border/60 pt-12 sm:mt-28 md:grid-cols-3 md:gap-12`}
          >
            {facts.map((f) => (
              <div key={f.title}>
                <h3 className="text-lg font-medium">{f.title}</h3>
                <p className="mt-3 text-pretty text-[15px] leading-[1.6] text-muted-foreground">
                  {f.body}
                </p>
              </div>
            ))}
          </div>

          <div data-scroll-reveal className="mt-12 rounded-xl border border-border sm:mt-16">
            <table className="hidden w-full border-collapse text-left text-[15px] md:table">
              <caption className="sr-only">{`${aiModelName} rates and what a dollar buys`}</caption>
              <thead>
                <tr className="border-b border-border font-mono text-xs lowercase text-muted-foreground">
                  <th scope="col" className="px-6 py-4 font-normal">
                    Rate period
                  </th>
                  <th scope="col" className="px-6 py-4 font-normal">
                    Input, per 1M tokens
                  </th>
                  <th scope="col" className="px-6 py-4 font-normal">
                    Output, per 1M tokens
                  </th>
                  <th scope="col" className="px-6 py-4 font-normal">
                    Raise hints per $1
                  </th>
                </tr>
              </thead>
              <tbody>
                {aiRates.map((r) => (
                  <tr key={r.period} className="border-b border-border/60 last:border-b-0">
                    <th scope="row" className="px-6 py-4 font-normal">
                      {r.period}
                    </th>
                    <td className="px-6 py-4 tabular-nums">{r.input}</td>
                    <td className="px-6 py-4 tabular-nums">{r.output}</td>
                    <td className="px-6 py-4 tabular-nums">
                      about {r.hintsPerDollar.toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y md:hidden" aria-label={`${aiModelName} rates`}>
              {aiRates.map((rate) => (
                <li key={rate.period} className="p-5">
                  <h3 className="font-medium">{rate.period}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    About {rate.hintsPerDollar.toLocaleString("en-US")} Raise hints per $1
                  </p>
                  <dl className="mt-4 space-y-1 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt>Per 1M input tokens</dt>
                      <dd className="tabular-nums">{rate.input}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Per 1M output tokens</dt>
                      <dd className="tabular-nums">{rate.output}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {`${aiModelName}. A Raise hint costs ${aiHintCost}. Hint counts are estimates from the average hint so far.`}
            </p>
            <CircleLink href="/contact" className="shrink-0">
              Ask about invoices
            </CircleLink>
          </div>
        </Section>

        <LandingFAQ minimal />
      </main>

      <SiteFooter />
    </div>
  );
}
