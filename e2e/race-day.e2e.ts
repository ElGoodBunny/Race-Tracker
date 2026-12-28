// What the page shows first on race day and after it (docs/decisions/2026-12-24-taste-engine.md).
import { expect, test } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

test("Handy am Renntag: Position und nächster Spot im ersten Bildschirm, der eigene Spot geht vor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const project = await fakeProject(page);
  const me = "00000000-0000-4000-9000-000000000001";
  await project.signIn(me);
  project.tables.spots = [project.spot(1, "Anna", 16.5)];
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#next-who")).toHaveText("Anna", { timeout: 20_000 });
  await expect(page.locator("#hero-cta")).toBeHidden();
  const next = (await page.locator("#status-next").boundingBox())!;
  expect(next.y + next.height).toBeLessThan(664);

  project.change("spots", "INSERT", project.spot(2, "Mein Platz", 30, me));
  await expect(page.locator("#next-who")).toHaveText("Bei dir");
  await expect(page.locator("#next-where")).toHaveText("km 30,0");
  await expect(page.locator("#status-marks i")).toHaveCount(2);
  await expect(page.locator("#status-marks i.mine")).toHaveCount(1);
});

test("Im Ziel: Ergebnis statt Frage, kein Formular für Spots, nichts ragt über den Rand", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const project = await fakeProject(page);
  project.tables.races = [{ ...project.tables.races[0], finished_at: project.iso(3500) }];
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#status-h")).toHaveText("Dimas Ergebnis", { timeout: 20_000 });
  await expect(page.locator("#status-next")).toBeHidden();
  await expect(page.locator("#spot-form")).toBeHidden();
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("Vor dem Rennen: der Probelauf gibt sich nicht als Messung aus", async ({ page }) => {
  const project = await fakeProject(page);
  project.tables.races = [{ ...project.tables.races[0], actual_start: null, planned_start: "2099-03-14T07:30:00Z" }];
  project.tables.telemetry = [];
  await page.goto(`/${SLUG}`);
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
  await expect(page.locator("#hud-place")).not.toContainText("läuft");
  await expect(page.locator("#hud-quality-text")).toHaveText("Probelauf");
  await expect(page.locator("#hud-dot")).toBeHidden();
  await expect(page.locator("#spot-form")).toBeVisible();
});

test("Ich sehe Dima gerade: nur für die Crew mit eigenem Spot in der Nähe, Gäste sehen den Knopf nicht", async ({ page, browser }) => {
  const me = "00000000-0000-4000-9000-000000000001";
  const open = async (p: typeof page, user: Record<string, unknown>, crew: boolean) => {
    const project = await fakeProject(p);
    await project.signIn(me, user);
    project.functions.is_crew = crew;
    project.tables.profiles = [{ id: me, display_name: "Anna" }];
    project.tables.spots = [project.spot(1, "Weit weg", 30, me)];
    await p.goto(`/${SLUG}`);
    await expect(p.locator("#next-who")).toHaveText("Bei dir", { timeout: 20_000 });
    return project;
  };
  const crew = await open(page, { is_anonymous: false, email: "crew@example.org" }, true);
  await expect(page.locator("#who")).toContainText("Crew");
  await expect(page.locator("#seen-btn")).toBeHidden();
  crew.change("spots", "INSERT", crew.spot(2, "Hier", 13, me));
  await expect(page.locator("#seen-btn")).toBeVisible();

  for (const user of [{ is_anonymous: true }, { is_anonymous: false, email: "gast@example.org" }]) {
    const other = await browser.newPage();
    const guest = await open(other, user, false);
    guest.change("spots", "INSERT", guest.spot(2, "Hier", 13, me));
    await expect(other.locator("#next-where")).toHaveText("km 13,0");
    await expect(other.locator("#seen-btn")).toBeHidden();
    await other.close();
  }
});
