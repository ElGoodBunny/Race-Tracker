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
  // 13.86 and 14.08 are the fullest spots around the Sagrada Família with its detailed model (package 082).
  // 25.29 all the way out has the Arc de Triomf in view (package 083), the far trees make room for it.
  // The last six are zoomed out (1.6 is one tap on the button, further taps end at 400 m): the most city in view.
  // With details.json also the narrow old town (24.3) and the open sea (27.6), where the camera is flat and sees far.
  for (const [km, zoom] of [[21.0, 1], [40.5, 1], [41.4, 1], [13.83, 1], [13.86, 1], [24.3, 1], [27.6, 1], [21.0, 1.6], [23.7, 1.6], [33.0, 1.6], [13.83, 1.6], [14.08, 1.6], [25.29, 4]]) {
    await seekKm(page, km);
    await page.evaluate((z) => (window as any).__live.view.zoom(z), zoom);
    // The camera glides after the jump, in the landmark moment out to about 380 m.
    await page.waitForTimeout(5000);
    const s = await page.evaluate(() => {
      const v = (window as any).__live.view;
      v.render();
      return v.stats();
    });
    console.log(`km ${km}, Abstand mal ${zoom}: ${s.triangles} Dreiecke, ${s.calls} Aufrufe`);
    // Close to the Sagrada Família its detailed model stands (package 082), in the overview below the plain one.
    if (km === 13.86) expect.soft(s.closeUp, "Detailmodell im Folgemodus").toBe(true);
    expect.soft(s.triangles, `km ${km}: ${s.triangles} Dreiecke, Grenze ${MAX_TRIANGLES}`).toBeLessThanOrEqual(MAX_TRIANGLES);
  }
  // The overview draws the houses without their parts and without streets: at most 400,000 triangles and 200 calls.
  const o = await page.evaluate(async () => {
    const v = (window as any).__live.view;
    v.setMode("overview");
    await new Promise((r) => setTimeout(r, 3000));
    v.render();
    return v.stats();
  });
  console.log(`Übersicht: ${o.triangles} Dreiecke, ${o.calls} Aufrufe`);
  expect(o.triangles).toBeLessThanOrEqual(400_000);
  expect(o.calls).toBeLessThanOrEqual(200);
  expect(o.closeUp, "einfaches Modell in der Übersicht").toBe(false);
});
