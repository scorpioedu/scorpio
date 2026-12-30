import type { Metadata } from "next";
import Link from "next/link";
import { LessonSearch, type SearchTopic } from "@/components/lessons/lesson-search";
import { CourseContents, type ContentsCourse } from "@/components/lessons/course-contents";
import { JsonLd, OG_IMAGE, SITE, wrap } from "@/components/lessons/lessons-ui";
import { publicCourses } from "@/lib/guides/public";
import { cn } from "@/lib/utils";

// /lessons: the way into Study on the public site. Four course tabs and the chosen course's
// contents, every topic one click away; each topic is a lesson and its practice problems (checked
// as you answer, no account needed). /study redirects here.

export const metadata: Metadata = {
  title: "Free AP Physics Review: Lessons and Practice for AP Physics 1, 2 and C",
  description:
    "Free AP Physics review for every unit of AP Physics 1, AP Physics 2, C: Mechanics and C: E&M. Topic by topic lessons with worked examples, and practice problems checked as you answer.",
  alternates: { canonical: "/lessons" },
  openGraph: {
    title: "Free AP Physics lessons and practice • Scorpio",
    description:
      "Every unit of AP Physics 1, 2 and C, topic by topic: a lesson, worked examples, and practice problems checked as you answer. No account needed.",
    url: "/lessons",
    images: OG_IMAGE,
  },
  twitter: {
    card: "summary_large_image",
    images: OG_IMAGE,
    title: "Free AP Physics lessons and practice • Scorpio",
    description:
      "Every unit of AP Physics 1, 2 and C, topic by topic: a lesson, worked examples, and practice problems checked as you answer. No account needed.",
  },
};

export default async function LessonsPage() {
  const courses = await publicCourses();
  const topicTotal = courses.reduce((n, c) => n + c.topicCount, 0);
  const search: SearchTopic[] = courses.flatMap((c) =>
    c.units.flatMap((u) =>
      u.topics.map((t) => ({
        course: c.name,
        unit: u.unit,
        unitTitle: u.title,
        id: t.id,
        title: t.title,
        href: t.href,
      })),
    ),
  );
  // Only what the contents list shows goes to the browser (summaries stay on the server).
  const contents: ContentsCourse[] = courses.map((c) => ({
    id: c.id,
    name: c.name,
    href: c.href,
    topicCount: c.topicCount,
    units: c.units.map((u) => ({
      unit: u.unit,
      title: u.title,
      href: u.href,
      topics: u.topics.map((t) => ({ id: t.id, title: t.title, href: t.href })),
    })),
  }));

  return (
    <div data-lessons-enter>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Free AP Physics lessons and practice",
          url: `${SITE}/lessons`,
          hasPart: courses.map((c) => ({
            "@type": "Course",
            name: `${c.name} lessons`,
            url: `${SITE}${c.href}`,
            description: c.description,
            provider: { "@type": "Organization", name: "Scorpio", url: SITE },
          })),
        }}
      />

      {/* Pick a course, read its contents, open a topic: the page is the way in, nothing else. */}
      <section
        aria-labelledby="lessons-heading"
        className={cn(wrap, "pb-16 pt-8 sm:pb-24 sm:pt-10")}
      >
        <div className="flex flex-col gap-4 pb-6 md:flex-row md:items-center md:justify-between md:gap-8">
          <h1
            id="lessons-heading"
            className="text-balance text-[clamp(1.6rem,2.6vw,1.9rem)] font-medium leading-tight tracking-[-0.035em]"
          >
            Free AP Physics lessons and practice
          </h1>
          <div className="w-full md:max-w-sm">
            <LessonSearch topics={search} compact />
          </div>
        </div>

        <CourseContents courses={contents} />

        <p className="mt-6 text-pretty text-sm text-muted-foreground">
          {topicTotal} topics, free, no account needed. Every problem has been checked by a person.{" "}
          <Link
            href="/signup?role=student&next=/student/study"
            prefetch={false}
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
          >
            Create a free account
          </Link>{" "}
          to save your answers.
        </p>
      </section>
    </div>
  );
}
