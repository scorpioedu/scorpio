import { notFound } from "next/navigation";
import { Breadcrumbs, wrap } from "@/components/lessons/lessons-ui";
import { PrimaryPill, SecondaryPill } from "@/components/landing/split-kit";
import { Actions, Question } from "@/components/warm-ups/project";
import { Guide, StudentPdf, StudentSheet } from "@/components/warm-ups/materials";
import { library, warmUps } from "@/data/warm-ups";
import { warmUpPath } from "@/lib/warm-up-intent";
import { resourceMetadata } from "../metadata";

export const dynamicParams = false;
export function generateStaticParams() {
  return warmUps.map(({ slug }) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
async function getItem({ params }: Props) {
  const { slug } = await params;
  return warmUps.find((item) => item.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props) {
  return resourceMetadata(await getItem(props));
}

export default async function WarmUpPage(props: Props) {
  const item = await getItem(props);
  return (
    <article className={wrap + " pt-8 pb-20"} data-lessons-enter>
      <StudentSheet item={item} />
      <Breadcrumbs
        items={[
          { label: "Scorpio Warm-Ups", href: library },
          { label: `${item.topic} · ${item.subject}` },
        ]}
      />
      <h1 className="mt-5 text-balance text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
        {item.title}
      </h1>
      <p className="mt-2 text-muted-foreground">AP Physics 1 · 5 minutes · Paper or projector</p>
      <Actions item={item} pdf={<StudentPdf item={item} />}>
        <Guide item={item} />
      </Actions>
      <Question item={item} />
      <div className="mt-10 grid gap-6 border-y py-7 sm:grid-cols-2 sm:gap-[5vw]">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Check your prediction</h2>
          {item.work}
        </div>
        <div>
          <h2 className="mb-2 text-lg font-semibold">Exit check</h2>
          {item.exit}
        </div>
      </div>
      <div className="mt-10">
        <h2 className="text-2xl font-medium tracking-tight">What would you reteach?</h2>
        <p className="my-4 max-w-2xl text-pretty text-muted-foreground">
          This warm-up collects no responses. With teacher access, choose up to 10 questions from{" "}
          <strong className="font-medium text-foreground">{item.set}</strong> to see patterns in
          your class’s online answers.
        </p>
        <div className="flex flex-wrap gap-3">
          <PrimaryPill href={warmUpPath("/demos/teacher", item.slug)}>
            Explore teacher demo (sample data)
          </PrimaryPill>
          <SecondaryPill href={warmUpPath("/request-access", item.slug)}>
            Request teacher access
          </SecondaryPill>
        </div>
      </div>
    </article>
  );
}
