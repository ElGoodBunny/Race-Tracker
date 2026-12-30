// The camera bar (Dima, 30.12.): on the Mac it lies in one row with the cards, beside the panel. On the phone it stands
// on the right as before, upright and held sideways (docs/decisions/2026-12-30-kameraleiste.md).
import { expect, test } from "@playwright/test";

test("Kameraleiste: am Mac waagerecht in der Reihe der Karten, am Handy senkrecht", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
  const measure = () =>
    page.evaluate(() => {
      const c = document.getElementById("view")!.getBoundingClientRect();
      const box = (n: Element) => {
        const r = n.getBoundingClientRect();
        return { l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top };
      };
      return { height: c.height, width: c.width, bar: box(document.getElementById("bar")!), panel: box(document.getElementById("panel")!), cards: [...document.querySelectorAll("#hud .card")].map(box) };
    });

  // The weather card comes later than the view, the bar must not jump down for it.
  const early: Record<number, number> = {};
  for (const width of [1024, 1100, 1199, 1200, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    early[width] = (await measure()).bar.t;
  }
  // Live in the race with the forecast: all three cards, long texts.
  await page.evaluate(() => {
    const start = Date.now() - 600_000;
    const live = (window as any).__live;
    live.telemetry(new Date(start).toISOString(), Array.from({ length: 119 }, (_, i) => ({ recorded_at: new Date(start + i * 5000).toISOString(), source: "livetrack", km: (i * 5) / 300, lat: null, lng: null, hr: 188, cadence: 170, altitude: 12, distance_m: null })));
    live.weatherRows([{ race_slug: "barcelona-2027", valid_at: "2027-03-14T07:30:00Z", model: "x", temp: 12, feels: 12, precip: 0, wind: 12, dir: 200, code: 2, is_day: true, fetched_at: new Date().toISOString() }]);
  });
  await expect(page.locator("#hud-weather")).toBeVisible();
  await expect(page.locator("#hud-finish")).toContainText("Ziel etwa");

  for (const width of [641, 744, 768, 1024, 1100, 1199, 1200, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const m = await measure();
    const at = `${width} px`;
    if (width in early) expect(m.bar.t, `${at}: springt nicht`).toBe(early[width]);
    expect(m.bar.r - m.bar.l, at).toBeGreaterThan(3 * (m.bar.b - m.bar.t));
    // Right beside the panel, clear of every card.
    expect(m.panel.l - m.bar.r, at).toBeCloseTo(16, 0);
    expect(m.cards, at).toHaveLength(3);
    for (const k of m.cards) expect(m.bar.l >= k.r || m.bar.t >= k.b, `${at}: Leiste neben oder unter der Karte`).toBe(true);
    // Above the middle of the map, where the runner is.
    expect(m.bar.b, at).toBeLessThan(m.height / 2);
    if (width >= 1200) expect(m.bar.t, at).toBeCloseTo(m.cards[0].t, 0);
  }

  // The buttons take the click, the gap between cards and bar leaves it to the map.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView({ block: "center" }));
  for (const id of ["zoom-in", "zoom-out", "center", "flat"]) await page.locator(`#${id}`).click({ trial: true });
  await page.locator("#flat").click();
  await expect(page.locator("#flat")).toHaveAttribute("aria-pressed", "true");
  const gap = await page.evaluate(() => {
    const bar = document.getElementById("bar")!.getBoundingClientRect();
    return document.elementFromPoint(bar.left - 6, bar.top + 25)?.id;
  });
  expect(gap).toBe("view");

  // Phone, upright: 12 px from the edge, below the cards. Held sideways: beside the panel, at the bottom.
  await page.setViewportSize({ width: 390, height: 844 });
  let m = await measure();
  expect(m.bar).toEqual({ l: 390 - 12 - 50, t: 120, r: 390 - 12, b: 120 + 188 });
  await page.locator("#grip").dispatchEvent("click");
  await expect(page.locator("#bar")).toBeHidden();
  await page.locator("#grip").dispatchEvent("click");
  await expect(page.locator("#bar")).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  m = await measure();
  expect(m.bar.b - m.bar.t).toBe(188);
  expect(m.panel.l - m.bar.r).toBeCloseTo(16, 0);
  expect(m.height - m.bar.b).toBeCloseTo(16, 0);
});
