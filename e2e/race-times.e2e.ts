// Start and finish in the settings take the measured times (docs/decisions/2026-12-28-start-ziel-gemessen.md).
import { expect, test, type Page } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

/** Seconds since the start mat. Watch at 5:00 /km, over the finish line after 12658.5 s, tapped twenty minutes later. */
const NOW_S = 13_860;
const ARRIVED_S = 42.195 * 300;

/** Signed in as admin, with the watch over the whole race and what the page sends to set_race_times. */
async function openSettings(page: Page, race: object, rowsTo = NOW_S, rowsLoaded?: Promise<void>) {
  const project = await fakeProject(page);
  const mat = Date.now() - NOW_S * 1000;
  const iso = (sec: number) => new Date(mat + sec * 1000).toISOString();
  await project.signIn("00000000-0000-4000-9000-000000000001", { is_anonymous: false, email: "admin@example.org" });
  project.functions.is_admin = true;
  const row = { ...project.tables.races[0], planned_start: iso(-3000), actual_start: null, ...race };
  project.tables.races = [row];
  const watch = (to: number) => Array.from({ length: Math.floor(to / 5) + 1 }, (_, i) => ({ recorded_at: iso(i * 5), source: "connectiq", km: Math.min(42.195, (i * 5) / 300), lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null }));
  project.tables.telemetry = watch(rowsTo);
  const sent: { start: number | null; finish: number | null }[] = [];
  const sec = (v: string | null) => (v ? (Date.parse(v) - mat) / 1000 : null);
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().endsWith("/rpc/set_race_times")) return;
    const b = r.postDataJSON();
    sent.push({ start: sec(b.start_at), finish: sec(b.finish_at) });
    // Like the database, the page hears of it through Realtime.
    project.change("races", "UPDATE", { ...project.tables.races[0], actual_start: b.start_at, finished_at: b.finish_at });
  });
  if (rowsLoaded) await page.route(/\/rest\/v1\/telemetry/, async (route) => {
    await rowsLoaded;
    await route.fallback();
  });
  await page.goto(`/${SLUG}#einstellungen`);
  await expect(page.locator("#go-btn")).toBeEnabled({ timeout: 20_000 });
  // Card and buttons share the rows: once the card counts from them, they are there.
  if (!rowsLoaded) await expect(page.locator("#status-basis")).toContainText(/Letzte Messung|Zuletzt gemessen/, { timeout: 20_000 });
  const clock = (s: number) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(mat + s * 1000);
  return { project, sent, iso, clock, watch };
}

test("Startknopf spät gedrückt: die gemessene Startmatte zählt, nicht der Moment des Tippens", async ({ page }) => {
  const { sent, clock } = await openSettings(page, {}, 1680);
  await page.locator("#go-btn").click();
  await expect(page.locator("#run-hint")).toHaveText(`Startzeit aus den Messdaten übernommen: ${clock(0)} Uhr.`);
  expect(sent).toEqual([{ start: expect.closeTo(0, 0), finish: null }]);
  await expect(page.locator("#go-btn")).toBeDisabled();
});

test("Startknopf auf einer Seite, die gerade aufwacht: die Matte zählt, auch wenn ihre Punkte beim Tippen noch laden", async ({ page }) => {
  const { project, sent, clock, watch } = await openSettings(page, {}, 0);
  project.tables.telemetry = watch(1680);
  const slow = (table: string, ms: number) => page.route(`**/rest/v1/${table}*`, async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.fallback();
  });
  await slow("telemetry", 500);
  await slow("races", 800);
  // In one step: the click of Playwright waits until the page is quiet, by then the rows are there.
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    document.getElementById("go-btn")!.click();
  });
  await expect(page.locator("#run-hint")).toHaveText("Wird gespeichert.");
  await expect(page.locator("#run-hint")).toHaveText(`Startzeit aus den Messdaten übernommen: ${clock(0)} Uhr.`);
  expect(sent).toEqual([{ start: expect.closeTo(0, 0), finish: null }]);
});

test("Lassen sich Start und Ziel nicht nachlesen, wird nichts gespeichert: sonst ginge der Start verloren", async ({ page }) => {
  const { project, sent, iso } = await openSettings(page, {}, 9000);
  project.tables.races = [{ ...project.tables.races[0], actual_start: iso(12) }];
  project.down = true;
  await page.locator("#fin-btn").click();
  await page.locator("#fin-btn").click();
  await expect(page.locator("#run-hint")).toHaveClass(/err/, { timeout: 15_000 });
  expect(sent).toEqual([]);
  await expect(page.locator("#fin-btn")).toBeEnabled();
});

test("Startknopf auf einer Seite, die den Start vom Server noch nicht kennt: er bleibt, wie er ist", async ({ page }) => {
  const { project, sent, iso, clock } = await openSettings(page, {}, 1680);
  project.tables.races = [{ ...project.tables.races[0], actual_start: iso(12) }];
  await page.locator("#go-btn").click();
  await expect(page.locator("#run-hint")).toHaveText(`Die Startzeit stand schon fest: ${clock(12)} Uhr.`);
  expect(sent).toEqual([{ start: 12, finish: null }]);
});

