// With the local app running, use node tools/warm-ups.mjs [local origin].
// Chromium renders the same worksheet, diagrams and guide as the public pages.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3000");
if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw Error("Use a local server");
const path = "public/warm-ups";
await mkdir(path, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    baseURL: base.href,
    javaScriptEnabled: false,
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  await page.route("**/*", (route) => {
    const req = route.request();
    return new URL(req.url()).origin === base.origin && req.method() === "GET"
      ? route.continue()
      : route.abort();
  });
  const hub = "/teachers/resources";
  await page.goto(hub);
  const paths = await page
    .locator("main h2 a")
    .evaluateAll((links) => links.map((a) => a.pathname));
  if (!paths.length) throw Error("Missing activity links");
  for (const url of [hub, ...paths]) {
    if (url !== hub) await page.goto(url);
    const name = url === hub ? "library" : url.split("/").pop();
    await page.evaluate(() => document.fonts.ready);
    if (url !== hub) {
      const options = {
        format: "Letter",
        margin: { top: "0.5in", bottom: "0.5in", left: "0.55in", right: "0.55in" },
      };
      await page.pdf({ ...options, path: `${path}/${name}-student.pdf` });
      // Only the isolated export browser swaps the sheet for the answer key.
      await page.evaluate(() => {
        const guide = document.querySelector("[data-teacher-guide]");
        const sheet = document.querySelector("[data-student-sheet]");
        const simulation = guide.querySelector("a[target]");
        simulation.href = new URL(
          simulation.pathname + simulation.hash,
          "https://scorpioedu.org",
        ).href;
        sheet.replaceChildren(guide);
      });
      await page.pdf({ ...options, path: `${path}/${name}-teacher.pdf` });
    }
    await page.evaluate(() => {
      const main = document.querySelector("main");
      const heading = main.querySelector("h1").cloneNode(true);
      const diagrams = [...main.querySelectorAll("[data-preview] svg[role=img]:not(dialog *)")];
      if (!diagrams.length) throw Error("Missing diagram");
      const tile = document.createElement("div");
      tile.id = "preview";
      tile.style.cssText =
        "background:var(--background);width:1200px;height:630px;padding:60px 72px;display:flex;flex-direction:column;justify-content:space-between";
      const tag = document.createElement("div");
      tag.textContent = "Scorpio Warm-Ups   /   AP Physics 1   /   5 min";
      tag.style.cssText = "font-size:29px;color:var(--primary);font-weight:600";
      heading.style.cssText = "font-size:64px;margin:0;line-height:1.04;letter-spacing:-.04em";
      const row = document.createElement("div");
      row.style.cssText =
        "display:flex;justify-content:center;height:250px;background:var(--muted);border-radius:28px";
      for (const svg of diagrams) {
        svg.style.cssText = "height:250px;min-width:0";
        row.append(svg);
      }
      tile.append(tag, heading, row);
      document.body.replaceChildren(tile);
    });
    await page.locator("#preview").screenshot({ path: `${path}/${name}.png` });
    console.log(name);
  }
} finally {
  await browser.close();
}
