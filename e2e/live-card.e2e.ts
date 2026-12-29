// Status card and spots use the telemetry of the 3D view (docs/decisions/2026-12-22-live-kachel-spots.md).
// Unlike the __live hooks the rows come through supabase-js here, from a faked project (fake-project.ts).
// So the shared connection of card, spots and view is checked too.
import { expect, test, type Page } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

const DIST = 42.195;
/** km of card and HUD from their bars, the texts are rounded to 0.1. */
const kms = (page: Page) =>
  page.evaluate((dist) => {
    const share = (id: string) => Number(/scaleX\((.+)\)/.exec(document.getElementById(id)!.style.transform)![1]);
    return { card: share("status-fill") * dist, hud: share("hud-progress") * dist };
  }, DIST);
const apart = async (page: Page) => {
  const { card, hud } = await kms(page);
  return Math.abs(card - hud);
};
/** Spots the figures cheer for from now on, see upcoming.e2e.ts. */
const watchConfetti = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    w.__passed = [];
    w.__live.view.add({ frame: (f: any) => w.__passed.push(...f.spots.filter((s: any) => s.passedNow).map((s: any) => s.name)), dispose() {} });
  });
async function openStage(page: Page) {
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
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
  // The rows still load without it, so the page does not call itself unreachable.
  const texts = await page.evaluateHandle(() => {
    const seen: string[] = [];
    const board = document.getElementById("board")!;
    new MutationObserver(() => seen.push(board.innerText)).observe(board, { childList: true, characterData: true, subtree: true });
    return seen;
  });
  project.close(topic);
  await expect.poll(joins, { timeout: 20_000 }).toBe(2);
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.");
  expect((await texts.jsonValue()).join()).not.toContain("nicht erreichbar");
});

test("Ein geschlossener Telemetrie-Kanal öffnet neu und holt die verpassten Punkte", async ({ page }) => {
  const project = await fakeProject(page);
  const all = project.tables.telemetry;
  project.tables.telemetry = all.slice(0, 60);
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-phase")).toHaveText("Live · geschätzt", { timeout: 20_000 });
  await expect(page.locator("#status-basis")).toContainText("Zuletzt gemessen bei");
  const topic = `realtime:telemetry:${SLUG}`;
  project.close(topic);
  project.tables.telemetry = all;
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 20_000 });
  expect(project.topics.filter((t) => t === topic).length).toBe(2);
});

test("Start nicht gedrückt: Kachel und 3D-Ansicht rechnen ab dem geplanten Start, danach beide ab dem gedrückten", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const project = await fakeProject(page);
  const row = { ...project.tables.races[0], planned_start: new Date(Date.now() - 600_000).toISOString(), actual_start: null };
  project.tables.races = [row];
  project.tables.telemetry = [];
  project.tables.spots = [project.spot(1, "Früher Spot", 1), project.spot(2, "Später Spot", 30)];
  await page.goto(`/${SLUG}`);
  await openStage(page);

  await expect(page.locator("#status-phase")).toHaveText("Live · geschätzt", { timeout: 20_000 });
  await expect(page.locator("#play")).toBeHidden();
  for (const note of await page.getByText("Probelauf mit Dimas Daten").all()) await expect(note).toBeHidden();
  await expect(page.locator("#hud-who")).toContainText("geplanter Start");
  // 10 min at 5:20 /km.
  await expect.poll(async () => (await kms(page)).card).toBeGreaterThan(1.8);
  await expect.poll(() => apart(page)).toBeLessThanOrEqual(0.05);

  await watchConfetti(page);
  project.change("races", "UPDATE", { ...row, actual_start: new Date(Date.now() - 1000).toISOString() });
  await expect.poll(async () => Math.max(...Object.values(await kms(page))), { timeout: 10_000 }).toBeLessThan(0.2);
  await expect(page.locator("#hud-who")).not.toContainText("geplanter");
  await expect(page.locator("#play")).toBeHidden();
  // The view runs 30 s behind the clock, from then on the two are together again.
  await page.waitForTimeout(31_000);
  await expect.poll(() => apart(page)).toBeLessThanOrEqual(0.05);
  expect((await kms(page)).card).toBeLessThan(0.3);
  // The early spot is ahead again and nobody has cheered for the jump.
  await expect(page.locator("#hud-next")).toContainText("Früher Spot");
  expect(await page.evaluate(() => (window as any).__passed)).toEqual([]);
});

test("Offene Seite: zur geplanten Startzeit geht die 3D-Ansicht live, ohne dass eine Zeile sich ändert", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const project = await fakeProject(page);
  const row = { ...project.tables.races[0], actual_start: null };
  project.tables.races = [row];
  project.tables.telemetry = [];
  await page.goto(`/${SLUG}`);
  await openStage(page);
  // Loading the view can take a while without a graphics card, so the start comes when it is there.
  project.change("races", "UPDATE", { ...row, planned_start: new Date(Date.now() + 8000).toISOString() });
  await expect(page.locator("#status-phase")).toContainText("Start in");
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#status-phase")).toHaveText("Live · geschätzt", { timeout: 15_000 });
  await expect(page.locator("#play")).toBeHidden({ timeout: 3000 });
});

