import { Metadata } from "next";
import { DocHeader, DocSection, docLink } from "@/components/docs-prose";
import { AiDataTerms } from "@/components/ai-data-terms";
import { DataFlow } from "@/components/data-flow";
import { DataFlowDiagram } from "@/components/docs-figures";
import { activeProviderInfo } from "@/lib/ai/provider-info";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Learn what Scorpio collects, how Anthropic processes AI requests, and how to request export or deletion.",
};

const aiCompany = activeProviderInfo().company;

const sections = [
  {
    title: "Information collection",
    content:
      "We collect information you provide directly to us: account details (name, email), profile settings, and educational data generated during tutoring sessions (chat logs, mathematical inputs, and assignments).",
  },
  {
    title: "How we use data",
    content:
      "Account information and learning records are used to provide classroom, tutoring, and grading features. School records must not be used for unrelated research or model training without an appropriate separate agreement.",
  },
  {
    title: "Sharing and disclosure",
    content: `Scorpio does not sell student data. Firebase/Google Cloud hosts account and learning records. The web app and automatic grader use only ${aiCompany}’s Claude API for AI. Teachers must turn on Raise and give separate permission for AI grade drafts in class settings before automatic grading or regrading can send written answers or hard-to-read numeric responses to Anthropic. Turning Raise off also turns grade drafts off. Answer-key checks run without AI. Polar processes billing events. Amazon SES delivers signup codes and classroom notifications. Authorized educators can access records within their permitted classroom or network scope. Text masking reduces some identifiers but does not guarantee anonymization.`,
  },
  {
    title: "Public website traffic",
    content:
      "We use Vercel Web Analytics to count visits to selected public pages, including demos, lessons and teacher resources. We send the public page address without query parameters or fragments. The referring site’s origin may be included. We skip visits with a more detailed referrer. We exclude sign-in, registration, access requests, invitations, shared study links and private portals. We do not send form entries, account IDs, answers or grades as analytics events.",
  },
  {
    title: "Technical security",
    content:
      "We implement industry-standard encryption for data at rest and in transit. All educational records are protected via Firebase Security Rules and granular role-based access control (RBAC).",
  },
  {
    title: "Compliance standards",
    content:
      "School deployment requires review of student ages, provider terms, school authorization, and applicable data-protection agreements. Scorpio does not claim a blanket FERPA or COPPA certification. Student AI use must not begin until the provider arrangement permits the intended age group.",
  },
];

export default function PrivacyPage() {
  return (
    <article className="w-full pb-20">
      <DocHeader
        title="Privacy Policy"
        summary="Education requires trust. This policy describes how Scorpio keeps student data secure while enabling AI-assisted learning."
        meta="Last updated December 31, 2026"
      />

      <DocSection number={1} title="Where your data goes">
        <p>
          Every place that receives or keeps data from Scorpio, and what each one gets. The sections
          after this give the detail.
        </p>
        <DataFlowDiagram />
        <DataFlow />
        <h3 className="pt-3 text-base font-semibold text-foreground">
          What {aiCompany} does with the text
        </h3>
        <AiDataTerms />
      </DocSection>

      {sections.map((s, i) => (
        <DocSection key={s.title} number={i + 2} title={s.title}>
          <p>{s.content}</p>
        </DocSection>
      ))}

      <DocSection number={sections.length + 2} title="Your data rights">
        <p>
          Under various global regulations, you have the right to access, export, or request the
          deletion of your personal information. Signed-in users can download a copy of their data
          and delete their account in settings. Teacher accounts with active classes or network
          ownership require a supported handoff first. Deletion covers account profiles,
          submissions, uploaded work, notebooks, tutoring sessions, practice history, and
          portfolios. Billing/security records and provider backups may follow separate retention
          schedules; contact us to establish a school-specific retention and deletion agreement
          before onboarding.
        </p>
        <p>
          To request a data export or ask a privacy question, email{" "}
          <a href="mailto:rushil@scorpioedu.org" className={docLink}>
            rushil@scorpioedu.org
          </a>
          .
        </p>
      </DocSection>
    </article>
  );
}
