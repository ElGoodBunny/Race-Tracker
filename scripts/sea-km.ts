// Usage: node scripts/sea-km.ts <slug> [maxM]
// Prints the stretches of the course within maxM metres (default 300) of the OSM coastline, from the cache that
// scripts/fetch-osm.ts writes (.cache/osm/<slug>/coastline.json). Copy the result into "seaKm" of scripts/races/<slug>.json
// (docs/tasks/035-claude-meer-budget.md). Raw coastline ways, not the sea area of the scene: that one is closed along
// the edge of the load area, which is no coast.

import { readFileSync } from "node:fs";
import { kmNearLines, type CourseData, type LatLng } from "../src/lib/course.ts";

const [slug, max = "300"] = process.argv.slice(2);
if (!slug) {
  console.error("Usage: node scripts/sea-km.ts <slug> [maxM]");
  process.exit(1);
}
const race = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8"));
const osm = JSON.parse(readFileSync(process.env.OSM_CACHE ? `${process.env.OSM_CACHE}/${slug}/coastline.json` : `.cache/osm/${slug}/coastline.json`, "utf8"));
const lines: LatLng[][] = osm.elements.map((w: { geometry: { lat: number; lon: number }[] }) => w.geometry.map((p) => [p.lat, p.lon]));
const ranges = kmNearLines(race.course as CourseData, lines, Number(max));
console.log(`${lines.length} Küstenwege, Grenze ${max} m`);
for (const [a, b] of ranges) console.log(`km ${a.toFixed(2)} bis ${b.toFixed(2)} (${((b - a) * 1000).toFixed(0)} m)`);
console.log(JSON.stringify(ranges));
