// Course coloured by pulse or pace in the section "Zwischenzeiten" (docs/tasks/080-claude-ergebnis-ansicht.md).
// All numbers come from public/data/hamburg-2026/replay.json, the same as in tests/result.test.ts.
import { expect, test, type Page } from "@playwright/test";

const HR_LEGEND = ["unter 170", "170 bis 171", "172 bis 173", "174", "ab 175"];
const PACE_LEGEND = ["ab 5:10", "5:07 bis 5:09", "5:02 bis 5:06", "4:57 bis 5:01", "unter 4:57"];
// --heat-1 and --heat-5 in src/styles/tokens.css.
const LIGHT = { low: "rgb(91, 138, 254)", high: "rgb(5, 25, 113)" };
const DARK = { low: "rgb(82, 104, 165)", high: "rgb(153, 182, 255)" };

const card = (page: Page) => page.locator("#ergebnis [data-result]");
/** Stretch of the course by km number, the first one is km 1. */
const seg = (page: Page, km: number) => card(page).locator(".seg").nth(km - 1);
const legend = (page: Page) => card(page).locator("[data-legend] li:visible");
/** The table above the map, as in tests/result.test.ts: point, time, clock, pace on the stretch, source. */
const SPLITS = [
  ["5 km", "25:03", "10:10", "5:01", "gemessen"],
  ["10 km", "50:05", "10:35", "5:00", "gemessen"],
  ["15 km", "1:14:59", "10:59", "4:59", "gemessen"],
  ["Wende", "1:25:24", "11:10", "5:12", "gemessen"],
  ["20 km", "1:41:16", "11:26", "5:17", "gemessen"],
  ["Ziel", "1:47:05", "11:32", "5:18", "Ergebnis"],
];
const splits = (page: Page) => page.locator("#split-body tr").evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent!.trim())));
const theme = (page: Page, t: "light" | "dark") => page.evaluate((v) => (document.documentElement.dataset.theme = v), t);

test("hamburg-2026: Strecke nach Puls, dann nach Pace, hell und dunkel", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/hamburg-2026");
  await theme(page, "light");
  await expect(card(page)).toHaveCount(1);
  await expect(card(page).locator(".seg")).toHaveCount(21);

  await expect(seg(page, 13)).toHaveAttribute("data-hr", "4");
  await expect(seg(page, 13)).toHaveCSS("stroke", LIGHT.high);
  await expect(seg(page, 1)).toHaveAttribute("data-hr", "0");
  await expect(seg(page, 1)).toHaveCSS("stroke", LIGHT.low);
  await expect(seg(page, 13).locator("title")).toHaveText("km 13: 4:57 /km, 175 bpm");
  await expect(card(page).locator("h3:visible")).toHaveText("Die Strecke nach Puls");
  await expect(legend(page)).toHaveText(HR_LEGEND);
  await expect(card(page).locator("[data-summary]:visible")).toHaveText("Im Schnitt 170 bpm. Am höchsten lag der Puls auf km 21, dort im Mittel bei 181 bpm.");
  // The swatch in the legend has the colour of the line.
  await expect(legend(page).last().locator(".sw")).toHaveCSS("background-color", LIGHT.high);

  await theme(page, "dark");
  await expect(seg(page, 13)).toHaveCSS("stroke", DARK.high);
  await expect(seg(page, 1)).toHaveCSS("stroke", DARK.low);
  await theme(page, "light");

  const pulse = card(page).getByRole("button", { name: "Puls" });
  const pace = card(page).getByRole("button", { name: "Pace" });
  await expect(pulse).toHaveAttribute("aria-pressed", "true");
  await pace.click();
  await expect(pace).toHaveAttribute("aria-pressed", "true");
  await expect(pulse).toHaveAttribute("aria-pressed", "false");
  await expect(card(page).locator("h3:visible")).toHaveText("Die Strecke nach Pace");
  await expect(seg(page, 6)).toHaveCSS("stroke", LIGHT.high);
  await expect(seg(page, 20)).toHaveCSS("stroke", LIGHT.low);
  await expect(legend(page)).toHaveText(PACE_LEGEND);
  await expect(card(page).locator("[data-summary]:visible")).toHaveText("Am schnellsten war km 6 mit 4:48 /km, am langsamsten km 20 mit 5:27 /km.");

  // By keyboard: from Pace back to Puls, with a visible focus ring.
  await page.keyboard.press("Shift+Tab");
  await expect(pulse).toBeFocused();
  await expect(pulse).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(pulse).toHaveAttribute("aria-pressed", "true");
  await expect(card(page).locator("h3:visible")).toHaveText("Die Strecke nach Puls");
});

