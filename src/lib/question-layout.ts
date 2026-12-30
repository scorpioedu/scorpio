/** Question indices, never answer keys. Keep linked runs contiguous and in author order. */
type Prompt = { id: string; text: string; groupId?: string };

export function questionRuns(questions: Prompt[], description = "") {
  const joins = new Set<number>();
  const groups = new Map<string, number>();
  const connect = (a: number, b: number) => {
    if (a < 0 || b < 0 || a >= questions.length || b >= questions.length) return;
    for (let i = Math.min(a, b) + 1; i <= Math.max(a, b); i++) joins.add(i);
  };
  const ranges = (text: string) => {
    for (const match of text.matchAll(
      /\b(?:questions?|problems?|items?)\s*#?(\d+)\s*(?:[-–—]|to|through|and)\s*#?(\d+)\b/gi,
    ))
      connect(Number(match[1]) - 1, Number(match[2]) - 1);
  };
  ranges(description);
  questions.forEach(({ groupId, text }, i) => {
    const key = typeof groupId === "string" ? groupId.trim() : "";
    if (key) {
      connect(groups.get(key) ?? i, i);
      groups.set(key, i);
    }
    ranges(text);
    if (
      /^\s*(?:\*{0,2}part\s+\(?[b-z2-9]\)?\b|\([b-z]\)|[b-z]\))|\b(?:previous|preceding|last)\s+(?:question|problem|part|answer|result)|\b(?:your|the)\s+(?:result|answer|value|calculation)\s+(?:from\s+)?(?:above|in part|from part)|\b(?:from|in|using|to)\s+part\s+\(?[a-z]\)?\b/i.test(
        text,
      )
    )
      connect(i - 1, i);
    for (const match of text.matchAll(/\b(?:question|problem|item)\s*#?(\d+)\b/gi))
      connect(i, Number(match[1]) - 1);
  });
  const runs: number[][] = [];
  questions.forEach((_, i) => {
    if (!joins.has(i)) runs.push([]);
    runs[runs.length - 1].push(i);
  });
  return runs;
}

export function startQuestion(
  questions: { id: string }[],
  answers: Record<string, string>,
  requested?: string | null,
) {
  const target = questions.findIndex((q) => q.id === requested);
  if (target >= 0) return target;
  return Math.max(
    0,
    questions.findIndex((q) => !answers[q.id]?.trim()),
  );
}

/** Separate one trailing course diagram for a two-column layout. Keep multiple
 * figures or interleaved explanations together with their Markdown. */
export function splitProblemFigure(text: string) {
  const match = /\r?\n```dg[ \t]*\r?\n([^`]+?)\r?\n```\s*$/.exec(text);
  if (!match || text.indexOf("```") !== match.index + match[0].indexOf("```"))
    return { stem: text, diagram: null };
  return { stem: text.slice(0, match.index).trimEnd(), diagram: match[1] };
}
