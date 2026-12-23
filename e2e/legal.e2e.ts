// Impressum and Datenschutz are linked from every page (docs/decisions/2026-12-22-rechtliches.md).
import { expect, test } from "@playwright/test";

for (const path of ["/", "/hamburg-2026", "/barcelona-2027", "/impressum", "/datenschutz"]) {
  test(`Impressum und Datenschutz im Footer: ${path}`, async ({ page }) => {
    await page.goto(path);
    for (const name of ["Impressum", "Datenschutz"]) {
      const link = page.locator("footer").getByRole("link", { name });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", `/${name.toLowerCase()}`);
    }
  });
}
