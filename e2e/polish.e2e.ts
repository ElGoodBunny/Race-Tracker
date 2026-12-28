// The five fixes of docs/decisions/2026-12-28-designmaengel.md.
import { expect, test } from "@playwright/test";

for (const width of [768, 1440, 1920]) {
  test(`Startseite ${width}: Fußzeile unten, Karten gleich hoch, Strecke in jeder Karte`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const foot = (await page.locator("footer").boundingBox())!;
    expect(Math.round(foot.y + foot.height)).toBe(1000);
    const cards = page.locator(".races .card");
    const heights = await cards.evaluateAll((all) => all.map((n) => Math.round(n.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
    await expect(page.locator(".races .course path")).toHaveCount(await cards.count());
  });
}

test("Rennseite: Pause ist kein gewählter Zustand, Regler groß genug, Puls nie über dem Höchstwert", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/barcelona-2027");
  await page.locator("#stage").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 200 });
  await expect(page.locator("#play")).not.toHaveAttribute("aria-pressed");
  await expect(page.locator('.clock [aria-pressed="true"]')).toHaveCount(1);
  for (const id of ["#scrub", "#spot-km"]) expect((await page.locator(id).evaluate((n) => getComputedStyle(n).height))).toBe("44px");

  // The coloured part of the track follows the value.
  await page.locator("#scrub").fill("21");
  expect(await page.locator("#scrub").evaluate((n: HTMLInputElement) => Number(n.style.getPropertyValue("--fill")))).toBeCloseTo(21 / 42.2, 1);

  // The pulse climbs in the first minutes, that is where it was ahead of its maximum.
  await page.locator("#scrub").fill("0");
  await page.locator('[data-speed="60"]').click();
  const pairs = await page.evaluate(async () => {
    const out: [number, number][] = [];
    const num = (id: string) => Number(document.getElementById(id)!.textContent!.match(/(\d+)(?: bpm)?$/)?.[1]);
    for (let i = 0; i < 40; i++) {
      out.push([num("hud-hr"), num("hud-hr-stats")]);
      await new Promise((r) => setTimeout(r, 100));
    }
    return out.filter(([now, max]) => now && max);
  });
  expect(pairs.length).toBeGreaterThan(5);
  for (const [now, max] of pairs) expect(max).toBeGreaterThanOrEqual(now);
});
