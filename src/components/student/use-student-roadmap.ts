"use client";
import { gradeReleased } from "@/components/student/grade-state";

import { useMemo } from "react";
import { useRefreshStudentPortalOnOpen, useStudentPortal } from "@/contexts/student-portal-context";
import { parseDueDate, type DueDateLike } from "@/lib/due-date";
import { buildStudentRoadmap, type StudentRoadmap } from "@/lib/student-roadmap";

export type StudentRoadmapState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "none" }
  | { status: "ready"; roadmap: StudentRoadmap };

export function useStudentRoadmap(): StudentRoadmapState {
  useRefreshStudentPortalOnOpen();
  const {
    courseData,
    courseReady,
    dataReady,
    enrollmentError,
    dataError,
    assignments,
    submissions,
  } = useStudentPortal();
  return useMemo(() => {
    if (enrollmentError) return { status: "error" };
    if (!courseReady) return { status: "loading" };
    if (!courseData?.curriculumId) return { status: "none" };
    if (!dataReady) return { status: "loading" };
    if (dataError) return { status: "error" };
    const roadmap = buildStudentRoadmap(
      courseData.curriculumId,
      courseData.curriculumPlan,
      assignments.map((assignment) => ({
        ...assignment,
        dueDate: parseDueDate(assignment.dueDate as DueDateLike | undefined),
      })),
      submissions.flatMap((submission) =>
        submission.assignmentId
          ? [
              {
                ...submission,
                graded: gradeReleased(submission),
                assignmentId: submission.assignmentId,
              },
            ]
          : [],
      ),
    );
    return roadmap ? { status: "ready", roadmap } : { status: "none" };
  }, [courseData, courseReady, dataReady, enrollmentError, dataError, assignments, submissions]);
}
