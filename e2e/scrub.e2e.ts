// Winding the replay to a km with the slider under the 3D view, like on the phone.
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("Spulen: der Regler springt zum Abschnitt am Meer, im Rennen ist er weg", async ({ page }) => {
  await page.goto("/barcelona-2027");
  await page.locator("#live").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => (window as any).__live?.view);
  const scrub = page.locator("#scrub");
  await scrub.scrollIntoViewIfNeeded();
  const box = (await scrub.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.touchscreen.tap(box.x + box.width * 0.66, box.y + box.height / 2);
  await expect(page.locator("#scrub-km")).toHaveText(/^km 2[789],\d$/);
  await expect(page.locator("#hud-km")).toHaveText(/^2[789],\d$/);
  // The replay goes on from there and takes the slider with it.
  const before = Number(await scrub.inputValue());
  await page.locator('[data-speed="60"]').click();
  await expect.poll(async () => Number(await scrub.inputValue()), { timeout: 15_000 }).toBeGreaterThan(before);

  // During the race the page shows the runner, not a recording.
  await page.evaluate(() => (window as any).__live.telemetry(new Date(Date.now() - 600_000).toISOString(), []));
  await expect(scrub).toBeHidden();
});

test("Spulen direkt nach dem Öffnen: die Kamera fliegt trotzdem zum Läufer", async ({ page }) => {
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.locator("#scrub").evaluate((n) => n.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 50 });
  // As a finger on the slider does it. The opening still shows the overview. Direct evaluate: a locator can miss the 1.5 s.
  await page.evaluate(() => {
    const n = document.getElementById("scrub") as HTMLInputElement;
    n.value = "20";
    n.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(await page.evaluate(() => (window as any).__live.view.mode)).toBe("overview");
  await expect(page.locator('#controls [data-mode="follow"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#hud-km")).toHaveText(/^20,\d$/);
});
