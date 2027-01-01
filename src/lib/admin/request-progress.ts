import { adminDb } from "@/lib/firebase-admin";

type Data = FirebaseFirestore.DocumentData;
const isoDate = (time: FirebaseFirestore.Timestamp | Date | undefined) =>
  (time instanceof Date ? time : time?.toDate?.())?.toISOString() ?? null;

export function linkedUnused(invite: Data | undefined, id: string) {
  return (
    invite &&
    invite.requestId === id &&
    !invite.organizationId &&
    !invite.isUsed &&
    !invite.usedBy &&
    !invite.usedAt &&
    !invite.revokedAt
  );
}

// Read only invite metadata and class-assignment timestamps. No student records or question text.
// Match the existing teacher funnel's definition of an assignment given to a class.
export async function requestProgress(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
  includeAssignments: boolean,
) {
  const invites = new Map<string, Data>();
  const first = new Map<string, string>();
  const codes = new Set<string>();
  for (const doc of docs) {
    const { generatedCode, status } = doc.data();
    if (
      status === "approved" &&
      typeof generatedCode === "string" &&
      generatedCode &&
      !generatedCode.includes("/")
    )
      codes.add(generatedCode);
  }
  let available = includeAssignments;
  try {
    if (codes.size) {
      const refs = [...codes].map((code) => adminDb.collection("teacherInviteCodes").doc(code));
      const snapshots = await adminDb.getAll(...refs, {
        fieldMask: [
          "requestId",
          "organizationId",
          "usedBy",
          "usedAt",
          "isUsed",
          "revokedAt",
          "expiresAt",
        ],
      });
      for (const snapshot of snapshots) {
        const invite = snapshot.data();
        if (invite) invites.set(snapshot.id, invite);
      }
    }
  } catch {
    available = false;
    console.warn("[request-access] Invite status unavailable");
  }
  const teachers = [
    ...new Set(
      docs.flatMap((doc) => {
        const invite = invites.get(doc.data().generatedCode);
        return invite?.requestId === doc.id && typeof invite.usedBy === "string" && invite.usedBy
          ? [invite.usedBy]
          : [];
      }),
    ),
  ];
  // A failed metrics lookup must never block the admin's review queue.
  try {
    for (let i = 0; available && i < teachers.length; i += 30) {
      const assignments = await adminDb
        .collection("assignments")
        .where("teacherId", "in", teachers.slice(i, i + 30))
        .select("teacherId", "courseId", "visibility", "createdAt")
        .get();
      for (const snapshot of assignments.docs) {
        const a = snapshot.data();
        const time = isoDate(a.createdAt);
        if (
          a.courseId &&
          a.visibility !== "global" &&
          time &&
          time < (first.get(a.teacherId) ?? "~")
        )
          first.set(a.teacherId, time);
      }
    }
  } catch {
    available = false;
    console.warn("[request-access] Assignment metrics unavailable");
  }
  return (id: string, data: Data) => {
    const current = invites.get(data.generatedCode);
    const invite = current?.requestId === id ? current : undefined;
    const canReissue = Boolean(
      data.status === "approved" && !data.redeemedAt && linkedUnused(invite, id),
    );
    const expiration = isoDate(invite?.expiresAt);
    return {
      canReissue,
      canShare: canReissue && !!expiration && Date.parse(expiration) > Date.now(),
      reviewedBy: data.reviewedBy ?? null,
      reviewReason: data.reviewReason ?? null,
      reviewOutcome: data.reviewOutcome ?? null,
      reviewSeconds: data.reviewSeconds ?? null,
      evidenceCheckedAt: data.evidenceCheckedAt ?? null,
      reissuedAt: isoDate(data.reissuedAt),
      reissuedBy: data.reissuedBy ?? null,
      reissueReason: data.reissueReason ?? null,
      redeemedAt: isoDate(data.redeemedAt ?? invite?.usedAt),
      firstAssignmentAt: available ? (first.get(invite?.usedBy) ?? null) : null,
      assignmentMetricsAvailable: available,
    };
  };
}
