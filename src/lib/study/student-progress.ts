import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { auth } from "@/lib/firebase";
import { fetchCached, invalidateCache, portalKey } from "@/lib/portal-cache";
import { loadProgress } from "./client";

export function studentStudyProgressKey(uid: string) {
  return portalKey("study-progress", uid);
}

export function loadStudentStudyProgress(uid: string) {
  if (auth.currentUser?.uid !== uid) return Promise.reject(new Error("Student session changed."));
  return fetchCached(studentStudyProgressKey(uid), () => loadProgress(authenticatedFetch));
}

export function invalidateStudentStudyProgress(uid: string) {
  invalidateCache(studentStudyProgressKey(uid));
}
