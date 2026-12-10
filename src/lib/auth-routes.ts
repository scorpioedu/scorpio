/**
 * Route prefixes whose pages read the Firebase auth session (via `useAuth`) or sign users in.
 * Every other page (landing, pricing, docs, demos, ...) renders without starting the auth
 * listener, so it does not download Firestore or initialise App Check/reCAPTCHA. (I-019)
 */
export const AUTH_ROUTE_PREFIXES = ["/student", "/teacher", "/admin", "/login", "/signup", "/join"] as const;

/** An unknown pathname (null) keeps the previous behaviour of starting auth. */
export function pathNeedsAuth(pathname: string | null): boolean {
  if (pathname === null) return true;
  return AUTH_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Where the home page sends a signed-in visitor, from cookie hints only; null keeps them on it. */
export function portalFor(request: { cookies: { has(name: string): boolean; get(name: string): { value: string } | undefined } }): string | null {
  if (!request.cookies.has("__session")) return null;
  const role = request.cookies.get("scorpio_role")?.value;
  if (role === "student") return "/student";
  if (role === "teacher" && request.cookies.get("scorpio_portal")?.value !== "off") return "/teacher";
  return null;
}
