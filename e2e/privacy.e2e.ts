import { readFileSync, readdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const slugs = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);
const PAGES = ["/", ...slugs.map((slug) => `/${slug}`), "/impressum", "/datenschutz"];

try {
  process.loadEnvFile();
} catch {}

// challenges.cloudflare.com stays out on purpose: Turnstile may load only on the first write, never on page load
// (docs/decisions/2026-11-25-turnstile.md).
const ALLOWED_EXTRA_HOSTS = process.env.PUBLIC_SUPABASE_URL
  ? [new URL(process.env.PUBLIC_SUPABASE_URL).host]
  : [];

async function scrollUntilHeightIsStable(page: Page) {
  let previousHeight = -1;
  let stableChecks = 0;

  for (let step = 0; step < 80 && stableChecks < 3; step++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight));
    await page.waitForTimeout(300);
    const { height, atBottom } = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      atBottom: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
    }));
    stableChecks = atBottom && height === previousHeight ? stableChecks + 1 : 0;
    previousHeight = height;
  }

  expect(stableChecks, "Seitenhöhe wurde nach 80 Scroll-Schritten am Seitenende nicht stabil").toBeGreaterThanOrEqual(3);
}

for (const path of PAGES) {
  test(`Kein Login beim Aufruf: ${path}`, async ({ page }) => {
    const authRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/auth/v1")) authRequests.push(request.url());
    });

    await page.goto(path);
    await scrollUntilHeightIsStable(page);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    expect(authRequests, `Auth-Requests beim Aufruf von ${path}`).toEqual([]);

    const storageKeys = await page.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    const authToken = /^sb-.*-auth-token$/;
    expect(storageKeys.local.filter((key) => authToken.test(key)), `Auth-Tokens in localStorage auf ${path}`).toEqual([]);
    expect(storageKeys.session.filter((key) => authToken.test(key)), `Auth-Tokens in sessionStorage auf ${path}`).toEqual([]);

    const cookies = await page.context().cookies();
    expect(cookies.filter((cookie) => cookie.name.startsWith("sb-")), `Supabase-Cookies auf ${path}`).toEqual([]);
  });

  test(`Nur erlaubte Hosts beim Aufruf: ${path}`, async ({ page }) => {
    const requestedUrls: string[] = [];
    page.on("request", (request) => requestedUrls.push(request.url()));

    await page.goto(path);
    await scrollUntilHeightIsStable(page);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    const pageHost = new URL(page.url()).host;
    const allowedHosts = new Set([pageHost, ...ALLOWED_EXTRA_HOSTS]);
    const violations = requestedUrls.flatMap((url) => {
      const parsed = new URL(url);
      if (parsed.protocol === "data:" || parsed.protocol === "blob:" || allowedHosts.has(parsed.host)) return [];
      return [{ host: parsed.host, url }];
    });

    expect(
      violations,
      `Nicht erlaubte Hosts auf ${path}:\n${violations.map(({ host, url }) => `- ${host}: ${url}`).join("\n")}`,
    ).toEqual([]);
  });
}
