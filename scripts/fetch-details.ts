// Usage: node scripts/fetch-details.ts <race-slug> [corridorMeters=600] [--offline]
// Downloads streets, crossings, beaches, pitches, more green, building parts and palms along the course from the Overpass
// API and writes public/data/<slug>/details.json (src/lib/details.ts). Needs scene.json, so run fetch-osm.ts first, and
// again after every new scene.json: the building parts belong to exactly one version of it. scripts/add-race.ts does both.
// The cache is under OSM_CACHE, else .cache/osm. --offline never asks Overpass: what is not in the cache is missing.
// Data © OpenStreetMap contributors, ODbL. Be nice to the public Overpass servers: one run, not a loop.

import { readFileSync, writeFileSync } from "node:fs";
import { detailQueries, osmToDetails, packDetails } from "../src/lib/details.ts";
import { dedupeElements, routeBounds, unpackScene, type OverpassElement } from "../src/lib/osm.ts";
import { fetchPart, readCache, writeCache } from "./lib/osm-fetch.ts";

const args = process.argv.slice(2);
const offline = args.includes("--offline");
const [slug, corridorArg] = args.filter((a) => a !== "--offline");
if (!slug) {
  console.error("Usage: node scripts/fetch-details.ts <race-slug> [corridorMeters] [--offline]");
  process.exit(1);
}
const corridor = Number(corridorArg ?? 600);
const route = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8")).course.route;
const scene = unpackScene(JSON.parse(readFileSync(`public/data/${slug}/scene.json`, "utf8")));
const bounds = routeBounds(route, corridor);
const cache = `${process.env.OSM_CACHE || ".cache/osm"}/${slug}`;

const elements: OverpassElement[] = [];
const missing: string[] = [];
for (const { category, query } of detailQueries(bounds)) {
  const key = `details-${category}`;
  let part = readCache(cache, key, bounds);
  if (!part && offline) {
    missing.push(key);
    continue;
  }
  if (!part) {
    part = await fetchPart(key, query);
    writeCache(cache, key, bounds, part);
  }
  for (const el of part) elements.push(el);
}
if (missing.length) {
  console.log(`missing:    ${missing.join(", ")}`);
  console.error("Not all parts in the cache, details.json not written.");
  process.exit(1);
}
const details = osmToDetails(dedupeElements(elements), route, corridor, scene);
const out = `public/data/${slug}/details.json`;
const json = JSON.stringify(packDetails(details));
writeFileSync(out, json);
console.log(
  `${details.streets.length} streets, ${details.crossings.length / 4} crossings, ${details.sand.length} beaches, ${details.pitches.length} pitches, ` +
    `${details.green.length} green, ${details.blocks.length} building parts for ${details.replaced.length} buildings, ${details.palms.length / 2} palms -> ${out} (${Math.round(json.length / 1024)} kB)`,
);