test("Zielknopf auf einer Seite, die Start und Ziel vom Server noch nicht kennt: beides bleibt, wie es ist", async ({ page }) => {
  const { project, sent, iso, clock } = await openSettings(page, {}, 9000);
  project.tables.races = [{ ...project.tables.races[0], actual_start: iso(12), finished_at: iso(12_660) }];
  await page.locator("#fin-btn").click();
  await page.locator("#fin-btn").click();
  await expect(page.locator("#run-hint")).toHaveText(`Das Ziel stand schon fest: ${clock(12_660)} Uhr.`);
  expect(sent).toEqual([{ start: 12, finish: 12_660 }]);
});

test("Zielknopf, bevor die Messdaten geladen sind: der zweite Tipp fragt noch einmal, jetzt mit der gemessenen Ankunft", async ({ page }) => {
  let release = () => {};
  const loaded = new Promise<void>((r) => (release = r));
  const { sent } = await openSettings(page, {}, NOW_S, loaded);
  const finish = page.locator("#fin-btn");
  const hint = page.locator("#run-hint");
  await finish.click();
  await expect(hint).toHaveText("Deine Ankunft ist noch nicht gemessen, oder die Messdaten laden noch. Tippst du nochmal, zählt dieser Moment.");
  release();
  await expect(page.locator("#status-basis")).toContainText("Letzte Messung", { timeout: 10_000 });
  await finish.click();
  await expect(hint).toContainText("Nach den Messdaten warst du um");
  expect(sent).toEqual([]);
  await finish.click();
  await expect(hint).toHaveText("Im Ziel eingetragen.");
  expect(Math.abs(sent[0].finish! - ARRIVED_S)).toBeLessThan(5);
});

test("Offene Frage am Zielknopf: ein anderer Knopf oder ein Ziel von woanders schließt sie", async ({ page }) => {
  const { project, iso, clock } = await openSettings(page, {}, 1680);
  const finish = page.locator("#fin-btn");
  const hint = page.locator("#run-hint");
  await finish.click();
  await page.locator("#go-btn").click();
  await expect(hint).toHaveText(`Startzeit aus den Messdaten übernommen: ${clock(0)} Uhr.`);
  await expect(finish).toHaveText("Ich bin im Ziel");
  await finish.click();
  await expect(finish).toHaveText("Wirklich im Ziel?");
  project.change("races", "UPDATE", { ...project.tables.races[0], finished_at: iso(12_660) });
  await expect(finish).toHaveText("Ich bin im Ziel");
  await expect(hint).toHaveText("");
});

test("Zielknopf zwanzig Minuten nach der Linie: fragt nach, trägt die gemessene Ankunft ein und lässt sich zurücknehmen", async ({ page }) => {
  const { sent } = await openSettings(page, {});
  const finish = page.locator("#fin-btn");
  const hint = page.locator("#run-hint");
  await expect(page.locator("#undo-btn")).toBeHidden();
  await finish.click();
  await expect(finish).toHaveText("Wirklich im Ziel?");
  await expect(hint).toContainText(/^Nach den Messdaten warst du um \d\d:\d\d:\d\d Uhr im Ziel, Zeit 3:3[01]:\d\d\. Tipp nochmal, um das einzutragen\.$/);
  expect(sent).toEqual([]);
  await finish.click();
  await expect(hint).toHaveText("Im Ziel eingetragen.");
  expect(sent).toHaveLength(1);
  expect(Math.abs(sent[0].start!)).toBeLessThan(2);
  expect(Math.abs(sent[0].finish! - ARRIVED_S)).toBeLessThan(5);
  await expect(page.locator("#status-phase")).toHaveText("Im Ziel");
  await expect(finish).toBeDisabled();

  const undo = page.locator("#undo-btn");
  // Otherwise the click scrolls the button into the window and moves it itself.
  await undo.scrollIntoViewIfNeeded();
  const box = await undo.boundingBox();
  await undo.click();
  await expect(undo).toHaveText("Wirklich zurücknehmen?");
  // The second tap lands where the first one did.
  expect(await undo.boundingBox()).toEqual(box);
  await undo.click();
  await expect(hint).toHaveText("Ziel zurückgenommen.");
  expect(sent[1]).toEqual({ start: sent[0].start, finish: null });
  await expect(undo).toBeHidden();
  await expect(finish).toBeEnabled();
});

test("Zielknopf ohne Messung am Ziel: der Moment des zweiten Tippens zählt, ein einzelner Tipp verfällt", async ({ page }) => {
  await page.clock.install();
  const { sent, iso } = await openSettings(page, {}, 9000);
  const finish = page.locator("#fin-btn");
  await finish.click();
  await expect(page.locator("#run-hint")).toHaveText("Deine Ankunft ist noch nicht gemessen, oder die Messdaten laden noch. Tippst du nochmal, zählt dieser Moment.");
  await page.clock.fastForward(13_000);
  await expect(finish).toHaveText("Ich bin im Ziel");
  await expect(page.locator("#run-hint")).toHaveText("");
  expect(sent).toEqual([]);
  await finish.click();
  await page.clock.fastForward(5000);
  const second = await page.evaluate(() => Date.now());
  await finish.click();
  await expect(page.locator("#run-hint")).toHaveText("Im Ziel eingetragen.");
  expect(Date.parse(iso(sent[0].finish!))).toBeGreaterThanOrEqual(second);
  expect(iso(sent[0].start!).slice(0, 16)).toBe(iso(0).slice(0, 16));
});
