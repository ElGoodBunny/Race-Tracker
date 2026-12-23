// Map details on top of scene.json: streets, zebra crossings, beach, pitches, more green and the raised parts of roofs
// (docs/decisions/2026-12-22-kartendetails.md). Written once per race to public/data/<slug>/details.json by
// scripts/fetch-details.ts. Same axes and grid as scene.json: metres around the start, x east, y north, 0.5 m steps.
// Data © OpenStreetMap contributors, ODbL.

import type { LatLng } from "./course";
import { joinRings, simplifyRing, type Bounds, type OverpassElement, type SceneData } from "./osm.ts";
import { makeLocal } from "./view3d/world.ts";

export interface Details {
  /** Carriageways: width in metres and centre line, flat [x, y, ...], open. */
  streets: { w: number; line: number[] }[];
  /** Zebra crossings, flat [x, y, direction of the street in degrees, street width, ...]. */
  crossings: number[];
  /** Closed rings like in SceneData. */
  sand: number[][];
  pitches: number[][];
  green: number[][];
  /** Building parts with their own height: roof terraces, low yards, stair heads. Drawn close up only. */
  blocks: { ring: number[]; h: number; base?: number }[];
  /** Index in scene.json of every building that is drawn by its parts close up. */
  replaced: number[];
  /** Well-known buildings with a model of their own (view3d/sights.ts), their OSM outline as footprint. Their blocks are in `replaced`. */
  sights: { key: string; ring: number[]; holes?: number[][] }[];
  /** sceneKey of the scene.json these indexes belong to. */
  scene: number;
  /** Trees that OSM names as palms, flat [x, y, ...], the same points as in trees.json. */
  palms: number[];
}

/** Width of the carriageway (m) by highway class, when OSM has neither width nor lanes. Footways and cycleways are left out. */
const STREET_W: Record<string, number> = {
  motorway: 14, trunk: 14, primary: 13, secondary: 11, tertiary: 9, unclassified: 7, residential: 7, living_street: 6, pedestrian: 6, service: 4,
};
/** OSM elements with a model in view3d/sights.ts. Only those near the course are used, so the list is the same for every race. */
export const SIGHT_OSM: Record<string, string> = {
  "relation/4091450": "monumental",
  "relation/9427554": "casa-batllo",
  "relation/8974896": "casa-mila",
  "way/1288798874": "casa-punxes",
  "relation/21213771": "xemeneies",
  "way/126451774": "colom",
  "way/51260215": "santa-maria-del-mar",
  "way/33570474": "tres-dragons",
  "way/35816740": "hotel-arts",
  "way/1219078280": "peix",
  "way/54747170": "torre-mapfre",
  "way/36990744": "forum",
  "way/44213122": "torre-glories",
  "way/377875377": "arc-de-triomf",
};
const LANE_M = 3.2;
/** Crossings and raised roofs only near the course (m), further out they are too small to see. */
const NEAR_M = 150;
/** A part has to stand this much (m) above its building, and be this large (m²), to be worth its triangles. */
const RAISED_M = 2.5;
const MIN_BLOCK_M2 = 25;
/** Buildings this close to the course (m) are drawn by their parts, if the parts cover this share of them and differ by STEP_M in height. */
const PARTS_NEAR_M = 80;
const PARTS_COVER = 0.85;
const STEP_M = 3;
const MIN_PART_M2 = 15;
/** Smallest beach, pitch or green area (m²). */
const MIN_AREA_M2 = 100;
const LINE_TOL_M = 0.75;
const RING_TOL_M = 1.5;
/** Roof parts: coarser, they carry most of the triangles. */
const PART_TOL_M = 2;
/** Sights keep the waves of their outline. */
const SIGHT_TOL_M = 0.3;
const FLOOR_M = 3.2;

export function detailQueries(b: Bounds): { category: string; query: string }[] {
  const bbox = `${b.s},${b.w},${b.n},${b.e}`;
  const q = (body: string) => `[out:json][timeout:180];
(
${body}
);
out geom;`;
  return [
    { category: "streets", query: q(`  way["highway"~"^(${Object.keys(STREET_W).join("|")})(_link)?$"](${bbox});`) },
    { category: "crossings", query: q(`  node["highway"="crossing"](${bbox});`) },
    { category: "palms", query: q(`  node["natural"="tree"]["leaf_type"="palm"](${bbox});
  node["natural"="tree"][~"^(genus|species|taxon)$"~"^(Arecaceae|Washingtonia|Phoenix|Trachycarpus|Chamaerops|Syagrus)"](${bbox});`) },
    { category: "grounds", query: q(`  nwr["natural"~"^(beach|sand|wood|scrub|heath|grassland)$"](${bbox});
  way["leisure"~"^(pitch|dog_park)$"](${bbox});
  relation["leisure"~"^(park|garden|pitch)$"](${bbox});
  nwr["landuse"~"^(flowerbed|cemetery)$"](${bbox});
  relation["landuse"~"^(grass|forest|meadow|recreation_ground|village_green)$"](${bbox});`) },
    { category: "sights", query: q(Object.keys(SIGHT_OSM).map((id) => `  ${id.replace("/", "(")});`).join("\n")) },
    { category: "parts", query: q(`  way["building:part"](${bbox});`) },
  ];
}

