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
  Section,
  Split,
  statement,
} from "@/components/landing/split-kit";
import { FreeWord } from "@/components/landing/split-sections";

/*
 * Pricing, in the home page's format: three sections. Free (the halftone "free" and the two plan
 * cards), AI at cost (three plain facts, the rates table and the referral), then the questions.
 * Every number comes from plan-cards.tsx, so this page and the home page never disagree.
 */

const facts = [
  {
    title: `${freeMonthly} free every month`,
    body: "Every network gets it, whether or not you top up. It does not carry over.",
  },
  {
    title: "Top up from $5",
    body: "Polar's processing fee is shown before you pay. Paid credit never expires, and schools can pay by invoice.",
  },
  {
    title: "Refer a colleague",
    body: "You get $5 of AI and they get $2, once their first class has results.",
  },
];

export default function PricingPage() {
  return (
    <div
      id="pricing-page"
      className={`${reveal.scope} relative isolate min-h-screen bg-background`}
    >
      <SiteHeader />

      <main className="relative isolate overflow-x-clip pt-14">
        <ColumnGuides />
        <HomeScrollReveal />

        {/* ── Free ──────────────────────────────────────────────────────── */}
        <Section labelledBy="pricing-heading">
          <div data-scroll-reveal className={reveal.stagger}>
            <Split id="pricing-heading" heading="Pricing">
              <p className={statement}>
                Nothing to teach with
                <span className="block text-muted-foreground">
                  AI is optional, and paid at what it costs us
                </span>
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <PrimaryPill href="/request-access">Request teacher access</PrimaryPill>
                <SecondaryPill href="/contact">Pay by invoice</SecondaryPill>
              </div>
            </Split>
          </div>

          <FreeWord className="mt-20 sm:mt-28" />

          <div data-scroll-reveal className="mt-20 sm:mt-28">
            <PlanCards />
          </div>
        </Section>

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

          <div data-scroll-reveal className="mt-16 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[560px] border-collapse text-left text-[15px]">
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
          </div>

          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {`${aiModelName}. A Raise hint costs ${aiHintCost}. Hint counts are estimates from the average hint so far. Google Classroom and Canvas integrations are not built yet, and Scorpio does not claim blanket FERPA or COPPA certification.`}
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
