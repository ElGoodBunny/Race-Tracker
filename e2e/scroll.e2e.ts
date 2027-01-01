// One finger on the 3D map (Dima, 01.01.2027: "scrollen kann gerne erlaubt werden",
// docs/decisions/2027-01-01-scrollen-auf-der-karte.md): up and down scrolls the page and leaves the camera alone,
// sideways moves the map and the page stands still. Real touch events over CDP, so Chrome itself decides about the scroll.
import { expect, test, type CDPSession, type Page } from "@playwright/test";

test.use({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: true });

type Point = { x: number; y: number };
/** Free spot on the map between HUD and sheet, once the stage is scrolled to the top. */
const AT = { x: 150, y: 330 };

async function swipe(page: Page, cdp: CDPSession, path: Point[], second?: Point[]) {
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, path[0]), "Finger setzt auf der Karte an").toBe("view");
  const points = (i: number) => [{ ...path[i], id: 1 }, ...(second ? [{ ...second[i], id: 2 }] : [])];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(0) });
  for (let i = 1; i < path.length; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(i) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // Until the fling of the page and the damping of the free camera are over. The damping counts frames, without a
  // graphics card there are few of them per second.
  let last = "";
  await expect.poll(async () => {
    const now = await page.evaluate(() => {
      const { x, y, dist } = (window as any).__pose;
      return [scrollY, x, y, dist].map((v) => v.toFixed(1)).join(" ");
    });
    const same = now === last;
    last = now;
    return same;
  }, { intervals: [400], timeout: 15_000 }).toBe(true);
}

/** From AT by (dx, dy) in even steps, after the points in `via`. */
const line = (dx: number, dy: number, from: Point = AT, steps = 10) =>
  Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }));

async function open(page: Page) {
  await page.goto("/barcelona-2027");
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView());
  await page.waitForFunction(() => document.getElementById("stage")?.dataset.ready === "true", null, { timeout: 30_000, polling: 50 });
  await page.evaluate(() => {
    const w = window as any;
    w.__live.pause();
    w.__live.view.add({ frame: (f: any) => (w.__pose = { ...f.pose }), dispose() {} });
    // What the page sees of a touchmove after the map: iOS needs it prevented to leave the page alone.
    w.__moves = [];
    document.addEventListener("touchmove", (e) => w.__moves.push(e.defaultPrevented), { passive: true });
  });
  return page.context().newCDPSession(page);
}

interface State { y: number; mode: string; free: boolean; pose: { x: number; y: number; dist: number }; moves: boolean[] }
const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    return { y: scrollY, mode: w.__live.view.mode, free: w.__live.view.free, pose: w.__pose, moves: w.__moves.splice(0) } as State;
  });
const gap = (a: State, b: State) => Math.hypot(a.pose.x - b.pose.x, a.pose.y - b.pose.y);
const center = (page: Page) => page.locator("#center");

/** After the opening flight: the camera follows the runner. */
async function settled(page: Page) {
  await expect(page.locator('#controls [data-mode="follow"]')).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(1500);
}

for (const mode of ["follow", "overview"] as const) {
  test(`${mode === "follow" ? "Folgen" : "Übersicht"}: hoch und runter scrollt die Seite, die Kamera bleibt`, async ({ page }) => {
    const cdp = await open(page);
    await settled(page);
    if (mode === "overview") {
      await page.evaluate(() => (window as any).__live.view.setMode("overview"));
      await page.waitForTimeout(1500);
    }
    const before = await state(page);
    await swipe(page, cdp, line(0, -200));
    const down = await state(page);
    expect(down.y - before.y, "Weg der Seite nach unten").toBeGreaterThan(150);
    expect(down).toMatchObject({ mode, free: false });
    expect(gap(before, down)).toBeLessThan(0.5);
    await expect(center(page)).not.toHaveClass(/\bon\b/);

    // Slanted like a thumb, still more down than sideways.
    await swipe(page, cdp, line(60, 150, { x: 120, y: 200 }));
    const up = await state(page);
    expect(down.y - up.y, "Weg der Seite nach oben").toBeGreaterThan(100);
    expect(up).toMatchObject({ mode, free: false });
    expect(gap(before, up)).toBeLessThan(0.5);
  });
}