test("hamburg-2026: Tabelle mit denselben Werten", async ({ page }) => {
  await page.goto("/hamburg-2026");
  const rows = card(page).locator("tbody tr");
  await expect(rows).toHaveCount(21);
  await expect(rows.nth(12)).toBeHidden();
  await card(page).locator("summary").click();
  await expect(rows.nth(12)).toBeVisible();
  await expect(rows.nth(12).locator("th, td")).toHaveText(["13", "4:57", "175"]);
});

test("hamburg-2026: Zwischenzeiten kommen aus derselben Aufzeichnung wie die Karte", async ({ page }) => {
  const loaded: string[] = [];
  page.on("request", (r) => loaded.push(r.url()));
  // So low that the 3D view stays out of sight, it loads the recording for itself (e2e/race-page.e2e.ts).
  await page.setViewportSize({ width: 1280, height: 240 });
  await page.goto("/hamburg-2026");
  // The script draws the table again every 15 s, wait for that instead of the rows from the build.
  await page.evaluate(() => document.querySelector("#split-body tr")!.setAttribute("data-old", ""));
  await expect(page.locator("#split-body tr[data-old]")).toHaveCount(0, { timeout: 20_000 });
  expect(await splits(page)).toEqual(SPLITS);
  expect(loaded.filter((u) => u.includes("replay.json"))).toEqual([]);
  // The last stretch is km 21 on the map.
  await expect(seg(page, 21).locator("title")).toContainText(`${SPLITS[5][3]} /km`);
});

test("barcelona-2027: keine Hamburger Daten als Ergebnis", async ({ page }) => {
  await page.goto("/barcelona-2027");
  await expect(page.locator("#ergebnis")).toHaveCount(1);
  await expect(page.locator("[data-result]")).toHaveCount(0);
  // Not ".seg" alone: the button groups below the 3D view have the same class.
  await expect(page.locator("path.seg, #ergebnis .seg")).toHaveCount(0);
  await expect(page.locator("#split-body")).not.toContainText("gemessen");
});

test("hamburg-2026: auf dem Handy lesbar und nichts ragt heraus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hamburg-2026");
  await card(page).scrollIntoViewIfNeeded();
  await expect(card(page).locator(".km-mark")).toHaveCount(4);
  await expect.poll(() => card(page).locator("svg.course").evaluate((e: SVGSVGElement) => Number(e.style.getPropertyValue("--k")))).toBeGreaterThan(1);
  // Font size on screen: the size in map units times the scale of the drawing.
  const px = await card(page).locator(".km-mark text").evaluateAll((els) => (els as SVGTextElement[]).map((e) => parseFloat(getComputedStyle(e).fontSize) * e.getScreenCTM()!.a));
  for (const p of px) expect(p).toBeGreaterThanOrEqual(10);
  await expect(seg(page, 1)).toHaveCSS("stroke-width", "6px");
  await expect(seg(page, 1)).toHaveCSS("vector-effect", "non-scaling-stroke");
  for (const b of await card(page).getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("hamburg-2026: Beschriftung liegt in der Karte und nicht auf den km-Marken", async ({ page }) => {
  await page.goto("/hamburg-2026");
  for (const width of [1280, 1010, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // The marks follow the width in a ResizeObserver.
    await expect
      .poll(() => card(page).locator("svg.course").evaluate((e: SVGSVGElement) => Math.abs(Number(e.style.getPropertyValue("--k")) - Math.max(1, (1000 / e.clientWidth) * 0.95))))
      .toBeLessThan(0.01);
    const wrong = await card(page).locator("svg.course").evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      const names = [...svg.querySelectorAll<SVGTextElement>(".name")].filter((e) => getComputedStyle(e).display !== "none");
      const discs = [...svg.querySelectorAll(".km-mark circle")].map((e) => e.getBoundingClientRect());
      return names.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const cut = r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom;
        // The box of a text has about 3 px of air above the capitals.
        const covered = discs.some((d) => r.left < d.right && d.left < r.right && r.top + 3 < d.bottom && d.top < r.bottom);
        return cut || covered ? [`${e.textContent}: ${cut ? "abgeschnitten" : "auf einer km-Marke"}`] : [];
      });
    });
    expect(wrong, `${width} px`).toEqual([]);
  }
});

test.describe("ohne JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("hamburg-2026: Strecke, Legende für Puls und Tabelle sind da", async ({ page }) => {
    await page.goto("/hamburg-2026");
    await expect(card(page).locator(".seg")).toHaveCount(21);
    await expect(legend(page)).toHaveText(HR_LEGEND);
    await expect(card(page).locator("tbody tr")).toHaveCount(21);
  });
  test("hamburg-2026: Zwischenzeiten stehen schon in der Seite", async ({ page }) => {
    await page.goto("/hamburg-2026");
    expect(await splits(page)).toEqual(SPLITS);
  });
});
