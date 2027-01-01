import { test, type Page, type Request, type Response } from "@playwright/test";

type Status = number | "pending" | "failed";
type Observation = { status: Status; elapsedMs: number; interrupted?: boolean };
type Attempt = { password: Observation; session?: Observation };

// Install before opening /login. Keep only timings and outcomes, never URLs,
// headers, request bodies, credentials or tokens. Empty lists mean unobserved
// (for example, App Check is disabled on the Firebase emulators).
export function observeLogin(page: Page, role: "student" | "teacher") {
  const started = Date.now();
  const recaptcha: Observation[] = [];
  const exchange: Observation[] = [];
  const attempts: Attempt[] = [];
  const tracked = new WeakMap<Request, Observation>();
  let origin: string | undefined;

  function request(req: Request) {
    const login = new URL(page.url());
    if (login.pathname !== "/login") return; // Ignore portal session refreshes.
    const url = new URL(req.url());
    const result: Observation = { status: "pending", elapsedMs: Date.now() - started };
    if (
      req.resourceType() === "script" &&
      url.origin === "https://www.google.com" &&
      /^\/recaptcha\/(enterprise|api)\.js$/.test(url.pathname)
    ) {
      recaptcha.push(result);
    } else if (req.method() !== "POST") {
      return;
    } else if (
      /^https:\/\/(content-)?firebaseappcheck\.googleapis\.com$/.test(url.origin) &&
      /:exchangeRecaptcha(Enterprise|V3)Token$/.test(url.pathname)
    ) {
      exchange.push(result);
    } else if (
      (url.origin === "https://identitytoolkit.googleapis.com" &&
        url.pathname === "/v1/accounts:signInWithPassword") ||
      (["localhost", "127.0.0.1"].includes(url.hostname) &&
        url.pathname === "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword")
    ) {
      origin = login.origin;
      attempts.push({ password: result });
    } else if (
      url.origin === login.origin &&
      url.pathname === "/api/auth/session" &&
      attempts.length
    ) {
      attempts[attempts.length - 1].session = result;
    } else {
      return;
    }
    tracked.set(req, result);
  }

  function record(req: Request, status: Status) {
    const observation = tracked.get(req);
    if (!observation) return;
    // Chromium can cancel an unread response body on navigation. Keep the
    // HTTP verdict (especially a 403) even if requestfailed follows response.
    if (status === "failed" && typeof observation.status === "number") {
      observation.interrupted = true;
      return;
    }
    observation.status = status;
    observation.elapsedMs = Date.now() - started;
  }

  const response = (res: Response) => record(res.request(), res.status());
  const failed = (req: Request) => record(req, "failed");
  page.on("request", request);
  page.on("response", response);
  page.on("requestfailed", failed);

  return {
    snapshot() {
      const current = new URL(page.url());
      const portal = current.origin === origin && current.pathname === "/" + role;
      const last = attempts.at(-1);
      // App Check can reject an exchange even when the user signs in successfully.
      const success = portal && last?.password.status === 200 && last.session?.status === 200;
      return structuredClone({ role, recaptcha, exchange, signIn: { attempts, portal, success } });
    },
    stop() {
      page.off("request", request);
      page.off("response", response);
      page.off("requestfailed", failed);
    },
  };
}

export async function withLoginReport(
  page: Page,
  role: "teacher" | "student",
  run: (login: ReturnType<typeof observeLogin>) => Promise<void>,
) {
  const login = observeLogin(page, role);
  try {
    await run(login);
    return login.snapshot();
  } finally {
    login.stop();
    await test.info().attach(`login-${role}.json`, {
      contentType: "application/json",
      body: JSON.stringify(login.snapshot(), null, 2),
    });
  }
}