export function streetWidth(tags: Record<string, string>): number | null {
  const base = STREET_W[(tags.highway ?? "").replace(/_link$/, "")];
  if (!base || tags.area === "yes") return null;
  if ((tags.tunnel && tags.tunnel !== "no") || tags.covered === "yes" || tags.indoor === "yes") return null;
  const width = parseFloat(tags.width ?? "");
  if (width >= 2 && width <= 40) return Math.round(width);
  const lanes = parseInt(tags.lanes ?? "", 10);
  if (lanes >= 1 && lanes <= 10) return Math.round(Math.max(lanes * LANE_M, 4));
  return base;
}

/** Only crossings OSM knows to be striped. A plain crossing=traffic_signals says nothing about stripes, in Germany there are none. */
const isZebra = (t: Record<string, string>) =>
  t["crossing:markings"] ? /zebra|yes/.test(t["crossing:markings"]) : /^(uncontrolled|marked|zebra)$/.test(t.crossing ?? "");

const isPalm = (t: Record<string, string>) =>
  t.leaf_type === "palm" || /^(Arecaceae|Washingtonia|Phoenix|Trachycarpus|Chamaerops|Syagrus)\b/.test(t.genus ?? t.species ?? t.taxon ?? "");

/** Fingerprint of the buildings of a scene, so indexes are never used on another one. */
export function sceneKey(buildings: SceneData["buildings"]): number {
  let k = buildings.length;
  for (const b of buildings) k = (Math.imul(k, 31) + Math.round(b.ring[0] * 2) * 7 + Math.round(b.ring[1] * 2) * 13 + Math.round(b.h * 2)) | 0;
  return k;
}

function partHeight(t: Record<string, string>): number {
  const h = parseFloat(t.height ?? "");
  if (h > 0) return Math.min(h, 250);
  const lv = parseFloat(t["building:levels"] ?? "");
  return lv > 0 ? Math.min(lv * FLOOR_M + 1.5, 250) : 0;
}

function ringArea(r: number[]): number {
  let a = 0;
  for (let i = 0; i + 3 < r.length; i += 2) a += r[i] * r[i + 3] - r[i + 2] * r[i + 1];
  return Math.abs(a / 2);
}

function inside(r: number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  }
  return hit;
}

/** A point inside the ring: the middle of the widest piece of a level line through it. Works for L and U shapes, unlike the centre. */
function pointInside(r: number[]): [number, number] {
  const ys = r.filter((_, i) => i % 2 === 1);
  const y = (Math.min(...ys) + Math.max(...ys)) / 2 + 0.013;
  const cuts: number[] = [];
  for (let i = 0; i + 3 < r.length; i += 2) {
    if (r[i + 1] > y !== r[i + 3] > y) cuts.push(r[i] + ((y - r[i + 1]) / (r[i + 3] - r[i + 1])) * (r[i + 2] - r[i]));
  }
  cuts.sort((a, b) => a - b);
  let best = 0;
  for (let i = 2; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > cuts[best + 1] - cuts[best]) best = i;
  return [(cuts[best] + cuts[best + 1]) / 2, y];
}

/** Box and area of a ring, the same wherever the ring starts and whichever way it runs. */
function ringKey(r: number[]): string {
  const xs = r.filter((_, i) => i % 2 === 0);
  const ys = r.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), Math.round(ringArea(r))].join();
}

/** Share of the building that the parts cover, on a grid of 1.5 m. Overlapping parts count once, unlike with a sum of areas. */
export function coverage(b: { ring: number[]; holes?: number[][] }, parts: readonly { ring: number[] }[]): number {
  const xs = b.ring.filter((_, i) => i % 2 === 0);
  const ys = b.ring.filter((_, i) => i % 2 === 1);
  let all = 0;
  let hit = 0;
  for (let x = Math.min(...xs) + 0.77; x < Math.max(...xs); x += 1.5) {
    for (let y = Math.min(...ys) + 0.77; y < Math.max(...ys); y += 1.5) {
      if (!inside(b.ring, x, y) || b.holes?.some((h) => inside(h, x, y))) continue;
      all++;
      if (parts.some((p) => inside(p.ring, x, y))) hit++;
    }
  }
  return all ? hit / all : 0;
}

