"use client";

import Image from "next/image";
import { DocHeader, DocSection, DocList, docLink } from "@/components/docs-prose";
import { AiChoice, DocImage } from "@/components/docs-figures";
import { GitHubActivity } from "./github-activity";

const capabilities = [
  {
    term: "Courses and Study",
    description:
      "A problem set and a lesson for every AP Physics unit. Every course problem has been checked by a person, answers are marked as students work, and a wrong answer names the mix-up behind it. None of this uses AI.",
  },
  {
    term: "Optional AI",
    description:
      "Reasoning belongs to the student and teacher. Our core uses no AI, and Raise stays off for students unless their teacher turns it on. Even when on, Raise is constrained specifically to protect human reasoning — it refuses to think for students, giving hints instead of answers. Teachers can also use AI to draft problems and grades, which a student sees only after the teacher has checked them.",
  },
  {
    term: "Mathematical precision",
    description:
      "Dynamic LaTeX rendering (KaTeX) and a visual math builder ensure the language of physics is never a barrier to entry.",
  },
  {
    term: "Immersive learning",
    description:
      "A high-performance interface designed to maximize engagement and minimize cognitive load during complex problem solving.",
  },
  {
    term: "Verifiable governance",
    description:
      "A transparent 4-layer constraint architecture ensures academic integrity and pedagogical consistency at scale.",
  },
];

const waypoints = [
  {
    term: "Instructor shared",
    description: "Every Waypoint is authored by a verified Scorpio teacher, not AI-generated.",
  },
  {
    term: "Peer-validated",
    description: "Modules go through a structured review process before they enter the network.",
  },
  {
    term: "Drop-in ready",
    description: "Browse, preview, and attach Waypoints to your assignments in seconds.",
  },
];

export default function AboutClient() {
  return (
    <article className="w-full pb-20">
      <DocHeader
        illustration="book"
        eyebrow="To reason is human."
        title="About Scorpio"
        summary="Scorpio is AP Physics homework and study, built so students do the thinking: problems checked by a person, answers marked as they work, and AI only where a teacher chooses it."
      />

      <DocSection title="What it does">
        <DocImage
          name="docs-lesson"
          alt="A Scorpio lesson on translational kinetic energy, with a graph of kinetic energy against speed"
          caption="A lesson. Every topic has one, written and checked by people, and free to read without an account."
        />
        <DocList items={capabilities} />
        <AiChoice />
      </DocSection>

      <DocSection id="waypoints" title="The Waypoints network">
        <p>
          High-precision, peer-validated physics modules built by instructors and shared across
          institutions. Drop them straight into your curriculum.
        </p>
        <DocList items={waypoints} />
      </DocSection>

      <DocSection title="Why Scorpio">
        <p className="text-base font-medium tracking-tight text-foreground">To reason is human.</p>
        <p>
          Most AI tools today are answer engines: they provide the result but skip the derivation.
          Reasoning belongs to the student and teacher, so our core uses no AI at all: lessons,
          practice and marking are written and checked by people and run on plain code. Even when a
          teacher turns Raise on, it is constrained specifically to protect human reasoning and
          refuses to think for you.
        </p>
        <DocList
          items={[
            {
              term: "For students",
              description:
                "A lesson and practice for every topic, each answer checked at once, and review that brings back what you missed. No AI unless your teacher turns it on.",
            },
            {
              term: "For teachers",
              description:
                "Dashboards show where students are struggling conceptually, turning classrooms into data-driven learning labs.",
            },
          ]}
        />
        <DocImage
          name="docs-teacher-course"
          alt="A teacher choosing which AP Physics course a class follows, with the units of each course listed"
          caption="A teacher picks a course for a class and gets every unit in order, each with sets ready to assign."
        />
      </DocSection>

      <DocSection id="philosophy" title="Philosophy">
        <p>
          We built Scorpio with one belief: a student who derives the answer will not forget it.
          Where a teacher does turn AI on, the constraint architecture holds it to the same rigor
          you apply in your classroom.
        </p>
        <p>
          There are no shortcuts. Raise is built to give hints and questions, pushing students back
          to first principles instead of handing them the answer, and an AI-drafted grade waits for
          the teacher before a student sees it. The three principles are pedagogy-first
          architecture, institutional integrity, and research-driven development.
        </p>
      </DocSection>

      <DocSection title="Founder">
        <div className="flex items-start gap-5">
          <Image
            src="/headshot-sage.jpg"
            alt="Rushil Mahadevu"
            width={88}
            height={110}
            className="h-[110px] w-[88px] shrink-0 rounded-md border border-border/60 object-cover"
          />
          <div className="space-y-3">
            <p>
              <span className="font-medium text-foreground">Rushil Mahadevu</span>, founder and
              builder (Sage Ridge &apos;28). I&apos;m a student who builds things with AI and
              physics. Most of my work lately has been on verifiable LLM systems and
              high-performance software platforms.
            </p>
            <blockquote className="border-l-2 border-border pl-4">
              I started Scorpio because I think the best way to learn is through the struggle of
              figuring things out yourself. I wanted to build something that gives everyone access
              to that kind of guidance.
            </blockquote>
          </div>
        </div>
      </DocSection>

      <GitHubActivity />

      <DocSection title="Project links">
        <p>
          <a
            href="https://github.com/RushilMahadevu/scorpio"
            target="_blank"
            rel="noopener noreferrer"
            className={docLink}
          >
            Source code on GitHub
          </a>
          {" · "}
          <a href="/research" className={docLink}>
            Read the paper
          </a>
        </p>
      </DocSection>
    </article>
  );
}
