// Rest of the HUD (docs/tasks/065-claude-hud-rest.md): live dot, start time and official split on the race page,
// fed through the __live hooks as if the rows came from Supabase.
import { expect, test } from "@playwright/test";

test("barcelona-2027: Live-Punkt, Startzeit und offizieller Split", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/barcelona-2027");
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });

  // Replay: no dot, planned start in Madrid time (07:30 UTC is 08:30 there), no split.
  await expect(page.locator("#hud-live")).toBeHidden();
  await expect(page.locator("#hud-who")).toContainText("geplanter Start 08:30");
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#hud-split-row")).toBeHidden();
  // An official split before the start stays out of the demo, it would stand beside other km.
  await page.evaluate(() => (window as any).__live.race({}, [{ id: "a", race_slug: "barcelona-2027", km: 5, src: "official", net_sec: 1500, seen_at: null, author_name: "Dima", created_by: null, created_at: new Date().toISOString() }]));
  await page.waitForTimeout(300);
  await expect(page.locator("#hud-split-row")).toBeHidden();

  // Live: started 10 minutes ago, a row every 5 s up to now. The view runs 30 s behind, so the data is measured.
  const startMs = await page.evaluate(() => {
    const start = Date.now() - 600_000;
    const rows = Array.from({ length: 119 }, (_, i) => ({ recorded_at: new Date(start + i * 5000).toISOString(), source: "livetrack", km: (i * 5) / 300, lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null }));
    const live = (window as any).__live;
    live.telemetry(new Date(start).toISOString(), rows);
    live.race({}, [
      { id: "a", race_slug: "barcelona-2027", km: 5, src: "official", net_sec: 1500, seen_at: null, author_name: "Dima", created_by: null, created_at: new Date().toISOString() },
      { id: "b", race_slug: "barcelona-2027", km: 7, src: "seen", net_sec: null, seen_at: new Date().toISOString(), author_name: "Anna", created_by: null, created_at: new Date().toISOString() },
    ]);
    return start;
  });
  const clock = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(startMs);
  await expect(page.locator("#hud-live")).toBeVisible();
  await expect(page.locator("#hud-live")).toHaveText("Live");
  await expect(page.locator("#hud-who")).toContainText(`Start ${clock}`);
  await expect(page.locator("#hud-who")).not.toContainText("geplanter");
  await expect(page.locator("#hud-split")).toHaveText("km 5 · 25:00");
  // The camera buttons stay in the race, only the clock and the note of the test run go.
  await expect(page.locator('#controls [data-mode="overview"]')).toBeVisible();
  await expect(page.locator("#center")).toBeVisible();
  await expect(page.locator("#play")).toBeHidden();
  await expect(page.getByText("Probelauf mit Dimas Daten")).toHaveCount(2);
  for (const note of await page.getByText("Probelauf mit Dimas Daten").all()) await expect(note).toBeHidden();
  expect(await page.locator(".live-dot").evaluate((n) => getComputedStyle(n).animationName)).not.toBe("none");

  // Reduced motion: the dot stays, without the pulse.
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator(".live-dot").evaluate((n) => getComputedStyle(n).animationName)).toBe("none");

  // Estimated (the last row is 3 minutes old): no dot.
  await page.evaluate((start) => {
    const rows = Array.from({ length: 80 }, (_, i) => ({ recorded_at: new Date(start + i * 5000).toISOString(), source: "livetrack", km: (i * 5) / 300, lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null }));
    (window as any).__live.telemetry(new Date(start).toISOString(), rows);
  }, startMs);
  await expect(page.locator("#hud-live")).toBeHidden();

  // After the finish: no dot either.
  await page.evaluate((start) => {
    const rows = Array.from({ length: 119 }, (_, i) => ({ recorded_at: new Date(start + i * 5000).toISOString(), source: "livetrack", km: (i * 5) / 300, lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null }));
    (window as any).__live.telemetry(new Date(start).toISOString(), rows, new Date().toISOString());
  }, startMs);
  await expect(page.locator("#hud-live")).toBeHidden();

  // Without an official split the row goes away again.
  await page.evaluate(() => (window as any).__live.race({}, []));
  await expect(page.locator("#hud-split-row")).toBeHidden();
});
