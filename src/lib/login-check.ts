// App Check's reCAPTCHA loader can stay pending when its script fails to load.
// Stop waiting BEFORE calling signInWithEmailAndPassword. Racing sign-in itself
// against a timeout could sign someone in after they have already given up.
const WAIT_MS = 8_000;
type Result = "continue" | "script failed" | "slow";

export function watchLoginCheck(warmup: Promise<void>, script: EventTarget | null) {
  let state: Result | "pending" = "pending";
  const waiting = new Set<(result: Result) => void>();

  function finish(result: Result) {
    script?.removeEventListener("error", failed);
    state = result;
    for (const resolve of waiting) resolve(result);
  }
  function failed() {
    finish("script failed");
  }
  script?.addEventListener("error", failed);

  // A settled warmup (including a cached token or an exchange error) leaves
  // Auth free to apply its own App Check policy. Never interpret a 403 as a
  // missing script, change the provider, or supply a token here.
  const settled = () => finish("continue");
  void warmup.then(settled, settled);

  return function waitForLoginCheck(): Promise<Result> {
    if (state !== "pending") return Promise.resolve(state);
    return new Promise((resolve) => {
      const done = (result: Result) => {
        clearTimeout(timer);
        waiting.delete(done);
        resolve(result);
      };
      const timer = setTimeout(() => done("slow"), WAIT_MS);
      waiting.add(done);
    });
  };
}
