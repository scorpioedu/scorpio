import { Metadata } from "next";

import { AiDataTerms } from "@/components/ai-data-terms";
import { DataFlow } from "@/components/data-flow";
import { AiChoice, DataFlowDiagram } from "@/components/docs-figures";
import { DocHeader, DocList, DocSection, docLink } from "@/components/docs-prose";
import { activeProviderInfo } from "@/lib/ai/provider-info";

export const metadata: Metadata = {
  title: "For schools and families",
  description:
    "What Scorpio collects, where it is stored, which companies handle it, how AI is controlled and how to delete it. One page to send to a school or a parent.",
};

// Wording rules: "not for profit" is fine; never "nonprofit organization", "charity", "donate",
// "tax-deductible" or "applying". Every claim here must match the privacy page and the code.
export default function SchoolsPage() {
  const provider = activeProviderInfo();

  return (
    <article className="w-full pb-20">
      <DocHeader
        title="For schools and families"
        summary="One page for a school reviewing Scorpio, or a parent who wants to know what it does with their child's work. It says what is collected, where it goes, how AI is controlled and how to delete everything."
        meta="Last updated December 31, 2026"
      />

      <DocSection number={1} title="The short version">
        <DocList
          items={[
            {
              term: "What it is",
              description:
                "AP Physics lessons, practice and homework. Teachers assign problem sets, students answer them, and answers are marked as they work.",
            },
            {
              term: "Cost",
              description:
                "Free for teachers and students. AI use is paid for with credits a teacher or school can buy. Students never pay.",
            },
            {
              term: "AI",
              description:
                "Off for students by default. Lessons, practice and answer-key checks work without AI. Grade drafts require a separate class setting.",
            },
            {
              term: "Storage",
              description: "Google Cloud, in the United States.",
            },
            {
              term: "Ads and selling data",
              description: "No ads. Student data is not sold.",
            },
            {
              term: "Leaving",
              description:
                "Anyone can download a copy of their data and delete their account from Settings.",
            },
          ]}
        />
      </DocSection>

      <DocSection number={2} title="What Scorpio collects">
        <DocList
          items={[
            {
              term: "Account",
              description: "Name, email address and whether the person is a teacher or a student.",
            },
            {
              term: "Class",
              description: "Which class a student joined, using a code from their teacher.",
            },
            {
              term: "Schoolwork",
              description:
                "Answers, files a student uploads, grades, practice history and notebook pages.",
            },
            {
              term: "AI chats",
              description: "Only if AI is on for the class: what the student asked and the reply.",
            },
            {
              term: "Not collected",
              description:
                "No home address, phone number, date of birth, precise location, contacts or advertising identifiers.",
            },
          ]}
        />
      </DocSection>

      <DocSection number={3} title="Where it goes">
        <DataFlowDiagram />
        <DataFlow />
      </DocSection>

      <DocSection number={4} title="How AI is controlled">
        <p>
          Scorpio is built so a class can run with no AI at all. A teacher decides, class by class,
          whether students can use it.
        </p>
        <AiChoice />
        <DocList
          items={[
            {
              term: "Off by default",
              description:
                "Teachers turn Raise on for each class. Only then can students request hints or notebook help and their teacher request a summary of recent Raise chats from that class.",
            },
            {
              term: "Hints, not answers",
              description:
                "Raise is constrained specifically to protect human reasoning. Even when a teacher turns it on, it refuses to think for students — replying with hints and questions instead of handing over the answer.",
            },
            {
              term: "A person checks grades",
              description:
                "With Raise on, the teacher can also enable AI grade drafts. Automatic grading and regrading can then send written answers and numeric responses Scorpio cannot interpret to Anthropic. Students see drafts only after the teacher checks and releases them.",
            },
            {
              term: "Masked first",
              description:
                "Before text is sent, Scorpio masks email addresses, phone numbers and the names it knows. Masking can miss things, so students should not type personal details.",
            },
            {
              term: "Students know",
              description: `Raise is presented as an AI helper, never as a person. It currently runs on ${provider.model} from ${provider.company}.`,
            },
          ]}
        />
      </DocSection>

      <DocSection number={5} title={`What ${provider.company} does with the text`}>
        <p>
          The web app and automatic grader use only {provider.company}’s {provider.apiName} for AI.
          If Claude is unavailable, Scorpio leaves answers that need AI for teacher review.
          Answer-key checks still work.
        </p>
        <AiDataTerms />
      </DocSection>

      <DocSection number={6} title="Who can see a student's work">
        <DocList
          items={[
            { term: "The student", description: "Their own work, grades and chats." },
            {
              term: "Their teacher",
              description: "The work and grades of students in that teacher's own classes.",
            },
            {
              term: "Scorpio",
              description:
                "The person who runs Scorpio can reach stored data to fix problems and answer support requests.",
            },
            { term: "Other students", description: "Nothing." },
          ]}
        />
      </DocSection>

      <DocSection number={7} title="What Scorpio does not claim">
        <p>
          Scorpio does not hold a FERPA or COPPA certification, and no outside auditor has reviewed
          it. It is run not for profit by one person. A school that needs a signed data-protection
          agreement, a set retention period or answers to a review form should ask before students
          start, and we will work through it with you.
        </p>
      </DocSection>

      <DocSection number={8} title="Deleting and exporting">
        <p>
          A signed-in person can download their data as one file and delete their account in
          Settings. Deleting removes the profile, answers, uploaded work, notebook, AI chats and
          practice history. A teacher with active classes needs to hand those over first. Billing
          records and backups can follow a separate schedule.
        </p>
        <p>
          Questions, or a request on behalf of a student:{" "}
          <a href="mailto:rushil@scorpioedu.org" className={docLink}>
            rushil@scorpioedu.org
          </a>
          . The full detail is in the{" "}
          <a href="/privacy" className={docLink}>
            privacy policy
          </a>
          .
        </p>
      </DocSection>
    </article>
  );
}
