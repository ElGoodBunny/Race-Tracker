// Follow mode stays in the triangle budget of the roadmap (docs/tasks/066-claude-folgemodus-budget.md).
// The km are the spots that were over 120,000 on 25.11. (package 035) and the landmark moment before the Sagrada Família
// (package 047), where the camera pulls back to about 380 m.
import { expect, test, type Page } from "@playwright/test";

const MAX_TRIANGLES = 120_000;

async function seekKm(page: Page, km: number) {
  await page.evaluate((km) => {
    const L = (window as any).__live;
    let lo = 0;
    let hi = L.source.duration;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (L.source.sampleAt(mid).km < km) lo = mid;
      else hi = mid;
    }
    L.seek(hi);
  }, km);
}

test("Folgemodus Barcelona bleibt unter 120.000 Dreiecken", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);
  await page.evaluate(() => {
    const L = (window as any).__live;
    L.pause();
    L.view.setMode("follow");
  });
  for (const km of [21.0, 40.5, 41.4, 13.83]) {
    await seekKm(page, km);
    // The camera glides after the jump, in the landmark moment out to about 380 m.
    await page.waitForTimeout(5000);
    const s = await page.evaluate(() => {
      const v = (window as any).__live.view;
      v.render();
      return v.stats();
    });
    console.log(`km ${km}: ${s.triangles} Dreiecke, ${s.calls} Aufrufe`);
    expect(s.triangles, `km ${km}: ${s.triangles} Dreiecke, Grenze ${MAX_TRIANGLES}`).toBeLessThanOrEqual(MAX_TRIANGLES);
  }
});
