// The camera bar (Dima, 30.12.): on the Mac it lies below the "Dima" panel and is as wide as the panel. On the phone it
// stands on the right as before, upright and held sideways (docs/decisions/2026-12-30-kameraleiste.md).
import { expect, test } from "@playwright/test";

test("Kameraleiste: am Mac waagerecht unter dem Block Dima, am Handy senkrecht", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });

  const measure = () =>
    page.evaluate(() => {
      const c = document.getElementById("view")!.getBoundingClientRect();
      const box = (id: string) => {
        const r = document.getElementById(id)!.getBoundingClientRect();
        return { l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top };
      };
      return { height: c.height, bar: box("bar"), panel: box("panel") };
    });
  const below = async (at: string) => {
    const m = await measure();
    expect(m.bar.l, at).toBeCloseTo(m.panel.l, 0);
    expect(m.bar.r, at).toBeCloseTo(m.panel.r, 0);
    expect(m.bar.t - m.panel.b, at).toBeCloseTo(12, 0);
    expect(m.bar.b - m.bar.t, at).toBeCloseTo(50, 0);
    expect(m.height - m.bar.b, `${at}: ganz auf der Karte`).toBeGreaterThanOrEqual(15);
  };

  for (const width of [641, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await below(`${width} px`);
  }
  // Late in the race the panel is at its longest, with eight splits. In a low window it scrolls and the bar stays on the map.
  await page.evaluate(() => {
    const live = (window as any).__live;
    live.pause();
    let t = 0;
    while (live.source.sampleAt(t).km < 30) t += 10;
    live.seek(t);
  });
  await expect(page.locator("#hud-splits li")).toHaveCount(8);
  for (const height of [900, 600]) {
    await page.setViewportSize({ width: 1440, height });
    await below(`km 30, ${height} px hoch`);
  }
  expect(await page.locator("#panel").evaluate((n) => n.scrollHeight - n.clientHeight), "Panel lässt sich scrollen").toBeGreaterThan(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView({ block: "center" }));
  for (const id of ["zoom-in", "zoom-out", "center", "flat"]) await page.locator(`#${id}`).click({ trial: true });
  await page.locator("#flat").click();
  await expect(page.locator("#flat")).toHaveAttribute("aria-pressed", "true");

  // Phone, upright: 12 px from the edge, below the cards. The open sheet hides it. Held sideways: beside the panel, at the bottom.
  await page.setViewportSize({ width: 390, height: 844 });
  let m = await measure();
  expect(m.bar).toEqual({ l: 390 - 12 - 50, t: 120, r: 390 - 12, b: 120 + 188 });
  await page.locator("#grip").dispatchEvent("click");
  await expect(page.locator("#bar")).toBeHidden();
  await page.locator("#grip").dispatchEvent("click");
  await expect(page.locator("#bar")).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  m = await measure();
  expect(m.bar.r - m.bar.l).toBe(50);
  expect(m.bar.b - m.bar.t).toBe(188);
  expect(m.panel.l - m.bar.r).toBeCloseTo(16, 0);
  expect(m.height - m.bar.b).toBeCloseTo(16, 0);
});
