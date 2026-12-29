// The race page gets its data without a channel that delivers (docs/decisions/2026-12-29-nachladen.md): WebSockets
// blocked from the start or lost on the way, a silent channel, hanging requests and a library that does not download.
import { expect, test, type Page } from "@playwright/test";
import { SLUG, START_S, fakeProject } from "./fake-project";

const ME = "00000000-0000-4000-9000-000000000001";
const UNREACHABLE = "gerade nicht erreichbar. Sie kommen von selbst, sobald die Verbindung wieder steht.";
type Project = Awaited<ReturnType<typeof fakeProject>>;
const message = (project: Project, n: number, body: string) => ({ id: `00000000-0000-4000-a000-00000000000${n}`, race_slug: SLUG, body, km: null, author_name: "Anna", created_by: null, created_at: project.iso(START_S - 100 + n) });
/** Collects every text the pinboard and its hint ever show. */
const watchBoard = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __board: string[] };
    w.__board = [];
    document.addEventListener("DOMContentLoaded", () => {
      const pin = document.getElementById("pinnwand")!;
      new MutationObserver(() => w.__board.push(pin.innerText)).observe(pin, { childList: true, characterData: true, subtree: true, attributes: true });
    });
  });
const boardTexts = (page: Page) => page.evaluate(() => (window as unknown as { __board: string[] }).__board.join("\n"));

test("WebSockets gesperrt: Live-Daten kommen trotzdem und laufen weiter", async ({ page }) => {
  await watchBoard(page);
  const project = await fakeProject(page);
  project.tables.messages = [message(project, 1, "Los geht's")];
  await project.blockSockets();
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 10_000 });
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben");
  await expect(page.locator("#board .t")).toHaveText("Los geht's");

  project.tables.spots = [...project.tables.spots, project.spot(2, "Neu dabei", 17)];
  project.tables.messages = [message(project, 2, "Gleich da"), ...project.tables.messages];
  await expect(page.locator("#spot-list .name")).toHaveText(["Neu dabei", "Anna und Ben"], { timeout: 20_000 });
  await expect(page.locator("#board .t")).toHaveText(["Gleich da", "Los geht's"]);
  expect(project.topics).toEqual([]);
  expect(await boardTexts(page)).toContain("Los geht's");
  expect(await boardTexts(page)).not.toMatch(/Keine Verbindung|nicht erreichbar/);
});

test("Verbindung geht mitten im Rennen verloren: die Seite bleibt live und läuft weiter", async ({ page }) => {
  await watchBoard(page);
  const project = await fakeProject(page);
  const all = project.tables.telemetry;
  project.tables.telemetry = all.slice(0, 60);
  project.tables.messages = [message(project, 1, "Los geht's")];
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-phase")).toHaveText("Live · geschätzt", { timeout: 20_000 });
  await expect(page.locator("#status-basis")).toContainText("Zuletzt gemessen bei");

  await project.blockSockets();
  project.tables.telemetry = all;
  project.tables.races = [{ ...project.tables.races[0], bib: "4711" }];
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 20_000 });
  await expect(page.locator("#hero-bib dd")).toHaveText("4711", { timeout: 20_000 });
  await expect(page.locator("#board .t")).toHaveText("Los geht's");
  expect(await boardTexts(page)).not.toMatch(/Keine Verbindung|nicht erreichbar/);
});

test("Der Kanal steht, liefert aber nichts: neue Daten kommen auch so", async ({ page }) => {
  // The waits are stretched by chance, here they are exact.
  await page.addInitScript(() => (Math.random = () => 0));
  await page.clock.install();
  const project = await fakeProject(page);
  const all = project.tables.telemetry;
  project.tables.telemetry = all.slice(0, 60);
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-phase")).toHaveText("Live · geschätzt", { timeout: 20_000 });
  await expect(page.locator("#status-basis")).toContainText("Zuletzt gemessen bei");
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben");

  // Straight into the tables, no event.
  const last = all[all.length - 1];
  project.tables.telemetry = [...all, ...Array.from({ length: 40 }, (_, i) => ({ ...last, recorded_at: project.iso(START_S + (i + 1) * 5), km: (START_S + (i + 1) * 5) / 300 }))];
  project.tables.spots = [...project.tables.spots, project.spot(2, "Neu dabei", 17)];
  await page.clock.fastForward(60_000);
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen");
  await page.clock.fastForward(70_000);
  await expect(page.locator("#spot-list .name")).toHaveText(["Neu dabei", "Anna und Ben"]);
  expect(project.topics.sort()).toEqual([`realtime:race:${SLUG}`, `realtime:telemetry:${SLUG}`]);
});