test("Start nicht gedrückt, die Uhr sendet: Kachel und 3D-Ansicht zeigen die Messung", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const project = await fakeProject(page);
  project.tables.races = [{ ...project.tables.races[0], actual_start: null }];
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 20_000 });
  await openStage(page);
  await expect(page.locator("#hud-live")).toBeVisible();
  await expect.poll(() => apart(page)).toBeLessThanOrEqual(0.05);
});

test("Ohne Verbindung zählt die Kachel keine km neben dem Probelauf", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // The race file has the planned start, so the browser gets a time 10 minutes after it.
  await page.clock.install({ time: new Date("2027-03-14T07:40:00Z") });
  const project = await fakeProject(page);
  project.down = true;
  await page.goto(`/${SLUG}`);
  await openStage(page);
  await expect(page.locator("#status-phase")).toHaveText("Keine Daten", { timeout: 20_000 });
  await expect(page.locator("#hero-phase")).toHaveText("Keine Daten");
  await expect(page.locator("#status-big")).toHaveText("k. A.");
  // No times next to "Keine Daten".
  await expect(page.locator("#split-body tr").first()).toHaveText("5 km···");
  await expect(page.locator("#split-body")).not.toContainText(/Prognose|geschätzt/);
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#controls").getByText("Probelauf mit Dimas Daten")).toBeVisible();
});

test("Offizielle Zielzeit: Kachel und 3D-Ansicht stehen beide im Ziel, eine Sichtung am Ziel reicht nicht", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const project = await fakeProject(page);
  project.tables.races = [{ ...project.tables.races[0], actual_start: null }];
  const cp = (n: number, row: object) => ({ id: `00000000-0000-4000-b000-${String(n).padStart(12, "0")}`, race_slug: SLUG, net_sec: null, seen_at: null, author_name: "Anna", created_by: null, created_at: project.iso(3500), ...row });
  project.tables.checkpoints = [cp(1, { km: 42.19, src: "seen", seen_at: project.iso(3500) })];
  await page.goto(`/${SLUG}`);
  await openStage(page);
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 20_000 });
  await expect(page.locator("#hud-place")).toContainText("läuft");

  // The watch is at km 12: the net time counts from the mat, the view from the planned start.
  project.change("checkpoints", "INSERT", cp(2, { km: 42.195, src: "official", net_sec: 3500 }));
  await expect(page.locator("#status-phase")).toHaveText("Im Ziel");
  await expect(page.locator("#hud-place")).toHaveText("im Ziel");
  await expect(page.locator("#hud-km")).toHaveText("42,2");
  await expect(page.locator("#hud-time")).toHaveText("58:20");
});

test("hamburg-2026: mit Ergebnis bleibt es bei der Aufzeichnung, auch nach einer Sichtung und ohne gedrückten Start", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const project = await fakeProject(page);
  const slug = "hamburg-2026";
  project.tables.races = [{ ...project.tables.races[0], slug, planned_start: "2026-10-25T08:45:00Z", actual_start: null, target_sec: 6000, distance_km: 21.0975 }];
  project.tables.checkpoints = [{ id: "00000000-0000-4000-b000-000000000001", race_slug: slug, km: 20, src: "seen", net_sec: null, seen_at: "2026-10-25T10:20:00Z", author_name: "Anna", created_by: null, created_at: "2026-10-25T10:20:00Z" }];
  project.tables.telemetry = [];
  project.tables.spots = [{ ...project.spot(1, "Anna und Ben", 15), race_slug: slug }];
  await page.goto(`/${slug}`);
  await openStage(page);
  await expect(page.locator("#next-block")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2000);
  await expect(page.locator("#status-phase")).toHaveText("Im Ziel");
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#hud-who")).toContainText("geplanter Start 09:45");
});

test("Einstellungen: Hinweis, wenn ein alter Start ohne Ziel die Live-Daten sperrt, und kein LiveTrack-Feld mehr", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn("00000000-0000-4000-9000-000000000001", { is_anonymous: false, email: "admin@example.org" });
  project.functions.is_admin = true;
  const old = { ...project.tables.races[0], actual_start: new Date(Date.now() - 8 * 3600_000).toISOString() };
  project.tables.races = [old];
  await page.goto(`/${SLUG}#einstellungen`);
  const warning = page.locator("#run-old");
  await expect(warning).toBeVisible({ timeout: 20_000 });
  await expect(warning).toContainText("Der Start ist über 7 Stunden her");
  await expect(page.locator("#admin-block")).toBeVisible();
  await expect(page.locator("#einstellungen")).not.toContainText("LiveTrack");
  project.change("races", "UPDATE", { ...old, actual_start: null });
  await expect(warning).toBeHidden();

  // Nobody pressed the start: the finish works from the planned one on.
  await expect(page.locator("#go-btn")).toBeEnabled();
  await page.locator("#fin-btn").click();
  await page.locator("#fin-btn").click();
  await expect(page.locator("#run-hint")).toHaveText("Im Ziel eingetragen.");
  project.change("races", "UPDATE", { ...old, actual_start: null, finished_at: project.iso(3600) });
  await expect(page.locator("#fin-btn")).toBeDisabled();
  await expect(page.locator("#go-btn")).toBeDisabled();
  await expect(warning).toBeHidden();
  // Left over from a rehearsal the day before.
  project.change("races", "UPDATE", { ...old, actual_start: project.iso(-80_000), finished_at: project.iso(-79_000) });
  await expect(warning).toContainText("das Ziel liegt vor dem geplanten Start");
});
