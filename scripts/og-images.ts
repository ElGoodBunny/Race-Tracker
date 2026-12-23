// Link preview images (og:image), one per race: node scripts/og-images.ts [slug]
// Builds the site, serves it with astro preview and screenshots /dev/og/<slug> (src/pages/dev/og/[race].astro)
// with the installed Chrome into public/og/<slug>.png. Run again whenever runner, title, date, distance, result
// or course of a race change, then build again so dist/ has the new image (docs/tasks/055-claude-og-bild.md).
import { spawn, execSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const PORT = 4339;
const BASE = `http://127.0.0.1:${PORT}`;

const only = process.argv[2];
const all = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);
if (only !== undefined && !all.includes(only)) {
  console.error(`Kein Rennen "${only}" in src/content/races. Vorhanden: ${all.join(", ")}`);
  process.exit(1);
}
const slugs = only === undefined ? all : [only];

execSync("npx astro build", { stdio: "inherit" });
const server = spawn("npx", ["astro", "preview", "--ignore-lock", "--host", "127.0.0.1", "--port", String(PORT)], { stdio: "ignore", detached: true });

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/dev/og/${slugs[0]}`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`astro preview antwortet nicht auf ${BASE}`);
}

let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  browser = await chromium.launch({ channel: "chrome" });
  await waitForServer();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: "light" });
  mkdirSync("public/og", { recursive: true });
  for (const slug of slugs) {
    await page.goto(`${BASE}/dev/og/${slug}`);
    await page.evaluate(() => document.fonts.ready);
    const file = `public/og/${slug}.png`;
    await page.locator("#og").screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser?.close();
  // detached: kill the whole group, npx starts astro as a child.
  process.kill(-server.pid!);
}