/** Nearest point on a flat line: distance and direction (radians) of the piece it lies on. */
function nearestOn(line: readonly number[], x: number, y: number): { d: number; angle: number } {
  let best = { d: Infinity, angle: 0 };
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i];
    const dy = line[i + 3] - line[i + 1];
    const t = Math.max(0, Math.min(1, ((x - line[i]) * dx + (y - line[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(x - line[i] - t * dx, y - line[i + 1] - t * dy);
    if (d < best.d) best = { d, angle: Math.atan2(dy, dx) };
  }
  return best;
}

/** Douglas-Peucker on an open flat line. */
export function simplifyLine(l: number[], tol: number): number[] {
  if (l.length <= 4) return l;
  const n = l.length;
  let far = 0;
  let dmax = tol;
  for (let i = 2; i < n - 2; i += 2) {
    const d = nearestOn([l[0], l[1], l[n - 2], l[n - 1]], l[i], l[i + 1]).d;
    if (d > dmax) [dmax, far] = [d, i];
  }
  if (!far) return [l[0], l[1], l[n - 2], l[n - 1]];
  return [...simplifyLine(l.slice(0, far + 2), tol).slice(0, -2), ...simplifyLine(l.slice(far), tol)];
}

export function osmToDetails(elements: OverpassElement[], route: LatLng[], corridorM: number, { buildings, parks }: Pick<SceneData, "buildings" | "parks">): Details {
  const local = makeLocal(route[0]);
  const q = (v: number) => Math.round(v * 2) / 2;
  const xy = (g: { lat: number; lon: number }[]) => {
    const out: number[] = [];
    for (const p of g) {
      const [x, y] = local.toXY(p.lat, p.lon).map(q);
      if (out.length && out[out.length - 2] === x && out[out.length - 1] === y) continue;
      out.push(x, y);
    }
    return out;
  };
  const routeLine = xy(route.map(([lat, lon]) => ({ lat, lon })));
  const toRoute = (x: number, y: number) => nearestOn(routeLine, x, y).d;
  const near = (l: number[], m: number) => {
    for (let i = 0; i < l.length; i += 2) if (toRoute(l[i], l[i + 1]) <= m) return true;
    return false;
  };
  const rings = (el: OverpassElement, role = "outer"): number[][] => {
    const parts = el.type === "way" ? (role === "outer" ? [el.geometry ?? []] : []) : (el.members ?? []).filter((m) => m.role === role && m.geometry).map((m) => m.geometry!);
    return joinRings(parts).rings.map(xy).filter((r) => r.length >= 8);
  };

  const out: Details = { streets: [], crossings: [], sand: [], pitches: [], green: [], blocks: [], replaced: [], sights: [], scene: sceneKey(buildings), palms: [] };
  const known = new Set(parks.map(ringKey));
  const zebras: [number, number][] = [];
  const parts: { ring: number[]; h: number }[] = [];
  for (const el of elements) {
    const t = el.tags ?? {};
    const sight = SIGHT_OSM[`${el.type}/${el.id}`];
    if (sight) {
      const holes = rings(el, "inner").map((h) => simplifyRing(h, LINE_TOL_M));
      for (const r of rings(el)) {
        if (!near(r, corridorM)) continue;
        const own = holes.filter((h) => inside(r, ...pointInside(h)));
        out.sights.push({ key: sight, ring: simplifyRing(r, SIGHT_TOL_M), ...(own.length ? { holes: own } : {}) });
      }
    } else if (el.type === "node") {
      if (t.natural === "tree" && isPalm(t) && el.lat != null && el.lon != null) {
        const [x, y] = xy([{ lat: el.lat, lon: el.lon }]);
        if (toRoute(x, y) <= corridorM) out.palms.push(x, y);
      } else if (t.highway === "crossing" && isZebra(t) && el.lat != null && el.lon != null) {
        const [x, y] = xy([{ lat: el.lat, lon: el.lon }]);
        if (toRoute(x, y) <= NEAR_M) zebras.push([x, y]);
      }
    } else if (t.highway) {
      const w = streetWidth(t);
      const line = w && el.geometry ? xy(el.geometry) : [];
      if (w && line.length >= 4 && near(line, corridorM)) out.streets.push({ w, line: simplifyLine(line, LINE_TOL_M) });
    } else if (t["building:part"]) {
      const h = Math.round(partHeight(t) * 2) / 2;
      // Bridges and canopies hang in the air, a block down to the ground would be wrong.
      const hangs = parseFloat(t.min_height ?? t["building:min_level"] ?? "0") > 0;
      if (h && !hangs) for (const ring of rings(el)) if (ringArea(ring) >= MIN_PART_M2 && near(ring, NEAR_M)) parts.push({ ring, h });
    } else {
      const kind = /^(beach|sand)$/.test(t.natural ?? "") ? out.sand : t.leisure === "pitch" ? out.pitches : out.green;
      for (const r of rings(el)) if (ringArea(r) >= MIN_AREA_M2 && near(r, corridorM) && !(kind === out.green && known.has(ringKey(r)))) kind.push(simplifyRing(r, RING_TOL_M));
    }
  }

  for (const [x, y] of zebras) {
    let best = { d: 3, angle: 0, w: 0 };
    for (const s of out.streets) {
      const n = nearestOn(s.line, x, y);
      if (n.d < best.d) best = { ...n, w: s.w };
    }
    if (best.w) out.crossings.push(x, y, Math.round((best.angle * 180) / Math.PI), best.w);
  }

  // Buildings by 50 m cells of their box, so every part finds the one below it without looking at all of them.
  const CELL = 50;
  const grid = new Map<string, number[]>();
  buildings.forEach((b, index) => {
    const xs = b.ring.filter((_, i) => i % 2 === 0);
    const ys = b.ring.filter((_, i) => i % 2 === 1);
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) {
      for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) {
        const k = `${i},${j}`;
        const cell = grid.get(k);
        if (cell) cell.push(index);
        else grid.set(k, [index]);
      }
    }
  });
  // A sight takes the place of every block that stands on its footprint.
  const taken = new Set<number>();
  buildings.forEach((b, i) => {
    const [x, y] = pointInside(b.ring);
    if (out.sights.some((s) => inside(s.ring, x, y) && !s.holes?.some((h) => inside(h, x, y)))) taken.add(i);
  });
  out.replaced.push(...taken);
  const partsOf = new Map<number, typeof parts>();
  for (const p of parts) {
    const [x, y] = pointInside(p.ring);
    const home = grid.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`)?.find((i) => inside(buildings[i].ring, x, y));
    if (home === undefined || taken.has(home)) continue;
    const list = partsOf.get(home);
    if (list) list.push(p);
    else partsOf.set(home, [p]);
  }
  for (const [index, list] of partsOf) {
    const b = buildings[index];
    const hs = list.map((p) => p.h);
    const steps = Math.max(...hs) - Math.min(...hs) >= STEP_M;
    if (steps && near(b.ring, PARTS_NEAR_M) && coverage(b, list) >= PARTS_COVER) {
      out.replaced.push(index);
      for (const p of list) out.blocks.push({ ring: simplifyRing(p.ring, PART_TOL_M), h: p.h });
    } else {
      for (const p of list) if (p.h >= b.h + RAISED_M && ringArea(p.ring) >= MIN_BLOCK_M2) out.blocks.push({ ring: simplifyRing(p.ring, PART_TOL_M), h: p.h, base: b.h });
    }
  }
  out.replaced.sort((a, b) => a - b);
  return out;
}

/** details.json on disk: lines and rings as integer differences in 0.5 m units like scene.json, rings without the closing point. */
export type PackedDetails = Details & { format: 1 };

const pack = (l: number[]) => l.map((v, i) => Math.round(v * 2) - (i < 2 ? 0 : Math.round(l[i - 2] * 2)));
const unpack = (d: number[]) => {
  const out: number[] = [];
  d.forEach((v, i) => out.push(v / 2 + (i < 2 ? 0 : out[i - 2])));
  return out;
};
const packRing = (r: number[]) => pack(r.slice(0, -2));
const unpackRing = (d: number[]) => {
  const r = unpack(d);
  return [...r, r[0], r[1]];
};

function mapDetails(d: Details, line: (l: number[]) => number[], ring: (r: number[]) => number[]): Details {
  return {
    streets: d.streets.map((s) => ({ w: s.w, line: line(s.line) })),
    crossings: d.crossings,
    sand: d.sand.map(ring),
    pitches: d.pitches.map(ring),
    green: d.green.map(ring),
    blocks: d.blocks.map((b) => ({ ...b, ring: ring(b.ring) })),
    replaced: d.replaced,
    sights: d.sights.map((s) => ({ key: s.key, ring: ring(s.ring), ...(s.holes ? { holes: s.holes.map(ring) } : {}) })),
    scene: d.scene,
    palms: d.palms,
  };
}
export const packDetails = (d: Details): PackedDetails => ({ format: 1, ...mapDetails(d, pack, packRing) });
export const unpackDetails = (p: PackedDetails): Details => mapDetails(p, unpack, unpackRing);

/** Details for this scene, or null when the file is missing, broken or made for another scene.json: then the city is drawn without them. */
export function detailsFor(p: PackedDetails | null, buildings: SceneData["buildings"]): Details | null {
  try {
    return p?.format === 1 && p.scene === sceneKey(buildings) ? unpackDetails(p) : null;
  } catch {
    return null;
  }
}
