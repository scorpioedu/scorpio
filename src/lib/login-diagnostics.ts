// Only fixed labels belong here. Never retain the rejection, credentials, URL or an SDK token.
export type LoginStep =
  | "form"
  | "security check"
  | "Firebase Auth"
  | "ID token"
  | "session"
  | "class enrollment"
  | "redirect"
  | "after sign-in failure";

type Warmup = "not started" | "pending" | "ready" | "failed";

let warmup: Warmup = "not started";
let form: { current: LoginStep } | undefined;

// App Check starts once for the document, possibly before the login form mounts.
export function setAppCheckWarmup(state: Warmup) {
  warmup = state;
}

// A late completion from a previous form must not change the new form's diagnostics.
export function observeLoginForm(step: { current: LoginStep }) {
  form = step;
  return () => {
    if (form === step) form = undefined;
  };
}

export function reportLocation(path: string, where: string, reason: unknown): string {
  if (path !== "/login" || where !== "promise") return where;
  const kind = reason === null ? "null" : typeof reason;
  return `promise (${kind}) · ${form?.current ?? "outside form"} · App Check warmup ${warmup}`;
}
