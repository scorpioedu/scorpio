// Shared by the web handlers and grading triggers. The profile and assignment must be
// server reads. Never accept a course, provider or permission supplied by a student.
type Data = Record<string, unknown> | undefined;
type ReadCourse = (id: string) => Promise<Data>;

export async function studentAiCourse(student: Data, readCourse: ReadCourse): Promise<Data> {
  if (student?.role !== "student") return;
  const { courseId, teacherId } = student;
  if (typeof courseId !== "string" || !courseId || courseId.includes("/")) return;
  if (typeof teacherId !== "string" || !teacherId || teacherId.includes("/")) return;
  const course = await readCourse(courseId);
  if (
    course?.teacherId !== teacherId ||
    course.archivedAt != null ||
    course.onPaper === true ||
    course.studentAi !== true
  )
    return;
  return course;
}

export const DRAFTS_OFF =
  "AI grade drafts are off or unavailable for this class. Review the answers manually.";

/**
 * Automatic marking is not permission to send an answer to a model. Raise alone is
 * insufficient too. Bind the separate opt-in to the provider disclosed by the web
 * app so an independently deployed worker cannot silently use a different one.
 */
export async function gradeDraftsAllowed(
  student: Data,
  assignment: Data,
  readCourse: ReadCourse,
): Promise<boolean> {
  if (
    !assignment ||
    !student ||
    assignment.teacherId !== student.teacherId ||
    assignment.courseId !== student.courseId
  )
    return false;
  if (process.env.AI_PROVIDER !== "claude") return false;
  const course = await studentAiCourse(student, readCourse);
  return course?.gradeDraftProvider === "claude";
}
