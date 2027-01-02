"use client";

import Link from "next/link";
import { homeRowLink } from "@/components/dashboard/home-row";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  PenLine,
} from "lucide-react";
import {
  DonutChart,
  DonutChartPlot,
  DonutChartCenter,
  DonutChartLegend,
} from "@/components/beui/components/charts/donut-chart";
import {
  HeatCalendar,
  HeatCalendarGrid,
  HeatCalendarTooltip,
} from "@/components/beui/components/charts/heat-calendar";
import { Button } from "@/components/ui/button";
import { homeDeadline, type StudentHomeData } from "@/lib/student-home";
import { WEEKS } from "@/lib/submission-activity";
import { homeColumns, homePanel } from "./home-skeleton";

const heading =
  "flex min-h-8 items-center justify-between gap-2 text-[17px] font-semibold tracking-tight";
const hint = "text-[13px] font-normal text-muted-foreground";
const row = `${homeRowLink} min-h-[62px] gap-3 py-2 text-sm font-medium xl:text-[15px]`;
const icon =
  "grid size-8 shrink-0 place-items-center rounded-full border border-foreground/10 text-muted-foreground group-hover:text-accent-foreground max-[360px]:hidden";
const name =
  "min-w-0 flex-1 [overflow-wrap:anywhere] group-hover:text-accent-foreground [&>span:first-child]:line-clamp-2";
const meta = "mt-0.5 block text-[13px] font-normal text-muted-foreground";

