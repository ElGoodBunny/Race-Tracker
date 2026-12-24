import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test, type Response } from "@playwright/test";

// Roadmap Phase 2 step 15. Three items, reasons in docs/decisions/2026-12-02-bundle-supabase.md:
// - first load: every script fetched before the load event. Supabase must not be part of it
// - Supabase: supabase-js, loaded after the load event (src/lib/supabase.ts), about 55 kB gzip
// - 3D: everything after the stage is ready, without the Supabase item
const INITIAL_BUDGET_KB = 30;
const SUPABASE_BUDGET_KB = 60;
const TOTAL_BUDGET_KB = 250;
const BYTES_PER_KB = 1024; // Same unit as docs/tasks/045-codex-szenen-budget.md.
// A string only supabase-js has: the path of its REST API. Survives minifying, unlike class names.
const SUPABASE_MARKER = "rest/v1";

interface Script {
  url: string;
  gzipBytes: number;
  source: string;
}

async function measureScripts(responses: Response[]): Promise<Script[]> {
  return Promise.all(
    responses.map(async (response) => {
      const body = await response.body();
      return {
        url: response.url(),
        gzipBytes: gzipSync(body).byteLength,
        source: body.toString("utf8"),
      };
    }),
  );
}

const kb = (scripts: Script[]) => scripts.reduce((sum, script) => sum + script.gzipBytes, 0) / BYTES_PER_KB;
const isSupabase = (script: Script) => script.source.includes(SUPABASE_MARKER);

const slugs = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);

for (const slug of slugs) {
  test(`${slug}: JavaScript-Bundles bleiben im Budget`, async ({ page }) => {
    const scriptResponses: Response[] = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "script" || /\.js(?:[?#]|$)/i.test(response.url())) {
        scriptResponses.push(response);
      }
    });

    // Keep the stage below the fold, as in e2e/race-page.e2e.ts, so initial load stays lazy.
    await page.setViewportSize({ width: 1280, height: 240 });
    await page.goto(`/${slug}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    // Split by the load event, not by the clock: a static import is fetched before its module runs, so before the
    // load event, however fast the late chunk comes. Resource Timing gives the start of every fetch.
    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      return {
        loadEventStart: nav.loadEventStart,
        starts: performance.getEntriesByType("resource").map((e) => [e.name, e.startTime] as const),
      };
    });
    expect(timing.loadEventStart, `${slug}: load-Event`).toBeGreaterThan(0);
    const startOf = new Map(timing.starts);
    // A script without an entry counts as early, so a gap in the timing cannot hide a static import.
    const loadedScripts = await measureScripts([...scriptResponses]);
    const beforeLoad = loadedScripts.filter((script) => (startOf.get(script.url) ?? 0) < timing.loadEventStart);

    const eagerThree = loadedScripts.filter((script) => script.source.includes("WebGLRenderer"));
    expect(
      eagerThree.map((script) => script.url),
      `${slug}: WebGLRenderer wurde vor dem Sichtbarwerden geladen`,
    ).toEqual([]);

    expect(
      beforeLoad.filter(isSupabase).map((script) => script.url),
      `${slug}: Supabase wurde vor dem load-Event geladen, also statisch importiert`,
    ).toEqual([]);
    const initialKb = kb(beforeLoad);
    expect(initialKb, `${slug}: gzip beim ersten Laden (bis zum load-Event)`).toBeLessThanOrEqual(INITIAL_BUDGET_KB);

    // Without PUBLIC_SUPABASE_URL at build time supabase-js is dropped entirely and the page would look 55 kB lighter
    // than it is. Fail instead of measuring that page (package 044 measured 19 kB that way).
    const supabaseKb = kb(loadedScripts.filter(isSupabase));
    expect(supabaseKb, `${slug}: kein Supabase-Chunk geladen. Build ohne PUBLIC_SUPABASE_URL (.env fehlt)?`).toBeGreaterThan(0);
    expect(supabaseKb, `${slug}: gzip Supabase`).toBeLessThanOrEqual(SUPABASE_BUDGET_KB);

    await page.locator("#stage").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
    await page.waitForTimeout(1500);

    const allScripts = await measureScripts([...scriptResponses]);
    const totalKb = kb(allScripts.filter((script) => !isSupabase(script)));
    expect(totalKb, `${slug}: gzip nach dem Laden der 3D-Ansicht, ohne Supabase`).toBeLessThanOrEqual(TOTAL_BUDGET_KB);

    console.log(`${slug}: Laden ${initialKb.toFixed(1)} kB gzip; Supabase ${supabaseKb.toFixed(1)} kB gzip; nach 3D ohne Supabase ${totalKb.toFixed(1)} kB gzip`);
  });
}
