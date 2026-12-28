// Choice of the logo in the footer (docs/decisions/2026-12-28-logo.md).
import { expect, test, type Page } from "@playwright/test";

const icons = (page: Page) =>
  page.evaluate(() => ["icon", "apple-touch-icon", "manifest"].map((rel) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute("href")));
const tile = (page: Page) => page.locator(".nav .logo rect").evaluate((n) => getComputedStyle(n).fill);
const DEFAULT = ["/favicon.svg", "/apple-touch-icon.png", "/barcelona-2027/app.webmanifest"];

test("Logo wählen: Navigation, Tab und Home-Bildschirm, auch nach dem Neuladen und auf anderen Seiten", async ({ page }) => {
  await page.goto("/barcelona-2027");
  expect(await icons(page)).toEqual(DEFAULT);
  expect(await tile(page)).toBe("rgb(18, 56, 232)");
  await expect(page.getByRole("radio", { name: "Blau" })).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("logo"))).toBeNull();

  for (const [label, name, color] of [["Hell", "hell", "rgb(245, 245, 247)"], ["Schwarz", "schwarz", "rgb(29, 29, 31)"]]) {
    await page.locator(".logo-picker").getByText(label).click();
    const chosen = [`/favicon-${name}.svg`, `/apple-touch-icon-${name}.png`, `/barcelona-2027/app-${name}.webmanifest`];
    expect(await icons(page)).toEqual(chosen);
    await page.reload();
    expect(await icons(page)).toEqual(chosen);
    expect(await tile(page)).toBe(color);
    await expect(page.getByRole("radio", { name: label })).toBeChecked();
    for (const href of chosen) expect((await page.request.get(href)).status(), href).toBe(200);
    const manifest = await (await page.request.get(chosen[2])).json();
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([`/icon-512-${name}.png`, `/icon-512-${name}.png`]);
  }

  await page.goto("/");
  await expect(page.getByRole("radio", { name: "Schwarz" })).toBeChecked();
  // With the keyboard back to the default: nothing stays behind in the browser.
  await page.getByRole("radio", { name: "Schwarz" }).press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Blau" })).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("logo"))).toBeNull();
  await page.goto("/barcelona-2027");
  expect(await icons(page)).toEqual(DEFAULT);
});

test("Logo: ein fremder Wert im Speicher ändert nichts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("logo", "../x"));
  await page.goto("/barcelona-2027");
  expect(await icons(page)).toEqual(DEFAULT);
  await expect(page.getByRole("radio", { name: "Blau" })).toBeChecked();
});
