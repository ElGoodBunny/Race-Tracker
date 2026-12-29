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

test("Handy: dreistelliger Puls neben dem Wetter, Zahl und Bezeichnung bleiben zusammen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/barcelona-2027");
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
  // Live with 188 bpm all the way, and the forecast for the start, so all three cards show.
  await page.evaluate(() => {
    const start = Date.now() - 600_000;
    const live = (window as any).__live;
    live.telemetry(new Date(start).toISOString(), Array.from({ length: 119 }, (_, i) => ({ recorded_at: new Date(start + i * 5000).toISOString(), source: "livetrack", km: (i * 5) / 300, lat: null, lng: null, hr: 188, cadence: 170, altitude: 12, distance_m: null })));
    live.weatherRows([{ race_slug: "barcelona-2027", valid_at: "2027-03-14T07:30:00Z", model: "x", temp: 12, feels: 12, precip: 0, wind: 10, dir: 200, code: 3, is_day: true, fetched_at: new Date().toISOString() }]);
  });
  await expect(page.locator("#hud-weather")).toBeVisible();
  await expect(page.locator("#hud-hr-stats")).toHaveText("Ø 188, max 188");

  // System font of the device and one with the widths of Roboto (Android).
  for (const font of ["", "Roboto, 'Liberation Sans', Arial"]) {
    await page.evaluate((f) => document.documentElement.style.setProperty("--f-body", f), font);
    for (const width of [320, 344, 360, 375, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      const seen = await page.evaluate(() => {
        const stats = document.getElementById("hud-hr-stats")!;
        const hud = document.getElementById("hud")!;
        const node = stats.firstChild as Text;
        const lines = (from: number, to: number) => {
          const range = document.createRange();
          range.setStart(node, from);
          range.setEnd(node, to);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        };
        const max = node.data.indexOf("max");
        const height = hud.offsetHeight;
        // During the race the forecast in the card beside it takes two lines at these widths too. The pulse must not make the
        // row taller than that. (In the finish there is no forecast, then the row does get one line taller.)
        stats.style.display = "none";
        const without = hud.offsetHeight;
        stats.style.display = "";
        // "Rennzeit" with "Live" beside it is the widest line. Every text ends inside its own card.
        const outside = [...hud.querySelectorAll(".card span")].filter((n) => n.getBoundingClientRect().right > n.closest(".card")!.getBoundingClientRect().right).map((n) => n.textContent);
        return { average: lines(0, 5), max: lines(max, node.length), taller: height - without, outside };
      });
      expect(seen, `${width} px, ${font || "Systemschrift"}`).toEqual({ average: 1, max: 1, taller: 0, outside: [] });
    }
  }

  // The weather card gives room away only where "Live" needs it: at 344 px (cover screen of a Fold) both are complete.
  await page.setViewportSize({ width: 344, height: 844 });
  await page.evaluate(() => (window as any).__live.weatherRows([{ race_slug: "barcelona-2027", valid_at: "2027-03-14T07:30:00Z", model: "x", temp: 12, feels: 12, precip: 1, wind: 10, dir: 200, code: 61, is_day: true, fetched_at: new Date().toISOString() }]));
  await expect(page.locator("#hud-wx-label")).toHaveText("leichter Regen");
  for (const font of ["", "Roboto, 'Liberation Sans', Arial"]) {
    await page.evaluate((f) => document.documentElement.style.setProperty("--f-body", f), font);
    expect(await page.locator("#hud-weather > .caption-5").evaluate((n) => n.scrollWidth - n.clientWidth), font || "Systemschrift").toBe(0);
  }
});