function Insights({ data }: { data: StudentHomeData }) {
  const router = useRouter();
  const total = data.items.length,
    completed = data.history.length;
  const segments = [
    { id: "submitted", name: "Turned in", color: "var(--primary)", value: completed },
    { id: "open", name: "To do", color: "var(--accent-foreground)", value: total - completed },
  ];
  const max = Math.max(1, ...data.activity.counts);
  const values = Array.from({ length: WEEKS }, (_, w) =>
    data.activity.counts.slice(w * 7, w * 7 + 7).map((n) => n / max),
  );
  // A nearly complete class with one outstanding task should never read 100%.
  const percent = completed === total ? 100 : Math.min(99, Math.round((100 * completed) / total));
  return (
    <div className={homePanel}>
      <section>
        <h2 className={heading}>
          Assigned work{" "}
          <span className={hint}>
            {total} {total === 1 ? "assignment" : "assignments"}
          </span>
        </h2>
        <DonutChart
          label="Assignment completion"
          segments={segments}
          gap={4}
          thickness={20}
          onSelect={(id) =>
            router.push(id === "submitted" ? "/student/grades" : "/student/assignments")
          }
        >
          <div className="mt-1.5 grid grid-cols-[44%_minmax(0,1fr)] items-center gap-3 sm:gap-6">
            <DonutChartPlot className="max-w-[151px]">
              <DonutChartCenter>
                {(segment) => (
                  <div className="text-center">
                    <strong className="block text-[clamp(21px,6vw,28px)] leading-none font-semibold tracking-tight">
                      {segment ? segment.value : percent + "%"}
                    </strong>
                    <span className="text-[11px] text-muted-foreground">
                      {segment?.name ?? "Turned in"}
                    </span>
                  </div>
                )}
              </DonutChartCenter>
            </DonutChartPlot>
            <DonutChartLegend
              className="[&_[data-donut-legend]]:px-1 [&_[data-donut-legend]>span:first-child]:gap-2 [&_[data-donut-legend]>span:last-child]:hidden max-sm:[&_.text-sm]:text-xs"
              renderValue={(s) => <b className="font-semibold">{s.value}</b>}
            />
          </div>
        </DonutChart>
      </section>
      {completed > 0 && (
        <section className="border-t pt-5">
          <h2 className={heading}>
            Submissions <span className={hint}>{WEEKS} weeks</span>
          </h2>
          {data.activity.counts.some(Boolean) ? (
            <HeatCalendar
              className="mt-1.5 w-full"
              color="var(--primary)"
              weeks={WEEKS}
              endDate={new Date(data.activity.end)}
              maxCount={max}
              values={values}
              unit="submitted"
            >
              <HeatCalendarGrid className="!w-full">
                <HeatCalendarTooltip />
              </HeatCalendarGrid>
            </HeatCalendar>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">
              No dated submissions in the last {WEEKS} weeks.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function ListHeading({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <h2 className={heading}>{title}</h2>
      <Link
        href={href}
        className="inline-flex min-h-8 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
      >
        {label}
        <ArrowUpRight className="size-3.5" />
      </Link>
    </div>
  );
}

function Due({ date, now }: { date: Date | null; now: number }) {
  const { text, late } = homeDeadline(date, now);
  return (
    <span title={date?.toLocaleString()} className={late ? "text-destructive" : ""}>
      {text}
    </span>
  );
}

function ProgressText({ a }: { a: StudentHomeData["remaining"][number] }) {
  const count = a.answered.length;
  if (!count) return a.started ? "Draft saved" : null;
  return a.started
    ? `${a.answered.filter(Boolean).length} of ${count} answered`
    : `${count} ${count === 1 ? "question" : "questions"}`;
}

export function HomeWork({
  data,
  now,
  first,
  sourceName,
}: {
  data: StudentHomeData;
  now: number;
  first: boolean;
  sourceName: (item: StudentHomeData["items"][number]) => string | undefined;
}) {
  const { lead, remaining, history } = data;
  const href = (id: string) =>
    "/student/assignment-view?id=" + encodeURIComponent(id) + "&from=home";
  if (!data.items.length)
    return (
      <section className="flex flex-col items-center gap-5 py-24">
        <h2 className="text-xl font-semibold tracking-tight">No assignments yet</h2>
        <Button asChild variant="outline">
          <Link href="/student/study">
            Open Study <ArrowRight />
          </Link>
        </Button>
      </section>
    );
  return (
    <div className={homeColumns}>
      <div className={history.length ? "space-y-5 pt-1" : "pt-1"}>
        {lead ? (
          <section>
            <ListHeading title="To do" href="/student/assignments" label="Assignments" />
            <div className="flex items-center justify-between gap-3 pt-2 pb-4 max-sm:flex-col max-sm:items-stretch">
              <div className="min-w-0">
                <h3
                  title={lead.title}
                  className="line-clamp-3 [overflow-wrap:anywhere] text-[19px] xl:text-[21px] leading-tight font-semibold tracking-tight"
                >
                  {lead.title}
                </h3>
                {sourceName(lead) && <p className={meta}>From {sourceName(lead)}</p>}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
                  {lead.started && lead.answered.length > 0 && lead.answered.length <= 15 && (
                    <span aria-hidden className="hidden h-1.5 w-16 gap-0.5 sm:flex">
                      {lead.answered.map((filled, i) => (
                        <span
                          key={i}
                          className={
                            filled ? "flex-1 rounded-sm bg-primary" : "flex-1 rounded-sm bg-border"
                          }
                        />
                      ))}
                    </span>
                  )}
                  {(lead.answered.length > 0 || lead.started) && (
                    <>
                      <span>
                        <ProgressText a={lead} />
                      </span>
                      <span aria-hidden className="max-[360px]:hidden">
                        ·
                      </span>
                    </>
                  )}
                  <Due date={lead.dueDate} now={now} />
                </div>
              </div>
              <Button asChild className="h-9 shrink-0 rounded-full px-4 text-[13px] max-sm:h-11">
                <Link href={href(lead.id) + (first ? "&first=1" : "")}>
                  {lead.started ? "Continue" : "Start"}
                  <span className="sr-only"> {lead.title}</span>
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
            {remaining.map((a) => (
              <Link key={a.id} href={href(a.id)} className={row}>
                <span className={icon}>
                  {a.started ? <PenLine className="size-4" /> : <FileText className="size-4" />}
                </span>
                <span className={name}>
                  <span title={a.title}>{a.title}</span>
                  <span className={meta}>
                    <ProgressText a={a} />
                    {sourceName(a) && (a.answered.length || a.started ? " · " : "") + sourceName(a)}
                  </span>
                </span>
                <span className="max-w-[38%] text-right text-[13px] font-normal text-muted-foreground">
                  <Due date={a.dueDate} now={now} />
                </span>
              </Link>
            ))}
          </section>
        ) : (
          <section className="flex flex-wrap items-center gap-3 py-4">
            <CheckCircle2 className="size-5 text-accent-foreground" />
            <h2 className="text-lg font-semibold tracking-tight">All caught up</h2>
            <Button asChild variant="outline" size="sm" className="ml-auto">
              <Link href="/student/study">
                Open Study <ArrowRight />
              </Link>
            </Button>
          </section>
        )}
        {history.length > 0 && (
          <section className="border-t pt-5">
            <ListHeading title="Recent submissions" href="/student/grades" label="Grades" />
            {history.slice(0, 3).map((a) => (
              <Link key={a.id} href={href(a.id)} className={row}>
                <span className={icon}>
                  {a.released ? (
                    <ClipboardCheck className="size-4" />
                  ) : (
                    <Clock3 className="size-4" />
                  )}
                </span>
                <span className={name}>
                  <span title={a.title}>{a.title}</span>
                  <span className={meta}>
                    Submitted
                    {a.submittedAt
                      ? " " +
                        a.submittedAt.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })
                      : ""}
                  </span>
                </span>
                <span
                  className={
                    a.score == null
                      ? "max-w-[38%] text-right text-[13px] font-normal text-muted-foreground"
                      : "tabular-nums"
                  }
                >
                  {a.score != null ? a.score + "%" : a.released ? "Graded" : "Awaiting grade"}
                </span>
              </Link>
            ))}
          </section>
        )}
      </div>
      <Insights data={data} />
    </div>
  );
}
