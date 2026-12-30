"use client";

// Study > Progress: every course the student has read or practised in, unit by unit (lessons read
// and topics strong), the mix-ups they make most, and a read-only link they can hand a teacher (no account needed to open it; it can be
// replaced or turned off at any time).
import { GradedExamples } from "@/components/student/graded-examples";
import { RouteLoading } from "@/components/route-loading";
import { useState } from "react";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { RefreshCwIcon as AnimatedRefreshCw } from "@animateicons/react/lucide/refresh-cw-icon";
import { UnlinkIcon as AnimatedUnlink } from "@animateicons/react/lucide/unlink-icon";
import { WorkspaceHeader, WorkspaceSummary } from "@/components/ui/workspace";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  InReviewMark,
  LEVEL_LABEL,
  LevelMeter,
  ReadMark,
  plural,
  topicStudyHref,
  topicIndex,
  topicPracticeHref,
  useStudyProgress,
} from "@/components/student/study-ui";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { createShareLink, shareUrl, stopSharing, type ProgressReply } from "@/lib/study/client";
import type { StudyCourse } from "@/lib/study/catalog";

export default function StudyProgressPage() {
  const state = useStudyProgress();

  return (
    <div className="space-y-8">
      <WorkspaceHeader title="Progress">
        <Button asChild variant="outline" size="sm">
          <Link href="/student/study">
            <ClickIcon icon={AnimatedArrowLeft} aria-hidden />
            Back to Study
          </Link>
        </Button>
      </WorkspaceHeader>

      {state.status === "loading" ? (
        <RouteLoading layout="report" label="Loading your progress…" />
      ) : state.status === "error" ? (
        <div role="alert" className="space-y-3 rounded-2xl border border-border p-5">
          <p className="text-sm text-muted-foreground">{state.message}</p>
          <Button variant="outline" size="sm" onClick={state.reload}>
            Try again
          </Button>
        </div>
      ) : (
        <ProgressBody
          progress={state.progress}
          onShareToken={(shareToken) => state.setProgress({ ...state.progress, shareToken })}
        />
      )}
    </div>
  );
}

