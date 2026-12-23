// Usage: node scripts/fetch-osm.ts <race-slug> [corridorMeters=600] [--offline]
// Downloads buildings, parks, water, trees and coastline along the course from the Overpass API and writes
// public/data/<slug>/scene.json (packed, see PackedScene in src/lib/osm.ts) and trees.json for the 3D view.
// Run once per race, commit the result.
// The cache is under OSM_CACHE, else .cache/osm. --offline never asks Overpass: what is not in the cache is missing.
// Data © OpenStreetMap contributors, ODbL. Be nice to the public Overpass servers: one run, not a loop.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dedupeElements, landmarkOsm, osmToScene, packScene, routeBounds } from "../src/lib/osm.ts";
import { fetchPart, loadOsmParts } from "./lib/osm-fetch.ts";

const args = process.argv.slice(2);
const offline = args.includes("--offline");
const [slug, corridorArg] = args.filter((a) => a !== "--offline");
if (!slug) {
  console.error("Usage: node scripts/fetch-osm.ts <race-slug> [corridorMeters] [--offline]");
  process.exit(1);
}
const corridor = Number(corridorArg ?? 600);
const race = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8"));
const bounds = routeBounds(race.course.route, corridor);

const cached = async (label: string): Promise<never> => {
  throw new Error(`${label}: not in the cache`);
};
const result = await loadOsmParts(bounds, `${process.env.OSM_CACHE || ".cache/osm"}/${slug}`, offline ? cached : fetchPart);
const list = (keys: string[]) => (keys.length ? keys.join(", ") : "-");
console.log(`\nfrom cache: ${list(result.fromCache)}`);
console.log(`fetched:    ${list(result.fetched)}`);
console.log(`missing:    ${list(result.missing)}`);
if (result.missing.length) {
  console.error("Not all parts loaded, scene.json not written. Run again later, cached parts are kept.");
  process.exit(1);
}
const elements = dedupeElements(result.elements);
console.log(`${result.elements.length} elements, ${result.elements.length - elements.length} duplicates removed`);

const warnings: string[] = [];
const scene = osmToScene(elements, race.course.route, corridor, (msg) => warnings.push(msg), landmarkOsm(race.course.features?.landmark3d));
for (const w of warnings) console.warn(`  ${w}`);
mkdirSync(`public/data/${slug}`, { recursive: true });
const packed = packScene(scene);
const out = `public/data/${slug}/scene.json`;
writeFileSync(out, JSON.stringify(packed.scene));
writeFileSync(`public/data/${slug}/trees.json`, JSON.stringify(packed.trees));
const kb = Math.round(JSON.stringify(packed.scene).length / 1024);
const holes = (items: { holes?: number[][] }[]) => items.reduce((n, i) => n + (i.holes?.length ?? 0), 0);
console.log(`${scene.buildings.length} buildings (${holes(scene.buildings)} courtyards), ${scene.parks.length} parks, ${scene.water.length} water (${holes(scene.water)} islands), ${scene.trees.length / 2} trees -> ${out} (${kb} kB)`);
