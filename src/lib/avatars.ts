/**
 * Profile pictures: a user picks one of the built-in avatars (src/components/avatar-art.tsx) and
 * its id is stored as `users/{uid}.avatar`. With no choice the app shows their initials.
 */

/** Up to two initials from a name, falling back to the email and then to `fallback`. */
export function initialsOf(name?: string | null, email?: string | null, fallback = "U"): string {
  const words = typeof name === "string" ? name.trim().split(/\s+/).filter(Boolean) : [];
  if (words.length > 1) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  if (typeof email === "string" && email.trim()) return email.trim().slice(0, 2).toUpperCase();
  return fallback.slice(0, 2).toUpperCase();
}
