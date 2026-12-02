import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// Limits from docs/ROADMAP.md, Phase 2 step 4b.
const SCENE_BUDGET_KB = 800;
const TREES_BUDGET_KB = 200;
const BYTES_PER_KB = 1024;
const DATA_ROOT = "public/data";
const RACES_ROOT = "src/content/races";

const sceneSlugs = readdirSync(DATA_ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(DATA_ROOT, entry.name, "scene.json")))
  .map((entry) => entry.name);

const raceSlugsWithData = readdirSync(RACES_ROOT)
  .filter((file) => file.endsWith(".json"))
  .map((file) => basename(file, ".json"))
  .filter((slug) => {
    const path = join(DATA_ROOT, slug);
    return existsSync(path) && statSync(path).isDirectory();
  });

const kB = (bytes: number) => (bytes / BYTES_PER_KB).toFixed(1);

function expectJsonFile(slug: string, file: string) {
  const path = join(DATA_ROOT, slug, file);
  expect(existsSync(path), `${slug}/${file}: Datei fehlt`).toBe(true);
  if (!existsSync(path)) return;

  const contents = readFileSync(path, "utf8");
  expect(() => JSON.parse(contents), `${slug}/${file}: ungültiges JSON`).not.toThrow();
}

describe("Szenendaten-Budgets", () => {
  for (const slug of sceneSlugs) {
    for (const [file, limitKb] of [["scene.json", SCENE_BUDGET_KB], ["trees.json", TREES_BUDGET_KB]] as const) {
      it(`${slug}/${file} bleibt im gzip-Budget`, () => {
        const path = join(DATA_ROOT, slug, file);
        expect(existsSync(path), `${slug}/${file}: Datei fehlt; Grenze ${limitKb} kB gzip`).toBe(true);
        if (!existsSync(path)) return;

        const compressedBytes = gzipSync(readFileSync(path)).byteLength;
        expect(
          compressedBytes,
          `${slug}/${file}: ${kB(compressedBytes)} kB gzip gemessen, Grenze ${limitKb} kB`,
        ).toBeLessThanOrEqual(limitKb * BYTES_PER_KB);
      });
    }
  }
});

describe("Szenendateien der Rennseiten", () => {
  for (const slug of raceSlugsWithData) {
    for (const file of ["scene.json", "trees.json"]) {
      it(`${slug}/${file} ist vorhanden und gültiges JSON`, () => expectJsonFile(slug, file));
    }
  }
});
