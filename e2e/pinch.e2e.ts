// Two-finger zoom while following (docs/tasks/014-claude-zoom-zwei-finger.md), with real touch events over CDP.
import { expect, test, type CDPSession, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

type Point = { x: number; y: number; id: number };

async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
}

/** Opens the page in follow mode and returns a free spot on the map (between HUD and sheet) and the follow distance. */
async function setUp(page: Page) {
  await page.goto("/dev/live?race=barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);
  await page.evaluate(() => {
    const L = (window as any).__live;
    L.pause();
    L.view.setMode("follow");
    const w = window as any;
    w.__dists = [];
    L.view.add({ frame: (f: any) => ((w.__dist = f.pose.dist), (w.__pose = f.pose), w.__dists.push(f.pose.dist)), dispose() {} });
    document.getElementById("view")!.scrollIntoView({ block: "start" });
  });
  await page.waitForTimeout(2500);
  const box = await page.evaluate(() => {
    const c = document.getElementById("view")!.getBoundingClientRect();
    const hud = document.getElementById("hud")!.getBoundingClientRect();
    return { x: c.left + c.width / 2, y: hud.bottom + 60 };
  });
  return box;
}

const state = (page: Page) => page.evaluate(() => ({ free: (window as any).__live.view.free as boolean, dist: (window as any).__dist as number, x: (window as any).__pose.x as number, y: (window as any).__pose.y as number }));

test("Zoom mit zwei Fingern: näher, Kamera bleibt beim Läufer", async ({ page }) => {
  const at = await setUp(page);
  const cdp = await page.context().newCDPSession(page);
  const before = await state(page);
  await page.evaluate(() => ((window as any).__dists = []));
  await touch(cdp, "touchStart", [{ x: at.x - 20, y: at.y, id: 1 }, { x: at.x + 20, y: at.y, id: 2 }]);
  for (let s = 1; s <= 10; s++) {
    await touch(cdp, "touchMove", [{ x: at.x - 20 - 6 * s, y: at.y, id: 1 }, { x: at.x + 20 + 6 * s, y: at.y, id: 2 }]);
    await page.waitForTimeout(16);
  }
  await touch(cdp, "touchEnd", []);
  await page.waitForTimeout(1500);
  const after = await state(page);
  // No jump: frame by frame the distance only shrinks, in small steps.
  const dists: number[] = await page.evaluate(() => (window as any).__dists);
  const steps = dists.slice(1).map((d, i) => d - dists[i]);
  const maxStep = Math.max(...steps.map((d) => -d));
  console.log(JSON.stringify({ before, after, frames: dists.length, maxStep }));
  expect(Math.max(...steps)).toBeLessThanOrEqual(1e-6);
  // From 230 m to 100 m the first frames shrink fastest, by about 6 % of the distance.
  expect(maxStep).toBeLessThan(18);
  expect(after.free).toBe(false);
  // Fingers spread to four times their distance: the camera goes as close as it may (FOLLOW_MIN_M).
  expect(after.dist).toBeLessThan(before.dist);
  expect(after.dist).toBeCloseTo(100, 0);
});

test("Ein Finger zieht seitlich: Kamera wird frei. Tippen: bleibt beim Läufer", async ({ page }) => {
  const at = await setUp(page);
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, "touchStart", [{ ...at, id: 1 }]);
  await touch(cdp, "touchEnd", []);
  await page.waitForTimeout(300);
  expect((await state(page)).free).toBe(false);

  await touch(cdp, "touchStart", [{ ...at, id: 1 }]);
  // Past DRAG_PX the camera is handed over, the rest of the move pans the map. Up and down scrolls the page (scroll.e2e.ts).
  await touch(cdp, "touchMove", [{ x: at.x - 10, y: at.y, id: 1 }]);
  await page.waitForTimeout(100);
  const grabbed = await state(page);
  for (let s = 1; s <= 8; s++) await touch(cdp, "touchMove", [{ x: at.x - 10, y: at.y + 10 * s, id: 1 }]);
  await touch(cdp, "touchEnd", []);
  await page.waitForTimeout(600);
  const after = await state(page);
  console.log(JSON.stringify({ grabbed, after }));
  expect(grabbed.free).toBe(true);
  expect(Math.hypot(after.x - grabbed.x, after.y - grabbed.y)).toBeGreaterThan(5);
});

test("Nach dem Ziehen zoomt ein zweiter Finger die freie Kamera", async ({ page }) => {
  const at = await setUp(page);
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, "touchStart", [{ ...at, id: 1 }]);
  for (let s = 1; s <= 4; s++) await touch(cdp, "touchMove", [{ x: at.x + 5 * s, y: at.y, id: 1 }]);
  const one = { x: at.x + 20, y: at.y, id: 1 };
  expect((await state(page)).free).toBe(true);
  const before = await state(page);
  await touch(cdp, "touchStart", [one, { x: at.x + 60, y: at.y, id: 2 }]);
  for (let s = 1; s <= 10; s++) await touch(cdp, "touchMove", [{ x: at.x + 20 - 6 * s, y: at.y, id: 1 }, { x: at.x + 60 + 6 * s, y: at.y, id: 2 }]);
  await touch(cdp, "touchEnd", []);
  await page.waitForTimeout(800);
  const after = await state(page);
  console.log(JSON.stringify({ before, after }));
  expect(after.free).toBe(true);
  expect(after.dist).toBeLessThan(before.dist * 0.9);
});

test("Ganz herausgezoomt und weit gezogen: die Karte bleibt im Bild", async ({ page }) => {
  const at = await setUp(page);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    await touch(cdp, "touchStart", [{ ...at, id: 1 }]);
    for (let s = 1; s <= 8; s++) await touch(cdp, "touchMove", [{ x: at.x + (dx * s) / 8, y: at.y + (dy * s) / 8, id: 1 }]);
    await touch(cdp, "touchEnd", []);
    await page.waitForTimeout(200);
  };
  await swipe(40, 0);
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => (window as any).__live.view.zoom(1.6));
    await page.waitForTimeout(600);
  }
  const far = await page.evaluate(() => (window as any).__pose);
  for (let i = 0; i < 8; i++) await swipe(-170, 150);
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => (window as any).__pose);
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await page.waitForTimeout(2000);
  const overview = await page.evaluate(() => (window as any).__pose);
  console.log(JSON.stringify({ far, after, overview }));
  expect(far.dist).toBeLessThan(overview.dist * 1.3);
  expect(far.tilt).toBeGreaterThan(overview.tilt - 0.02);
  // Without the limit the swipes end tens of km away. The course is about 9 km across.
  expect(Math.hypot(after.x - overview.x, after.y - overview.y)).toBeLessThan(8000);
});
