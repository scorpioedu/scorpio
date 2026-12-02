"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";

/** Copy text. True only when the browser says it was copied. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * "Copied" state that follows the clipboard: it turns on only after the copy worked, and a failure
 * shows an error toast instead. One hook can serve a list: give each copy its own `id`.
 */
export function useCopy({
  error = "Could not copy. Select the text and copy it instead.",
  resetAfter = 2000,
}: { error?: string; resetAfter?: number } = {}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const markCopied = useCallback(
    (id = "") => {
      setCopiedId(id);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiedId(null), resetAfter);
    },
    [resetAfter],
  );

  const copy = useCallback(
    async (text: string, id = "") => {
      const ok = await copyText(text);
      if (ok) markCopied(id);
      else toast.error(error);
      return ok;
    },
    [error, markCopied],
  );

  return { copiedId, copied: copiedId !== null, copy, markCopied };
}
