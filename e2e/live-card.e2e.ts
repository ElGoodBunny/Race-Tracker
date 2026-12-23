// Status card and spots use the telemetry of the 3D view (docs/decisions/2026-12-22-live-kachel-spots.md).
// Unlike the __live hooks the rows come through supabase-js here, from a faked project (fake-project.ts).
// So the shared connection of card, spots and view is checked too.
import { expect, test } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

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
  project.close(topic);
  await expect(page.locator("#board")).toContainText("Die Nachrichten sind gerade nicht erreichbar.");
  await expect(page.locator("#board")).toContainText("Noch ruhig hier.", { timeout: 20_000 });
  expect(joins()).toBe(2);
});