test("Anfragen bleiben hängen: die Seite sagt es und holt die Daten, sobald wieder Antworten kommen", async ({ page }) => {
  const project = await fakeProject(page);
  project.hang = true;
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#spot-list")).toContainText(UNREACHABLE, { timeout: 20_000 });
  await expect(page.locator("#board")).toContainText(UNREACHABLE);
  project.hang = false;
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben", { timeout: 15_000 });
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.");
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 15_000 });
});

test("Die Sitzung ist abgelaufen, und die Anfrage für eine neue bleibt hängen: die Daten kommen trotzdem", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME, { is_anonymous: true }, -60);
  await page.route("**/auth/v1/token*", () => {});
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#spot-list")).toContainText(UNREACHABLE, { timeout: 20_000 });
  // supabase-js holds every other request back until this one has ended.
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben", { timeout: 40_000 });
  await expect(page.locator("#status-phase")).toHaveText("Live · gemessen", { timeout: 15_000 });

  // Whoever writes now must not get a second account: the entries of the first one could never be deleted again.
  const signups: string[] = [];
  page.on("request", (r) => r.url().includes("/auth/v1/signup") && signups.push(r.url()));
  await page.locator("#msg-text").fill("Hopp");
  await page.locator("#msg-text").press("Enter");
  await page.locator("#board-guest .guest-name").fill("Mara");
  await page.locator("#board-guest .guest-name").press("Enter");
  await expect(page.locator("#board-guest .name-err")).toHaveText("Speichern hat nicht geklappt. Bitte nochmal versuchen.", { timeout: 40_000 });
  expect(signups).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("sb-127-auth-token")!).user.id)).toBe(ME);
});

test("supabase-js lädt beim Öffnen nicht: die Seite sagt es und startet von selbst, sobald wieder Netz da ist", async ({ page }) => {
  // 10 minutes after the start in the race file, before the page knows the race row.
  await page.clock.install({ time: new Date("2027-03-14T07:40:00Z") });
  await fakeProject(page);
  let tries = 0;
  let down = true;
  await page.route("**/_astro/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes("rest/v1")) return route.fulfill({ response, body });
    tries++;
    return down ? route.abort("internetdisconnected") : route.fulfill({ response, body });
  });
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#mine-view")).toHaveText("Spots laden.");
  await expect.poll(() => tries).toBe(1);
  await page.clock.runFor(2000);
  await expect.poll(() => tries).toBe(2);
  await page.clock.runFor(5000);
  await expect(page.locator("#mine-view")).toContainText(UNREACHABLE);
  await expect(page.locator("#board")).toContainText(UNREACHABLE);
  expect(tries).toBe(3);
  await page.clock.runFor(1000);
  await expect(page.locator("#status-phase")).toHaveText("Keine Daten");

  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => tries).toBe(4);
  await page.clock.runFor(5000);
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben");
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.");
  await expect(page.locator("#mine-view")).not.toContainText("nicht erreichbar");
});

test("Ohne Kanal ist der eigene Spot gleich nach dem Löschen weg", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME);
  project.tables.spots = [project.spot(1, "Mein Platz", 15, ME), project.spot(2, "Anna und Ben", 30)];
  await project.blockSockets();
  await page.goto(`/${SLUG}`);
  const names = page.locator("#spot-list .name");
  await expect(names).toHaveText(["Mein Platz", "Anna und Ben"], { timeout: 10_000 });
  await page.getByRole("button", { name: "Spot Mein Platz löschen" }).click();
  await expect(names).toHaveText(["Anna und Ben"], { timeout: 3000 });
});
