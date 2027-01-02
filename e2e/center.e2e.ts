// "Zentrieren" on the phone (Dima, 22.12.: did nothing on his iPhone): it always goes to the runner, also from the
// overview, and it sits on the map, so the button and the runner are in view together.
import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: true });

test("barcelona-2027: Zentrieren führt aus Folgen und Übersicht zum Läufer", async ({ page }) => {
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView());
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000 });
  const follow = page.locator('#controls [data-mode="follow"]');
  // The opening ends in the follow mode.
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => {
    const w = window as any;
    w.__live.pause();
    w.__live.view.add({ frame: (f: any) => (w.__pose = { x: f.pose.x, y: f.pose.y, dist: f.pose.dist }), dispose() {} });
  });
  type Spot = { x: number; y: number; dist: number };
  const pose = () => page.evaluate(() => (window as any).__pose as Spot);
  const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
  await page.waitForTimeout(1500);
  const home = await pose();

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
    // Back where the camera was before, once the flight has ended.
    await expect.poll(async () => { const p = await pose(); return gap(p, home) + Math.abs(p.dist - home.dist); }).toBeLessThan(1);
    await expect(page.locator(".label-runner")).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  };

  await drag();
  // The page is scrolled here. The map used to jump by the scroll offset as soon as a finger took it (135 m and more).
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(500);
  expect(gap(await pose(), home)).toBeLessThan(40);
  await atRunner();
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await atRunner();
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await drag();
  await atRunner();
});

for (const [how, act] of [
  ["gezogen", async (page: Page) => {
    // Pointer events in the page: CDP touch on a slow runner can take longer than the 1.5 s overview.
    await page.evaluate(() => {
      const canvas = document.getElementById("view")!;
      const send = (type: string, x: number, y: number, buttons: number) =>
        canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: 0, buttons }));
      send("pointerdown", 150, 280, 1);
      for (let i = 1; i <= 4; i++) send("pointermove", 150 + 12 * i, 280 + 8 * i, 1);
      send("pointerup", 198, 312, 0);
    });
  }],
  ["die Übersicht gewählt", (page: Page) => page.locator('#controls [data-mode="overview"]').dispatchEvent("click")],
] as const) {
  test(`Startflug: wer vorher ${how} hat, behält die Kamera`, async ({ page }) => {
    await page.goto("/barcelona-2027");
    await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
    await page.evaluate(() => document.getElementById("stage")!.scrollIntoView());
    await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 50 });
    const view = () => page.evaluate(() => ({ mode: (window as any).__live.view.mode, free: (window as any).__live.view.free }));
    // Still the overview of the opening, the flight to the runner starts 1.5 s after it.
    expect(await view()).toEqual({ mode: "overview", free: false });
    await act(page);
    const taken = { mode: "overview", free: how === "gezogen" };
    await expect.poll(view).toEqual(taken);
    await page.waitForTimeout(2500);
    expect(await view()).toEqual(taken);
  });
}
