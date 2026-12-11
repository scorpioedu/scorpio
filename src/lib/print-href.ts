/**
 * The printable worksheet for one course set. `classId` is the class the teacher was looking at, so
 * the page that opens (in a new tab) asks about that class and not whichever was chosen last.
 */
export function printHref(curriculumId: string, setKey: string, classId?: string | null) {
  const base = `/teacher/print?course=${encodeURIComponent(curriculumId)}&set=${encodeURIComponent(setKey)}`;
  return classId ? `${base}&class=${encodeURIComponent(classId)}` : base;
}
