import { NextResponse } from "next/server";
import { withAuthorizedRequest } from "@/lib/auth-verify";
import { errorResponse } from "@/lib/api-errors";
import { studySummary } from "@/lib/study/catalog";
import { dueTopics } from "@/lib/study/progress";
import { loadUnitGuide } from "@/lib/guides";
import { loadPool } from "@/lib/study/pool";
import { readProgress, readShareToken } from "@/lib/study/store";

/**
 * GET /api/study/progress[?course=ap-physics-1] -> StudySummary & { shareToken } for the signed-in
 * student. With `course`, `courses` holds only that course (the lesson reader needs one).
 */
export const GET = withAuthorizedRequest(
  async (req, { caller, profile, requestId }) => {
    if (profile.role !== "student")
      return NextResponse.json({ error: "Student account required" }, { status: 403 });
    try {
      const [pool, progress, shareToken] = await Promise.all([
        loadPool(),
        readProgress(caller.uid),
        readShareToken(caller.uid),
      ]);
      const now = new Date();
      const summary = await studySummary(pool, progress, now);
      const only = req.nextUrl.searchParams.get("course");
      const courses = only ? summary.courses.filter((c) => c.id === only) : summary.courses;
      // Suggest only lessons explicitly tagged by the author, from a course the
      // learner has practised. No homework or shared progress data enters this response.
      const recommendations: Record<string, string> = {};
      const tags = new Set(summary.misconceptions.map((m) => m.id));
      if (tags.size) {
        const units = courses.flatMap((course) =>
          course.units
            .filter((u) => u.topics.some((t) => t.attempted))
            .map((unit) => ({ course, unit })),
        );
        const guides = await Promise.all(
          units.map(({ course, unit }) => loadUnitGuide(course.id, unit.unit)),
        );
        guides.forEach((guide, i) => {
          for (const lesson of guide?.guides ?? []) {
            const topic = units[i].unit.topics.find((t) => t.id === lesson.topic);
            if (!topic?.lessonHref) continue;
            for (const { tag } of lesson.misconceptions) {
              if (tag && tags.has(tag) && (!recommendations[tag] || topic.attempted))
                recommendations[tag] = topic.key;
            }
          }
        });
      }
      return NextResponse.json({
        ...summary,
        courses,
        shareToken,
        dueTopics: dueTopics(progress, now),
        recommendations,
      });
    } catch (error) {
      return errorResponse(error, "study/progress", requestId);
    }
  },
  { rateLimit: "study" },
);
