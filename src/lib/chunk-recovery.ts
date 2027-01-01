// Next's webpack client loads App Router modules during hydration, before an error boundary
// can render. Keep webpack in charge of script creation, CSP, cleanup and promise settlement.
type LoadResult = { type: string; target: EventTarget | null };
type LoadScript = (
  url: string,
  done: (result: LoadResult) => void,
  key: string,
  chunkId: number | string,
) => void;

declare const __webpack_require__: { l?: LoadScript };

declare global {
  interface Window {
    __scorpioFailedChunks?: Map<string, Event>;
  }
}

export function installChunkRecovery() {
  if (typeof __webpack_require__ === "undefined") return;
  const load = __webpack_require__.l;
  if (typeof load !== "function") return;

  const retried = new Set<string>();
  __webpack_require__.l = (url, done, key, id) => {
    if (!/^\/_next\/static\/chunks\/app\/[^?#]+-[a-f0-9]+\.js(?:\?|$)/.test(url)) {
      return load(url, done, key, id);
    }

    const complete = (event: LoadResult) => {
      if (event.type !== "error" && event.type !== "timeout") return done(event);
      if (navigator.onLine === false || retried.has(url)) {
        return done(event);
      }

      // WebKit can reuse the failed response. Keep the content hash and deployment token.
      retried.add(url);
      load(url + (url.includes("?") ? "&" : "?") + "retry=1", complete, key, id);
    };

    const failed = window.__scorpioFailedChunks?.get(url);
    if (failed) {
      window.__scorpioFailedChunks?.delete(url);
      return complete(failed);
    }
    load(url, complete, key, id);
  };
}

// The root layout itself may have failed to hydrate. Never discard an in-progress form or
// reload in a loop, even when the server no longer has the original asset.
export function showReloadNotice() {
  if (!document.body || document.getElementById("chunk-recovery")) return;
  const notice = document.createElement("div");
  notice.id = "chunk-recovery";
  notice.setAttribute("role", "alert");
  notice.style.cssText =
    "position:fixed;inset:auto 1rem 1rem;z-index:2147483647;margin:auto;max-width:32rem;" +
    "padding:1rem;background:#18181b;color:white;border:1px solid #71717a;border-radius:12px;font:16px/1.5 system-ui";
  const message = document.createElement("p");
  const reload = document.createElement("button");
  const dismiss = document.createElement("button");
  function update() {
    reload.disabled = navigator.onLine === false;
    reload.style.opacity = reload.disabled ? "0.55" : "1";
    message.textContent = reload.disabled
      ? "You’re offline. Reconnect to reload this page. Copy any unsaved work first."
      : "Part of this page couldn’t load. Copy any unsaved work before reloading.";
  }
  reload.textContent = "Reload page";
  reload.onclick = () => window.location.reload();
  dismiss.textContent = "Dismiss";
  dismiss.onclick = () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
    notice.remove();
  };
  for (const button of [reload, dismiss]) {
    button.style.cssText =
      "padding:0.5rem 1rem 0.25rem 0;text-decoration:underline;cursor:pointer;color:inherit";
  }
  update();
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  notice.append(message, reload, dismiss);
  document.body.append(notice);
}
