/** A submission awaiting review may still have an earlier grade attached. */
export function gradeReleased(row?: { graded?: boolean; status?: string } | null) {
  return row?.graded === true && row.status !== "draft" && row.status !== "pending_review";
}

/** Use the point scale saved with the response, even if the assignment was edited later. */
export function questionGrade(
  response: { score?: number; maxPoints?: number } | undefined,
  currentPoints?: number,
) {
  const points = response?.maxPoints ?? currentPoints;
  const earned = response?.score;
  const knownPoints = typeof points === "number" && Number.isFinite(points) && points > 0;
  const knownScore = typeof earned === "number" && Number.isFinite(earned);
  const result =
    !knownPoints || !knownScore
      ? null
      : earned >= points
        ? "right"
        : earned > 0
          ? "partial"
          : "wrong";
  return {
    points: knownPoints ? points : null,
    earned: knownScore ? earned : null,
    result,
  } as const;
}
