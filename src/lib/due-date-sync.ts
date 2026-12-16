import { adminDb } from "@/lib/firebase-admin";
import { isSubmissionLate, parseDueDate, type DueDateLike } from "@/lib/due-date";

/**
 * Recomputes `isLate` on all submitted (non-draft) submissions for an assignment after its
 * `dueDate` changes. Only touches documents whose `isLate` value actually flips, and leaves
 * grading/status fields untouched so no grading or email triggers fire.
 */
export async function syncSubmissionLateness(
  assignmentId: string,
  nextDue: DueDateLike | null,
): Promise<number> {
  const snap = await adminDb
    .collection("submissions")
    .where("assignmentId", "==", assignmentId)
    .get();
  const writes: [FirebaseFirestore.DocumentReference, { isLate: boolean }][] = [];
  for (const doc of snap.docs) {
    const s = doc.data();
    if (s.status === "draft") continue;
    const submittedAt = parseDueDate(s.submittedAt);
    if (!submittedAt) continue;
    const nextLate = isSubmissionLate(nextDue, submittedAt);
    if (Boolean(s.isLate) !== nextLate) {
      writes.push([doc.ref, { isLate: nextLate }]);
    }
  }
  for (let i = 0; i < writes.length; i += 400) {
    const batch = adminDb.batch();
    writes.slice(i, i + 400).forEach(([ref, data]) => batch.update(ref, data));
    await batch.commit();
  }
  return writes.length;
}