test("Seitlich angesetzt: die Karte geht mit, auch weiter nach unten, und die Seite steht still", async ({ page }) => {
  const cdp = await open(page);
  await settled(page);
  const before = await state(page);
  const side = line(30, 0, AT, 3);
  await swipe(page, cdp, [...side, ...line(20, 150, side[3])]);
  const after = await state(page);
  expect(after.y).toBe(before.y);
  expect(after.free).toBe(true);
  expect(gap(before, after)).toBeGreaterThan(20);
  expect(after.moves.at(-1), "touchmove verhindert, sonst scrollt iOS mit").toBe(true);
  await expect(center(page)).toHaveClass(/\bon\b/);

  // The camera is free now: up and down still belongs to the page and does not move the map under it.
  await swipe(page, cdp, line(0, -200));
  const scrolled = await state(page);
  expect(scrolled.y - after.y).toBeGreaterThan(150);
  expect(gap(after, scrolled)).toBeLessThan(0.5);
  expect(scrolled.moves).not.toContain(true);
});

test("Übersicht: zwei Finger zoomen die Karte, die Seite steht still", async ({ page }) => {
  const cdp = await open(page);
  await settled(page);
  await page.evaluate(() => (window as any).__live.view.setMode("overview"));
  await page.waitForTimeout(1500);
  const before = await state(page);
  // Apart, and both up at the same time.
  await swipe(page, cdp, line(-60, -60), line(60, -60, { x: AT.x + 50, y: AT.y }));
  const after = await state(page);
  expect(after.y).toBe(before.y);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  expect(after.free).toBe(true);
  expect(after.pose.dist).toBeLessThan(before.pose.dist * 0.7);
  expect(after.moves).not.toContain(false);
});

test("Ein Finger, der die gleitende Seite anhält, ist kein Tippen auf die Karte", async ({ page }) => {
  const cdp = await open(page);
  await settled(page);
  // On the course under the runner, in the tilted view a tap there answers with a toast.
  const at = await page.evaluate(() => {
    const L = (window as any).__live;
    const p = L.track.at(L.source.sampleAt(L.clock.time(performance.now())).km);
    const [x, y] = L.view.screenOf(p.x, p.y);
    return { x, y };
  });
  await page.evaluate(() => {
    (window as any).__ups = 0;
    window.addEventListener("pointerup", () => (window as any).__ups++);
  });
  /** Ends once the page has handled the tap, after the view. */
  const tap = async (n: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForFunction((n) => (window as any).__ups === n, n);
  };
  const toast = page.locator("#toast");
  // The page glides, here a pixel to and fro, so the finger meets the same place.
  await page.evaluate(() => {
    const w = window as any;
    w.__glide = true;
    const step = (n: number) => w.__glide && (scrollBy(0, n), requestAnimationFrame(() => step(-n)));
    step(1);
  });
  await page.waitForTimeout(200);
  await tap(1);
  // Read once: a waiting check would pass as soon as the toast has gone again.
  expect(await toast.getAttribute("class")).not.toMatch(/\bon\b/);
  await page.evaluate(() => ((window as any).__glide = false));
  await page.waitForTimeout(600);
  await tap(2);
  await expect(toast).toHaveText("Zum Setzen in die Draufsicht wechseln.");
});

// iOS lets the page scroll along with "pan-y" although the finger started sideways (webkit.org/b/232545). Chrome does
// not, so here it may scroll in any direction and zoom: then only the prevented touchmove keeps the page still.
test("Wie auf dem iPhone: Ziehen und zwei Finger halten die Seite auch ohne touch-action an", async ({ page }) => {
  const cdp = await open(page);
  await settled(page);
  await page.evaluate(() => (document.getElementById("view")!.style.touchAction = "auto"));
  const before = await state(page);
  const side = line(30, 0, AT, 3);
  await swipe(page, cdp, [...side, ...line(20, 150, side[3])]);
  const dragged = await state(page);
  expect(dragged.y).toBe(before.y);
  expect(gap(before, dragged)).toBeGreaterThan(20);
  await swipe(page, cdp, line(-60, -60), line(60, -60, { x: AT.x + 50, y: AT.y }));
  const zoomed = await state(page);
  expect(zoomed.y).toBe(before.y);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  expect(zoomed.pose.dist).toBeLessThan(dragged.pose.dist * 0.7);
  await swipe(page, cdp, line(0, -200));
  expect((await state(page)).y).toBeGreaterThan(before.y + 150);
});

test("Wer beim Startflug über die Karte scrollt, landet trotzdem beim Läufer", async ({ page }) => {
  const cdp = await open(page);
  const before = await state(page);
  expect(before).toMatchObject({ mode: "overview", free: false });
  await swipe(page, cdp, line(0, -80));
  expect((await state(page)).y).toBeGreaterThan(before.y);
  await settled(page);
  expect(await state(page)).toMatchObject({ mode: "follow", free: false });
});
