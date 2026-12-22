// "Zentrieren" on the phone (Dima, 22.12.: did nothing on his iPhone): it always goes to the runner, also from the
// overview, and it sits on the map, so the button and the runner are in view together.
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: true });

test("barcelona-2027: Zentrieren führt aus Folgen und Übersicht zum Läufer", async ({ page }) => {
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView());
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
  const follow = page.locator('#controls [data-mode="follow"]');
  // The opening ends in the follow mode.
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => (window as any).__live.pause());

  const center = page.locator("#center");
  const inside = await center.evaluate((n) => {
    const r = n.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("#center") === n;
  });
  expect(inside, "Knopf ohne Scrollen auf der Karte antippbar").toBe(true);

  const cdp = await page.context().newCDPSession(page);
  const drag = async () => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 150, y: 280, id: 1 }] });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 150 + 12 * i, y: 280 + 8 * i, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    // Chrome swallows a tap a few ms after a swipe (it stops the fling), no finger is that quick.
    await page.waitForTimeout(400);
    await expect(center).toHaveClass(/\bon\b/);
  };
  const atRunner = async () => {
    const scrolled = await page.evaluate(() => scrollY);
    await center.tap();
    await expect(follow).toHaveAttribute("aria-pressed", "true");
    await expect(center).not.toHaveClass(/\bon\b/);
    // The runner's label is on screen once the flight has ended.
    await expect(page.locator(".label-runner")).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  };

  await drag();
  await atRunner();
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await atRunner();
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await drag();
  await atRunner();
});
