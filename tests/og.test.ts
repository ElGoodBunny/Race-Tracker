// Every race has a link preview image (docs/tasks/055-claude-og-bild.md). Without the file the race page leaves
// og:image out, so a missing image would go unnoticed. Regenerate with: node scripts/og-images.ts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Own budget so previews load quickly in chats. Not a verified limit of any messenger.
const MAX_BYTES = 300 * 1024;
const slugs = readdirSync("src/content/races")
  .filter((f) => f.endsWith(".json"))
  .map((f) => (JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string }).slug);

describe("Vorschaubild pro Rennen", () => {
  it.each(slugs)("%s: public/og/<slug>.png, 1200 x 630 PNG", (slug) => {
    const file = `public/og/${slug}.png`;
    expect(existsSync(file), `${file} fehlt, node scripts/og-images.ts`).toBe(true);
    const png = readFileSync(file);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    // IHDR is the first chunk: width and height as big endian at byte 16 and 20.
    expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(MAX_BYTES);
  });
});
