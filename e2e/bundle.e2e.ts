import { gzipSync } from "node:zlib";
import { expect, test, type Response } from "@playwright/test";

// Roadmap Phase 2 step 15; package 017 measured about 19 kB on 02.12. The 30 kB cap leaves headroom.
const INITIAL_BUDGET_KB = 30;
const TOTAL_BUDGET_KB = 250;
const BYTES_PER_KB = 1024; // Same unit as docs/tasks/045-codex-szenen-budget.md.

async function measureScripts(responses: Response[]) {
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

for (const slug of ["barcelona-2027", "hamburg-2026"]) {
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

    const initialScripts = await measureScripts([...scriptResponses]);
    const eagerThree = initialScripts.filter((script) => script.source.includes("WebGLRenderer"));
    expect(
      eagerThree.map((script) => script.url),
      `${slug}: WebGLRenderer wurde vor dem Sichtbarwerden geladen`,
    ).toEqual([]);

    const initialBytes = initialScripts.reduce((sum, script) => sum + script.gzipBytes, 0);
    const initialKb = initialBytes / BYTES_PER_KB;
    expect(initialKb, `${slug}: gzip beim ersten Laden`).toBeLessThanOrEqual(INITIAL_BUDGET_KB);

    await page.locator("#stage").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
    await page.waitForTimeout(1500);

    const allScripts = await measureScripts([...scriptResponses]);
    const totalBytes = allScripts.reduce((sum, script) => sum + script.gzipBytes, 0);
    const totalKb = totalBytes / BYTES_PER_KB;
    expect(totalKb, `${slug}: gzip nach dem Laden der 3D-Ansicht`).toBeLessThanOrEqual(TOTAL_BUDGET_KB);

    console.log(`${slug}: Laden ${initialKb.toFixed(1)} kB gzip; nach 3D ${totalKb.toFixed(1)} kB gzip`);
  });
}
