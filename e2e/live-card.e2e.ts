// Status card and spots use the telemetry of the 3D view (docs/decisions/2026-12-22-live-kachel-spots.md).
// Unlike the __live hooks the rows come through supabase-js here, from a faked project: REST and Realtime of the
// placeholder host in playwright.config.ts. So the shared connection of card, spots and view is checked too.
import { expect, test, type Page } from "@playwright/test";

const SLUG = "barcelona-2027";
const START_S = 3600;

/**
 * A project with a started race, one spot and a watch at 5:00 /km (the plan is slower). Returns the opened channels.
 * With `down` true every REST answer is an error, `close` ends a channel by its topic like the server does.
 */
async function fakeProject(page: Page) {
  const start = Date.now() - START_S * 1000;
  const iso = (sec: number) => new Date(start + sec * 1000).toISOString();
  const watchRow = (t: number) => ({ recorded_at: iso(t), source: "connectiq", km: t / 300, lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null });
  const tables: Record<string, unknown[]> = {
    races: [{ slug: SLUG, runner_name: "Dima", planned_start: iso(0), actual_start: iso(0), finished_at: null, target_sec: 13500, bib: null, start_block: null, distance_km: 42.195, updated_at: iso(0) }],
    spots: [{ id: "00000000-0000-4000-8000-000000000001", race_slug: SLUG, name: "Anna und Ben", km: 30, author_name: "Anna", created_by: null, created_at: iso(0) }],
    telemetry: Array.from({ length: START_S / 5 + 1 }, (_, i) => watchRow(i * 5)),
  };
  const project = { start, topics: [] as string[], down: false, close: new Map<string, () => void>() };
  await page.route("http://127.0.0.1:54321/**", (route) => {
    if (project.down) return route.fulfill({ status: 500, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: { message: "down" } });
    const url = new URL(route.request().url());
    const rows = tables[url.pathname.split("/").pop()!] ?? [];
    const from = Number(url.searchParams.get("offset") ?? 0);
    const single = route.request().headers().accept?.includes("vnd.pgrst.object");
    return route.fulfill({ headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: single ? rows[0] : rows.slice(from, from + 1000) });
  });
  await page.routeWebSocket(/127\.0\.0\.1:54321/, (ws) => {
    ws.onMessage((raw) => {
      // Realtime sends [join_ref, ref, topic, event, payload], older versions an object.
      const m = JSON.parse(String(raw));
      const [joinRef, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
      const send = (e: string, r: string | null, p: unknown) => ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, r, topic, e, p] : { join_ref: joinRef, ref: r, topic, event: e, payload: p }));
      if (event === "phx_join") {
        project.topics.push(topic);
        project.close.set(topic, () => send("phx_close", ref, {}));
        const changes = (payload.config?.postgres_changes ?? []).map((c: object, i: number) => ({ ...c, id: i + 1 }));
        send("phx_reply", ref, { status: "ok", response: { postgres_changes: changes } });
        send("system", null, { status: "ok", extension: "postgres_changes", message: "Subscribed to PostgreSQL", channel: topic });
      } else send("phx_reply", ref, { status: "ok", response: {} });
    });
  });
  return project;
}

test("Kachel, Spots und 3D-Ansicht zeigen dieselben Live-Daten", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { start, topics } = await fakeProject(page);
  await page.goto(`/${SLUG}`);

  const clock = (sec: number) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(start + sec * 1000);
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 20_000 });
  await expect(page.locator("#hero-phase")).toHaveText("Live · gemessen");
  await expect(page.locator("#status-basis")).toContainText("Letzte Messung gerade eben");
  // km 30 at 5:00 /km after 2:30:00. By the plan it would be 2:39:59.
  await expect(page.locator("#spot-list .when")).toContainText(clock(9000));
  await expect(page.locator("#split-body")).toContainText("50:00");

  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
  await expect(page.locator("#hud-live")).toBeVisible();
  // Same tenth, or the next one while one of the two has just been drawn.
  await expect
    .poll(() => page.evaluate(() => {
      const km = (id: string) => Number(document.getElementById(id)!.textContent!.replace(",", "."));
      return Math.round(Math.abs(km("hud-km") - km("status-big")) * 10);
    }))
    .toBeLessThanOrEqual(1);
  // One channel for the race and one for the telemetry, shared by all parts of the page.
  expect(topics.sort()).toEqual([`realtime:race:${SLUG}`, `realtime:telemetry:${SLUG}`]);
});

test("Nach einem Ladefehler und nach einem geschlossenen Kanal kommen die Daten von selbst", async ({ page }) => {
  const project = await fakeProject(page);
  project.down = true;
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#spot-list")).toContainText("Sie kommen von selbst, sobald die Verbindung wieder steht.", { timeout: 20_000 });
  await expect(page.locator("#board")).toContainText("Sie kommen von selbst, sobald die Verbindung wieder steht.");

  project.down = false;
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben", { timeout: 20_000 });
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.");

  const topic = `realtime:race:${SLUG}`;
  const joins = () => project.topics.filter((t) => t === topic).length;
  expect(joins()).toBe(1);
  project.close.get(topic)!();
  await expect(page.locator("#board")).toContainText("Die Nachrichten sind gerade nicht erreichbar.");
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.", { timeout: 20_000 });
  expect(joins()).toBe(2);
});
