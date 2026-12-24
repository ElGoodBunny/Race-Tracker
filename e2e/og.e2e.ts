// Link preview on the built race pages (docs/tasks/055-claude-og-bild.md, docs/DESIGN.md "Metadaten").
// og:image points to the production host (site in astro.config.mjs), the same path must load from the build.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import config from "../astro.config.mjs";

const site = config.site!;
const slugs = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);

for (const slug of slugs) {
  test(`${slug}: Meta-Tags für die Vorschau beim Teilen`, async ({ page, request }) => {
    await page.goto(`/${slug}`);
    const meta = (key: string) => page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute("content");

    expect((await meta("og:title"))?.trim()).toBeTruthy();
    expect((await meta("og:description"))?.trim()).toBeTruthy();
    expect(await meta("og:image")).toBe(new URL(`/og/${slug}.png`, site).href);
    expect(await meta("og:image:width")).toBe("1200");
    expect(await meta("og:image:height")).toBe("630");
    expect(await meta("twitter:card")).toBe("summary_large_image");

    const img = await request.get(`/og/${slug}.png`);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");
  });
}
