// List "Als Nächstes" in the panel of /dev/live (docs/tasks/012-claude-als-naechstes-panel.md).
// Jumps to a km by script and reads the list as a viewer sees it. "Passed" comes from the page's SpotTracker.
import { expect, test, type Page } from "@playwright/test";

async function seekKm(page: Page, km: number) {
  await page.evaluate((km) => {
    const L = (window as any).__live;
    L.pause();
    let lo = 0;
    let hi = L.source.duration;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (L.source.sampleAt(mid).km < km) lo = mid;
      else hi = mid;
    }
    L.seek(hi);
  }, km);
}

const rows = (page: Page) => page.locator("#hud-next li");

test("Als Nächstes: nächster Spot oben, passierte fehlen, nach dem Rücksprung wieder da", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/live?race=barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);

  await seekKm(page, 12);
  await expect(rows(page).first()).toContainText("Sagrada Família");
  await expect(rows(page).first()).toContainText("1,9 km");
  await expect(rows(page).first()).toContainText(/in \d+ min/);
  await expect(rows(page)).toHaveCount(3);

  await seekKm(page, 14);
  await expect(rows(page).first()).toContainText("Port Vell");
  await expect(page.locator("#hud-next")).not.toContainText("Sagrada Família");

  await seekKm(page, 31);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toHaveText("Alle Spots passiert");

  await seekKm(page, 12);
  await expect(rows(page).first()).toContainText("Sagrada Família");
});

test("Konfetti: nur beim echten Passieren, nicht für Spots, die ein Sprung überspringt", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/live?race=barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);
  await seekKm(page, 12);
  // What the figures get to see in every frame: spots with the event that lets the confetti go.
  await page.evaluate(() => {
    const w = window as any;
    w.__passed = [];
    w.__drawn = 0;
    w.__live.view.add({ frame: (f: any) => (w.__drawn++, w.__passed.push(...f.spots.filter((s: any) => s.passedNow).map((s: any) => s.name))), dispose() {} });
  });
  const passed = async () => {
    const from = await page.evaluate(() => (window as any).__drawn as number);
    await page.waitForFunction((n) => (window as any).__drawn > n + 3, from);
    return page.evaluate(() => (window as any).__passed as string[]);
  };
  await seekKm(page, 31);
  expect(await passed()).toEqual([]);
  await expect(rows(page).first()).toHaveText("Alle Spots passiert");

  await seekKm(page, 13.88);
  await page.evaluate(() => (window as any).__live.play());
  await expect(rows(page).first()).toContainText("Port Vell", { timeout: 20_000 });
  expect(await passed()).toEqual(["Sagrada Família"]);
});

test("Weniger Bewegung: ein neuer Spot erscheint, auch wenn sonst alles steht, gleiche Spots zeichnen nichts neu", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dev/live?race=barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);
  await seekKm(page, 12);
  await page.evaluate(() => {
    const w = window as any;
    w.__drawn = 0;
    w.__live.view.add({ frame: (f: any) => (w.__drawn++, (w.__names = f.spots.map((s: any) => s.name))), dispose() {} });
  });
  /** Frames drawn within half a second. The page hands over new spot objects in every one of them. */
  const drawn = async () => {
    const from = await page.evaluate(() => (window as any).__drawn as number);
    await page.waitForTimeout(500);
    return (await page.evaluate(() => (window as any).__drawn as number)) - from;
  };
  await expect.poll(drawn, { timeout: 20_000 }).toBe(0);

  const spots = [{ id: "a", name: "Anna", km: 12.1 }];
  await page.evaluate((s) => (window as any).__live.setSpots(s), spots);
  await expect.poll(() => page.evaluate(() => (window as any).__names)).toEqual(["Anna"]);
  await expect.poll(drawn).toBe(0);
  await page.evaluate((s) => (window as any).__live.setSpots(s), structuredClone(spots));
  expect(await drawn()).toBe(0);
  await page.evaluate((s) => (window as any).__live.setSpots(s), [{ ...spots[0], name: "Anna und Ben" }]);
  await expect.poll(() => page.evaluate(() => (window as any).__names)).toEqual(["Anna und Ben"]);
});
