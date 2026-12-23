// Follow mode stays in the triangle budget of the roadmap (docs/tasks/066-claude-folgemodus-budget.md).
// The km are the spots that were over 120,000 on 25.11. (package 035) and the landmark moment before the Sagrada Família
// (package 047), where the camera pulls back to about 450 m.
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

async function openFollow(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/barcelona-2027");
  // On the phone the map starts below the first screen and is only built when it comes near.
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => (window as any).__live?.view);
  await page.evaluate(() => {
    const L = (window as any).__live;
    L.pause();
    L.view.setMode("follow");
  });
}

test("Folgemodus Barcelona bleibt unter 120.000 Dreiecken", async ({ page }) => {
  await openFollow(page, 1280, 800);
  // 13.86 and 14.08 are the fullest spots around the Sagrada Família with its detailed model (package 082).
  // 25.29 all the way out has the Arc de Triomf in view (package 083), the far trees make room for it.
  // The last six are zoomed out (1.6 is one tap on the button, further taps end at 400 m): the most city in view.
  // With details.json also the narrow old town (24.3) and the open sea (27.6), where the camera is flat and sees far.
  for (const [km, zoom] of [[21.0, 1], [40.5, 1], [41.4, 1], [13.83, 1], [13.86, 1], [24.3, 1], [27.6, 1], [21.0, 1.6], [23.7, 1.6], [33.0, 1.6], [13.83, 1.6], [14.08, 1.6], [25.29, 4]]) {
    await seekKm(page, km);
    await page.evaluate((z) => (window as any).__live.view.zoom(z), zoom);
    // The camera glides after the jump, in the landmark moment out to about 450 m.
    await page.waitForTimeout(5000);
    const s = await page.evaluate(() => {
      const v = (window as any).__live.view;
      v.render();
      return v.stats();
    });
    console.log(`km ${km}, Abstand mal ${zoom}: ${s.triangles} Dreiecke, ${s.calls} Aufrufe`);
    // Close to the Sagrada Família its detailed model is drawn (package 082), in the overview below the plain one.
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

test("Moment und Schwenk am Handy bleiben unter 120.000 Dreiecken und zeigen das Detailmodell", async ({ page }) => {
  // three.js only logs a shader that does not compile, on the map the building is then simply missing.
  const broken: string[] = [];
  page.on("console", (m) => m.text().includes("Shader Error") && broken.push(m.text().slice(0, 500)));
  await openFollow(page, 390, 844);
  // The camera stands about 680 m back in the moment and 650 m at the towers, beyond the 400 m of the zoom (package 084).
  for (const km of [13.7, 26.9, 32.75, 32.9, 33.0]) {
    await seekKm(page, km);
    const s = await page.evaluate(() => {
      const v = (window as any).__live.view;
      // Jumps of a second: the camera is there at once.
      let now = performance.now();
      for (let i = 0; i < 4; i++) v.render((now += 1000));
      return v.stats();
    });
    console.log(`Handy, km ${km}: ${s.triangles} Dreiecke, ${s.calls} Aufrufe`);
    expect.soft(s.closeUp, `Detailmodell bei km ${km}`).toBe(true);
    expect.soft(s.triangles, `km ${km}`).toBeLessThanOrEqual(MAX_TRIANGLES);
  }
  expect(broken).toEqual([]);
});

test("Der Shader des Detailmodells ist fertig, bevor die Kirche ins Bild kommt", async ({ page }) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const link = gl.linkProgram;
    (window as any).__programs = 0;
    gl.linkProgram = function (program) {
      (window as any).__programs++;
      link.call(this, program);
    };
  });
  await openFollow(page, 390, 844);
  const programs: number[] = [];
  for (const km of [11, 13.7]) {
    await seekKm(page, km);
    programs.push(await page.evaluate(() => {
      const v = (window as any).__live.view;
      let now = performance.now();
      for (let i = 0; i < 4; i++) v.render((now += 1000));
      return (window as any).__programs;
    }));
  }
  expect(programs[0]).toBeGreaterThan(5);
  expect(programs[1], "Programme bei km 11 und 13,7").toBe(programs[0]);
});

test("Vom Moment in die Übersicht und zurück ist die Karte auf keinem Bild leer", async ({ page }) => {
  await openFollow(page, 390, 844);
  await seekKm(page, 13.7);
  const calls = await page.evaluate(() => {
    const v = (window as any).__live.view;
    let now = performance.now();
    for (let i = 0; i < 4; i++) v.render((now += 1000));
    // 1.2 s of flight at 60 frames per second, there and back. In one go, so the page's own loop does not draw in between.
    return ["overview", "follow"].map((mode) => {
      v.setMode(mode);
      return Array.from({ length: 75 }, () => {
        v.render((now += 1000 / 60));
        return v.stats().calls as number;
      });
    });
  });
  for (const [i, way] of ["hin", "zurück"].entries()) {
    console.log(`Flug ${way}: mindestens ${Math.min(...calls[i])} Aufrufe je Bild`);
    expect(Math.min(...calls[i]), way).toBeGreaterThanOrEqual(10);
  }
});