function ProgressBody({
  progress,
  onShareToken,
}: {
  progress: ProgressReply;
  onShareToken: (token: string | null) => void;
}) {
  const topics = topicIndex(progress.courses);
  const started = progress.courses.filter(
    (c) => c.attempted > 0 || c.units.some((u) => u.read > 0),
  );
  return (
    <>
      <WorkspaceSummary
        label="Your Study totals"
        items={[
          { label: "Problems tried", value: progress.answered },
          { label: "Correct", value: progress.correct },

          { label: "To review", value: plural(progress.dueCount, "topic") },
        ]}
      />

      <p className="text-sm text-muted-foreground">
        Practice totals count the latest result for each problem.
      </p>
      <section aria-labelledby="study-mixups" className="space-y-3">
        <h2 id="study-mixups" className="text-lg font-semibold tracking-tight">
          Common mix-ups in your answers
        </h2>
        {progress.misconceptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            None yet. When a wrong answer matches a common mix-up, it is named here.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border bg-card">
            {progress.misconceptions.map((m) => {
              const target = topics.get(progress.recommendations?.[m.id] ?? "");
              return (
                <li key={m.id} className="space-y-1 px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-sm font-medium">{m.label}</p>
                    <p className="text-sm tabular-nums text-foreground">
                      {m.count === 1 ? "Once" : `${m.count} times`}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">{m.description}</p>
                  {target && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {target.topic.lessonHref && (
                        <Button asChild variant="outline" size="sm">
                          <Link href={target.topic.lessonHref}>Lesson · {target.topic.id}</Link>
                        </Button>
                      )}
                      {target.topic.problems > 0 && (
                        <Button asChild size="sm">
                          <Link href={topicPracticeHref(target.course.id, target.topic.id)}>
                            Practice
                          </Link>
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <GradedExamples />
      <p className="text-sm leading-relaxed text-muted-foreground">
        Read totals count topics with lessons you opened. Strong totals count topics with practice
        problems and track mastery from Study answers: at least 4 answered, 80% correct, and no
        active review.
      </p>
      {started.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-border p-6">
          <p className="text-sm text-muted-foreground">
            Nothing yet. Read a lesson or answer a few problems on any topic and your progress shows
            up here.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/student/study">Pick a topic</Link>
          </Button>
        </div>
      ) : (
        started.map((course) => <CourseProgress key={course.id} course={course} />)
      )}

      <ShareCard token={progress.shareToken} onToken={onShareToken} />
    </>
  );
}

function CourseProgress({ course }: { course: StudyCourse }) {
  const headingId = `progress-${course.id}`;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-sm font-semibold tracking-tight">
        {course.name}
      </h2>
      <div className="divide-y divide-border rounded-2xl border border-border">
        {course.units
          .filter((u) => u.practisable > 0 || u.lessons > 0)
          .map((unit) => {
            const touched = unit.topics.filter((t) => t.attempted > 0 || t.read);
            const counts = [
              unit.lessons > 0 && `${unit.read} of ${unit.lessons} read`,
              unit.practisable > 0 && `${unit.strong} of ${unit.practisable} strong`,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <div key={unit.unit} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <h3 className="text-sm font-medium">
                    Unit {unit.unit} · {unit.title}
                  </h3>
                  <div className="flex items-center gap-3">
                    <span className="text-sm tabular-nums text-foreground">{counts}</span>
                    {unit.practisable > 0 && (
                      <Progress
                        value={(unit.strong / unit.practisable) * 100}
                        aria-label={`Unit ${unit.unit}: ${unit.strong} of ${unit.practisable} topics strong`}
                        className="w-24"
                      />
                    )}
                  </div>
                </div>
                {touched.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Not started</p>
                ) : (
                  <ul className="space-y-1.5">
                    {touched.map((topic) => {
                      const href = topicStudyHref(course.id, topic);
                      const name = (
                        <>
                          <span className="mr-1.5 tabular-nums text-muted-foreground">
                            {topic.id}
                          </span>
                          {topic.title}
                        </>
                      );
                      return (
                        <li
                          key={topic.id}
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
                        >
                          <ReadMark read={topic.read} />
                          <LevelMeter level={topic.level} />
                          {href ? (
                            <Link
                              href={href}
                              className="min-w-0 flex-1 basis-48 underline-offset-4 hover:underline"
                            >
                              {name}
                            </Link>
                          ) : (
                            <span className="min-w-0 flex-1 basis-48">{name}</span>
                          )}
                          {topic.inReview && <InReviewMark />}
                          <span className="text-sm tabular-nums text-foreground">
                            {topic.attempted > 0
                              ? `${topic.correct}/${topic.attempted} right · ${LEVEL_LABEL[topic.level]}`
                              : topic.problems > 0
                                ? "Not practised yet"
                                : "Lesson only"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
      </div>
    </section>
  );
}

function ShareCard({
  token,
  onToken,
}: {
  token: string | null;
  onToken: (token: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const url = token ? shareUrl(token) : null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setStatus(null);
    try {
      await action();
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : "Something went wrong.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const create = (fresh: boolean) =>
    run(async () => {
      onToken(await createShareLink(authenticatedFetch));
      setStatus({
        text: fresh
          ? "New link made. The old one no longer works."
          : "Link made. Copy it to share.",
      });
    });

  const stop = () =>
    run(async () => {
      await stopSharing(authenticatedFetch);
      onToken(null);
      setStatus({ text: "Sharing is off. The link no longer works." });
    });

  return (
    <section
      aria-labelledby="study-share"
      className="space-y-4 rounded-2xl border border-border p-5"
    >
      <div className="space-y-1">
        <h2 id="study-share" className="text-sm font-semibold tracking-tight">
          Share with your teacher
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Make a read-only link to your Study progress, with your name on it. Anyone with the link
          can open it, no account needed, so send it only to people you want to see it. You can make
          a new link or turn sharing off at any time.
        </p>
      </div>

      {url ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="study-share-url" className="text-xs font-medium text-muted-foreground">
              Your link
            </label>
            <Input
              id="study-share-url"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="max-w-xl font-mono text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              text={url}
              label="Copy link"
              error="Could not copy. Select the link and copy it yourself."
              size="sm"
              disabled={busy}
            />
            <Button size="sm" variant="outline" onClick={() => create(true)} disabled={busy}>
              <ClickIcon icon={AnimatedRefreshCw} aria-hidden />
              Make a new link
            </Button>
            <Button size="sm" variant="ghost" onClick={stop} disabled={busy}>
              <ClickIcon icon={AnimatedUnlink} aria-hidden />
              Stop sharing
            </Button>
          </div>
        </div>
      ) : (
        <StatefulButton
          size="sm"
          onClick={() => create(false)}
          disabled={busy}
          state={busyState(busy)}
          loadingText="Making link…"
          icon={<Link2 aria-hidden />}
        >
          Create link
        </StatefulButton>
      )}

      <p
        aria-live="polite"
        className={status?.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
      >
        {status?.text}
      </p>
    </section>
  );
}
