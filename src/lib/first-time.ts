import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { celebrateOnce } from "@/lib/confetti";

const count = async (...filters: Parameters<typeof where>[]) =>
  (
    await getCountFromServer(
      query(
        collection(db, filters[0][0] === "teacherId" ? "assignments" : "submissions"),
        ...filters.map((f) => where(...f)),
      ),
    )
  ).data().count;

/**
 * Whether the documents just made are this person's first of their kind. Saved drafts sit in the
 * submissions collection too, so they are left out of a student's count. A failed count says no,
 * so a doubt never celebrates.
 */
export async function isFirst(
  kind: "assignments" | "submissions",
  uid: string,
  justMade = 1,
): Promise<boolean> {
  try {
    if (kind === "assignments") return (await count(["teacherId", "==", uid])) <= justMade;
    // Two equality filters need no composite index.
    const [all, drafts] = await Promise.all([
      count(["studentId", "==", uid]),
      count(["studentId", "==", uid], ["status", "==", "draft"]),
    ]);
    return all - drafts <= justMade;
  } catch {
    return false;
  }
}

/**
 * Confetti for a person's first `kind`, checked against their data once per device: after the
 * first check (first or not) it is never asked again, so later saves cost no extra reads.
 */
export function celebrateFirst(
  kind: "assignments" | "submissions",
  uid: string,
  key: string,
  { justMade = 1, from }: { justMade?: number; from?: Element | null } = {},
) {
  const storageKey = `scorpio-celebrated:${key}`;
  try {
    if (localStorage.getItem(storageKey)) return;
  } catch {
    return;
  }
  void isFirst(kind, uid, justMade).then((first) => {
    if (first) celebrateOnce(key, from);
    else
      try {
        localStorage.setItem(storageKey, "checked");
      } catch {
        // Storage blocked: nothing to remember.
      }
  });
}
