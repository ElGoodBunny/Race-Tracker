// The 3D view on the race page (docs/tasks/017-claude-einbau-rennseite.md): loads only when in view,
// fades in over the 2D map without moving anything, and brings the replay controls.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SLUG, START_S, fakeProject } from "./fake-project";

const slugs = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);

for (const slug of slugs) {
  test(`${slug}: 3D erst beim Sichtbarwerden, ohne Layout-Verschiebung`, async ({ page }) => {
    const loaded: string[] = [];
    page.on("request", (r) => loaded.push(r.url()));
    // Small window: the view starts below the fold plus the 200 px margin of the observer (stage top is at 460 px).
    await page.setViewportSize({ width: 1280, height: 240 });
    await page.addInitScript(() => {
      (window as any).__shift = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__shift += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`/${slug}`);
    await page.waitForTimeout(1000);
    expect(loaded.some((u) => u.includes("three.module")), "three.js vor dem Sichtbarwerden").toBe(false);
    expect(loaded.some((u) => u.includes("scene.json")), "Szene vor dem Sichtbarwerden").toBe(false);
    await expect(page.locator("#controls")).toBeHidden();
    // Counted from here: the swap of the web font moves the hero heading on load, that is not the view (see the package).
    await page.evaluate(() => ((window as any).__shift = 0));

    await page.locator("#stage").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
    // Fade in is 500 ms.
    await page.waitForTimeout(1500);
    await expect(page.locator("#controls")).toBeVisible();
    await expect(page.locator("#outage")).toHaveCount(0);
    await expect(page.locator("#next-block")).toBeHidden();
    expect(await page.evaluate(() => (window as any).__shift)).toBe(0);
  });
}

test("barcelona-2027: Mausrad über der 3D-Ansicht scrollt die Seite, die Kamera bleibt beim Läufer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
  const follow = page.locator('#controls [data-mode="follow"]');
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView({ block: "center" }));
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before + 200);
  await expect(page.locator("#center")).not.toHaveClass(/\bon\b/);
});

// Android (docs/decisions/2026-12-29-android.md)
for (const still of [false, true]) {
  test(`Handy: Das System nimmt der 3D-Ansicht die Grafik weg und gibt sie zurück${still ? ", reduzierte Bewegung im Ziel" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const project = await fakeProject(page);
    if (still) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      project.tables.races[0].finished_at = project.iso(START_S - 60);
    }
    await page.goto(`/${SLUG}`);
    await page.locator("#stage").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
    const labels = page.locator("#labels");
    await expect(labels.locator(".label-runner")).toBeVisible();
    await page.evaluate(() => {
      (window as any).__frames = 0;
      (window as any).__live.view.add({ frame: () => (window as any).__frames++, dispose() {} });
    });
    const frames = () => page.evaluate(() => (window as any).__frames as number);
    const inOneSecond = async () => {
      const before = await frames();
      await page.waitForTimeout(1000);
      return (await frames()) - before;
    };
    if (still) {
      await expect(page.locator("#hud-km")).toHaveText(/^42,2/);
      // Nothing moves in the finish, so the view draws nothing by itself, also not after the graphics come back.
      await expect.poll(inOneSecond, { timeout: 30_000 }).toBe(0);
    }
    // Without the canvas the 2D map below shows, there the name of the runner would stand at a wrong place.
    await page.evaluate(() => {
      const gl = (document.getElementById("view") as HTMLCanvasElement).getContext("webgl2")!;
      (window as any).__lost = gl.getExtension("WEBGL_lose_context");
      (window as any).__lost.loseContext();
    });
    await expect(labels).toBeHidden();
    await expect(page.locator("#hud-km")).toBeVisible();
    const before = await frames();
    await page.evaluate(() => (window as any).__lost.restoreContext());
    await expect(labels.locator(".label-runner")).toBeVisible();
    await expect.poll(frames).toBeGreaterThan(before);
  });
}

test("Handy ohne WebGL: kurze Namen von Spots am Rand stehen ganz auf der 2D-Karte", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext as any;
    (HTMLCanvasElement.prototype as any).getContext = function (type: string, ...rest: unknown[]) {
      return type.startsWith("webgl") ? null : get.call(this, type, ...rest);
    };
  });
  const project = await fakeProject(page);
  // West and east end of the course, the name in the fake project is at km 30 in the east.
  project.tables.spots.push(project.spot(2, "Mama und Papa", 5));
  await page.goto(`/${SLUG}`);
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await expect(page.locator(".spot-name")).toHaveCount(2, { timeout: 30_000 });
  for (const name of await page.locator(".spot-name").all()) {
    const box = (await name.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
});

test("Handy: Der Rennname in der Leiste ist 44 px hoch zu treffen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`/${SLUG}`);
  expect((await page.locator(".nav .brand").boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
