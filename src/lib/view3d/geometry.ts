// Scene geometry as plain number arrays (docs/decisions/2026-11-13-3d-konzept.md, step 4).
// Input is SceneData, scene.json after unpackScene (x east, y north, metres). Output is in three.js axes via toThree from world.ts,
// so the view can hand the arrays straight to a BufferGeometry.
// Only the triangulation comes from three.js.

import { ShapeUtils, Vector2 } from "three";
import { toThree } from "./world.ts";

export const TILE_M = 400;

export interface Mesh {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** Three vertex indices per triangle, counter-clockwise seen from the front. */
  indices: Uint32Array;
  /** Buildings only: grey r, g, b per vertex from 0 to 255, the same for a whole house. */
  shades?: Uint8Array;
}

export interface Polygon {
  /** Closed ring, flat [x, y, ...], last point repeats the first. */
  ring: number[];
  holes?: number[][];
}

export interface Building extends Polygon {
  h: number;
  /** Where the walls start (m), 0 when left out. */
  base?: number;
}

export interface Tile<T> {
  ix: number;
  iy: number;
  buildings: T[];
}

/** Ring without its closing point, as Vector2 for the triangulation. */
function points(ring: number[]): Vector2[] {
  const out: Vector2[] = [];
  for (let i = 0; i + 1 < ring.length - 2; i += 2) out.push(new Vector2(ring[i], ring[i + 1]));
  return out;
}

/** Outer ring counter-clockwise, holes clockwise (seen from above, north up). */
function oriented(p: Polygon): Vector2[][] {
  const outer = points(p.ring);
  if (ShapeUtils.isClockWise(outer)) outer.reverse();
  const holes = (p.holes ?? []).map(points);
  for (const h of holes) if (!ShapeUtils.isClockWise(h)) h.reverse();
  return [outer, ...holes];
}

/** Roof or ground triangles on the given vertices, each turned to face up. */
function cover(rings: Vector2[][], base: number, out: number[]) {
  const all = rings.flat();
  for (const [a, b, c] of ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
    const pa = all[a];
    const pb = all[b];
    const pc = all[c];
    const ccw = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x) > 0;
    out.push(base + a, base + (ccw ? b : c), base + (ccw ? c : b));
  }
}

class Builder {
  pos: number[] = [];
  idx: number[] = [];
  shades: number[] = [];
  vertex(p: Vector2, y: number) {
    this.pos.push(...toThree(p.x, p.y, y));
  }
  mesh(): Mesh {
    return { positions: new Float32Array(this.pos), indices: new Uint32Array(this.idx) };
  }
}

/** Darkest shade of a house, the lightest is 1. OSM has no roof colours here, so the shade varies by position like the trees. */
const SHADE_MIN = 0.86;

export function buildingShade(b: Building): number {
  const h = Math.imul(Math.round(b.ring[0] * 2), 73856093) ^ Math.imul(Math.round(b.ring[1] * 2), 19349663) ^ Math.imul(Math.round(b.h * 2), 83492791);
  return SHADE_MIN + ((1 - SHADE_MIN) * ((Math.imul(h ^ (h >>> 15), 2246822507) >>> 16) & 255)) / 255;
}

/**
 * Buildings as one mesh: walls with 2 triangles per edge and a flat roof.
 * Walls and roof share the corners, edges come from flatShading in the material.
 */
export function buildingMesh(buildings: Building[]): Mesh {
  const m = new Builder();
  for (const b of buildings) {
    const rings = oriented(b);
    const n = rings.reduce((s, r) => s + r.length, 0);
    if (rings[0].length < 3) continue;
    const top = m.pos.length / 3;
    const bottom = top + n;
    for (const r of rings) for (const p of r) m.vertex(p, b.h);
    for (const r of rings) for (const p of r) m.vertex(p, b.base ?? 0);
    const shade = Math.round(255 * buildingShade(b));
    for (let i = 0; i < 6 * n; i++) m.shades.push(shade);
    cover(rings, top, m.idx);
    // Walls face to the right of the ring direction: out of the building, into a courtyard.
    let start = 0;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const a = start + i;
        const c = start + ((i + 1) % r.length);
        m.idx.push(bottom + a, bottom + c, top + c, bottom + a, top + c, top + a);
      }
      start += r.length;
    }
  }
  return { ...m.mesh(), shades: new Uint8Array(m.shades) };
}

/** Flat areas (water, parks) on the ground, facing up, holes left open. */
export function areaMesh(polygons: Polygon[]): Mesh {
  const m = new Builder();
  for (const p of polygons) {
    const rings = oriented(p);
    if (rings[0].length < 3) continue;
    const base = m.pos.length / 3;
    for (const r of rings) for (const q of r) m.vertex(q, 0);
    cover(rings, base, m.idx);
  }
  return m.mesh();
}

/**
 * Carriageways as flat strips, one mesh. Every strip runs on by half its width at both ends (at most 4 m), so streets
 * that meet leave no notch at the corner.
 */
export function streetMesh(streets: readonly { w: number; line: number[] }[]): Mesh {
  const pos: Float32Array[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const s of streets) {
    const xy: [number, number][] = [];
    for (let i = 0; i + 1 < s.line.length; i += 2) xy.push([s.line[i], s.line[i + 1]]);
    const grow = (a: [number, number], b: [number, number]): [number, number] => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const k = Math.min(4, s.w / 2) / len;
      return [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k];
    };
    const n = xy.length;
    const [first, last] = [grow(xy[1], xy[0]), grow(xy[n - 2], xy[n - 1])];
    xy[0] = first;
    xy[n - 1] = last;
    pos.push(ribbonPositions(ribbonSections(xy, xy.map(() => 0)), s.w));
    for (const i of ribbonIndices(n)) idx.push(i + base);
    base += 2 * n;
  }
  const positions = new Float32Array(base * 3);
  let o = 0;
  for (const p of pos) (positions.set(p, o), (o += p.length));
  return { positions, indices: new Uint32Array(idx) };
}

/** Buildings grouped into square tiles by the centre of their outer ring, sorted by tile. */
export function groupTiles<T extends Polygon>(buildings: T[], size = TILE_M): Tile<T>[] {
  const tiles = new Map<string, Tile<T>>();
  for (const b of buildings) {
    const r = b.ring;
    const k = r.length / 2 - 1; // without the closing point
    let x = 0;
    let y = 0;
    for (let i = 0; i < r.length - 2; i += 2) {
      x += r[i];
      y += r[i + 1];
    }
    const ix = Math.floor(x / k / size);
    const iy = Math.floor(y / k / size);
    const key = `${ix},${iy}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { ix, iy, buildings: [] }));
    t.buildings.push(b);
  }
  return [...tiles.values()].sort((a, b) => a.ix - b.ix || a.iy - b.iy);
}

/**
 * The buildings of one tile as one mesh, sorted by cells of half the tile size, plus the index range of every cell.
 * The overview draws the whole mesh, the follow mode one draw per cell on the same buffers, so only cells in view
 * count (docs/tasks/036-claude-kacheln-folgemodus.md).
 */
export function cellMesh(buildings: Building[], size = TILE_M / 2): { mesh: Mesh; cells: { start: number; count: number }[] } {
  const parts = groupTiles(buildings, size).map((c) => buildingMesh(c.buildings));
  const positions = new Float32Array(parts.reduce((n, m) => n + m.positions.length, 0));
  const indices = new Uint32Array(parts.reduce((n, m) => n + m.indices.length, 0));
  const shades = new Uint8Array(positions.length);
  const cells: { start: number; count: number }[] = [];
  let p = 0;
  let i = 0;
  for (const m of parts) {
    positions.set(m.positions, p);
    shades.set(m.shades!, p);
    const base = p / 3;
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k] + base;
    cells.push({ start: i, count: m.indices.length });
    p += m.positions.length;
    i += m.indices.length;
  }
  return { mesh: { positions, indices, shades }, cells };
}

/** Bounding sphere [x, y, z, radius] of the vertices an index range uses: centre of their box, radius to the farthest. */
export function rangeSphere(m: Mesh, start: number, count: number): [number, number, number, number] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let k = start; k < start + count; k++) {
    const v = m.indices[k] * 3;
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], m.positions[v + a]);
      hi[a] = Math.max(hi[a], m.positions[v + a]);
    }
  }
  const c = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  let r = 0;
  for (let k = start; k < start + count; k++) {
    const v = m.indices[k] * 3;
    r = Math.max(r, Math.hypot(m.positions[v] - c[0], m.positions[v + 1] - c[1], m.positions[v + 2] - c[2]));
  }
  return [c[0], c[1], c[2], r];
}

/* ---------- trees (step 6) ---------- */

/** A trunk is kept this far (m) from the edge of a carriageway and of the course band. */
const KERB_M = 0.5;
/** A tree up to this far (m) inside a carriageway stands at its kerb: the street is drawn narrower. Deeper in, the tree is left out. */
const KERB_TREE_M = 2.5;
const MIN_STREET_M = 3;
/** A crossing lies on the streets that pass it at most this far (m) away, within 20° of its direction. */
const CROSSING_NEAR_M = 3;
const CROSSING_SIN = 0.34;
const ROAD_CELL_M = 40;

export interface Road {
  w: number;
  line: readonly number[];
}

/**
 * Streets and trees that fit together (docs/decisions/2026-12-23-wahrzeichen-barcelona.md). Trees are surveyed points, the
 * width of most streets is only a guess from their class. So a street with trees just inside its edge gets as narrow as
 * its trees say. A tree deep inside a carriageway, or on the band of the course (courseM wide), is left out: where
 * it really stands next to a lane is not known. The same on the strips in `clear`: whatever else is drawn beside the band.
 * Zebra crossings (flat [x, y, direction of the street in degrees, width, ...]) get no wider than a street they lie on.
 * Often a street is cut in two at the crossing, then the narrower piece counts.
 */
export function fitRoads<T extends Road>(
  trees: readonly number[], streets: readonly T[], course: readonly number[], courseM: number, { clear = [], crossings = [] }: { clear?: readonly Road[]; crossings?: readonly number[] } = {},
): { streets: T[]; trees: number[]; crossings: number[] } {
  const cells = new Map<string, number[]>();
  // Behind the streets: the strips without trees.
  const strips: Road[] = [...streets, { w: courseM, line: course }, ...clear];
  // Per segment: ax, ay, bx, by, index of its strip.
  const segs: number[] = [];
  strips.forEach(({ w, line }, strip) => {
    const half = Math.max(w / 2 + KERB_M, CROSSING_NEAR_M);
    for (let i = 0; i + 3 < line.length; i += 2) {
      const id = segs.length;
      segs.push(line[i], line[i + 1], line[i + 2], line[i + 3], strip);
      const [x0, x1] = [Math.min(line[i], line[i + 2]) - half, Math.max(line[i], line[i + 2]) + half].map((v) => Math.floor(v / ROAD_CELL_M));
      const [y0, y1] = [Math.min(line[i + 1], line[i + 3]) - half, Math.max(line[i + 1], line[i + 3]) + half].map((v) => Math.floor(v / ROAD_CELL_M));
      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          const key = `${ix},${iy}`;
          const c = cells.get(key);
          if (c) c.push(id);
          else cells.set(key, [id]);
        }
      }
    }
  });

  const near = (x: number, y: number) => cells.get(`${Math.floor(x / ROAD_CELL_M)},${Math.floor(y / ROAD_CELL_M)}`) ?? [];
  const distance = (id: number, x: number, y: number) => {
    const [ax, ay] = [segs[id], segs[id + 1]];
    const [dx, dy] = [segs[id + 2] - ax, segs[id + 3] - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };

  const widths = streets.map((s) => s.w);
  const kept: number[] = [];
  for (let i = 0; i + 1 < trees.length; i += 2) {
    const [x, y] = [trees[i], trees[i + 1]];
    let out = false;
    const kerbs: [number, number][] = [];
    for (const id of near(x, y)) {
      const strip = segs[id + 4];
      const d = distance(id, x, y);
      const half = strips[strip].w / 2 + KERB_M;
      if (d >= half) continue;
      const fits = 2 * (d - KERB_M);
      if (strip >= streets.length || half - d > KERB_TREE_M || fits < MIN_STREET_M) {
        out = true;
        break;
      }
      kerbs.push([strip, fits]);
    }
    if (out) continue;
    for (const [street, fits] of kerbs) widths[street] = Math.min(widths[street], fits);
    kept.push(x, y);
  }

  const zebras = [...crossings];
  for (let i = 0; i < zebras.length; i += 4) {
    const a = (zebras[i + 2] * Math.PI) / 180;
    for (const id of near(zebras[i], zebras[i + 1])) {
      const strip = segs[id + 4];
      const [dx, dy] = [segs[id + 2] - segs[id], segs[id + 3] - segs[id + 1]];
      if (strip >= streets.length || Math.abs(Math.cos(a) * dy - Math.sin(a) * dx) > CROSSING_SIN * Math.hypot(dx, dy)) continue;
      if (distance(id, zebras[i], zebras[i + 1]) <= CROSSING_NEAR_M) zebras[i + 3] = Math.min(zebras[i + 3], widths[strip]);
    }
  }
  return { streets: streets.map((s, i) => (widths[i] < s.w ? { ...s, w: widths[i] } : s)), trees: kept, crossings: zebras };
}

/** Trees are drawn around the camera target up to this distance (m), at most TREE_MAX of them, the nearest first. */
export const TREE_RADIUS_M = 400;
export const TREE_MAX = 1600;
const TREE_CELL_M = 100;

/** Trees in cells of 100 m, so the ones near a point are found without looking at all of them. */
export interface TreeGrid {
  cells: Map<string, number[]>;
}

export function treeGrid(trees: readonly number[]): TreeGrid {
  const cells = new Map<string, number[]>();
  for (let i = 0; i + 1 < trees.length; i += 2) {
    const key = `${Math.floor(trees[i] / TREE_CELL_M)},${Math.floor(trees[i + 1] / TREE_CELL_M)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = []));
    c.push(trees[i], trees[i + 1]);
  }
  return { cells };
}

/** Up to max trees within r of (x, y), nearest first, flat [x, y, ...]. */
export function nearestTrees(grid: TreeGrid, x: number, y: number, r: number, max: number): number[] {
  const near: [number, number, number][] = [];
  const [x0, x1, y0, y1] = [x - r, x + r, y - r, y + r].map((v) => Math.floor(v / TREE_CELL_M));
  for (let ix = x0; ix <= x1; ix++) {
    for (let iy = y0; iy <= y1; iy++) {
      const c = grid.cells.get(`${ix},${iy}`);
      if (!c) continue;
      for (let i = 0; i < c.length; i += 2) {
        const d = Math.hypot(c[i] - x, c[i + 1] - y);
        if (d <= r) near.push([d, c[i], c[i + 1]]);
      }
    }
  }
  near.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const out: number[] = [];
  for (let i = 0; i < near.length && i < max; i++) out.push(near[i][1], near[i][2]);
  return out;
}

/** Size, turn and shade of the tree at (x, y). OSM has no tree sizes, so they vary by position, the same tree looks the same on every visit. */
export function treeLook(x: number, y: number): { scale: number; turn: number; shade: number } {
  let h = Math.imul(Math.round(x * 2), 73856093) ^ Math.imul(Math.round(y * 2), 19349663);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return { scale: 0.8 + 0.5 * next(), turn: 2 * Math.PI * next(), shade: 0.85 + 0.2 * next() };
}

/* ---------- course ribbon (step 7) ---------- */

/** One cross-section of the ribbon at a route point. */
export interface RibbonSection {
  x: number;
  y: number;
  /** Unit vector to the left of the direction of travel, and how far the edge is pushed out along it at a bend (1 on a straight). */
  nx: number;
  ny: number;
  miter: number;
  km: number;
  /** Metres along the ribbon, for the texture that flows along the course. */
  m: number;
}

const MITER_MAX = 2;

/** Cross-sections at the route points. At a bend the edges meet in a mitre, capped so a hairpin does not grow a spike. */
export function ribbonSections(xy: readonly (readonly [number, number])[], km: readonly number[]): RibbonSection[] {
  const left = (a: readonly [number, number], b: readonly [number, number]): [number, number] | null => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    return len < 1e-6 ? null : [-dy / len, dx / len];
  };
  const out: RibbonSection[] = [];
  let m = 0;
  for (let i = 0; i < xy.length; i++) {
    if (i) m += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
    const before = i ? left(xy[i - 1], xy[i]) : null;
    const after = i < xy.length - 1 ? left(xy[i], xy[i + 1]) : null;
    const a = before ?? after ?? [0, 1];
    const b = after ?? before ?? [0, 1];
    let nx = a[0] + b[0];
    let ny = a[1] + b[1];
    const len = Math.hypot(nx, ny);
    let miter = 1;
    if (len < 1e-3) {
      // Straight back the way it came: no mitre possible, keep the side of the way in.
      [nx, ny] = a;
    } else {
      nx /= len;
      ny /= len;
      miter = Math.min(MITER_MAX, 1 / Math.max(1e-6, nx * a[0] + ny * a[1]));
    }
    out.push({ x: xy[i][0], y: xy[i][1], nx, ny, miter, km: km[i], m });
  }
  return out;
}

/**
 * The route with every turn that is too sharp for a mitre (more than 120°) as two points on the same spot. There left and
 * right change places, so the way in and the way back each need a cross-section of their own: with one for both, the band
 * runs to a point along the whole stretch, and straight back one of its triangles faces down and is not drawn.
 */
export function openHairpins(xy: readonly (readonly [number, number])[], km: readonly number[]): [(readonly [number, number])[], number[]] {
  const heading = (i: number) => Math.atan2(xy[i + 1][1] - xy[i][1], xy[i + 1][0] - xy[i][0]);
  const twice = (i: number) => i > 0 && i < xy.length - 1 && Math.cos(heading(i) - heading(i - 1)) < 2 / MITER_MAX ** 2 - 1 - 1e-9;
  const at = xy.flatMap((_, i) => (twice(i) ? [i, i] : [i]));
  return [at.map((i) => xy[i]), at.map((i) => km[i])];
}

/** Distance (m) of the straight cross-sections from a bend, a little more than half the band. */
const SQUARE_M = 8;

/**
 * The route with a point SQUARE_M before and after every route point, on the straight between them. A mitre pushes one edge of
 * the band ahead of the other, and without a straight cross-section in between the arrows on it are slanted all the way
 * to the next route point. Stretches shorter than twice that stay as they are.
 */
export function squareBends(xy: readonly (readonly [number, number])[], km: readonly number[]): [(readonly [number, number])[], number[]] {
  const pts: (readonly [number, number])[] = [];
  const kms: number[] = [];
  xy.forEach((p, i) => {
    pts.push(p);
    kms.push(km[i]);
    if (i + 1 === xy.length) return;
    const q = xy[i + 1];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 2 * SQUARE_M) return;
    for (const f of [SQUARE_M / len, 1 - SQUARE_M / len]) {
      pts.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
      kms.push(km[i] + (km[i + 1] - km[i]) * f);
    }
  });
  return [pts, kms];
}

/** Left and right vertex per section, flat on the ground, in three.js axes. Cheap enough to call when the width changes. */
export function ribbonPositions(sections: readonly RibbonSection[], width: number, out: Float32Array = new Float32Array(sections.length * 6)): Float32Array {
  const h = width / 2;
  sections.forEach((s, i) => {
    out.set(toThree(s.x + s.nx * s.miter * h, s.y + s.ny * s.miter * h), i * 6);
    out.set(toThree(s.x - s.nx * s.miter * h, s.y - s.ny * s.miter * h), i * 6 + 3);
  });
  return out;
}

/** u runs across the ribbon from 0 to 1, v along it, one unit per `patternM` metres. */
export function ribbonUVs(sections: readonly RibbonSection[], patternM: number): Float32Array {
  const out = new Float32Array(sections.length * 4);
  sections.forEach((s, i) => out.set([0, s.m / patternM, 1, s.m / patternM], i * 4));
  return out;
}

/** Two triangles per stretch between neighbouring sections, facing up. Six indices per stretch, in course order. */
export function ribbonIndices(sectionCount: number): Uint32Array {
  const out = new Uint32Array(Math.max(0, sectionCount - 1) * 6);
  for (let i = 0; i + 1 < sectionCount; i++) {
    const l0 = 2 * i;
    out.set([l0, l0 + 1, l0 + 3, l0, l0 + 3, l0 + 2], i * 6);
  }
  return out;
}

/* ---------- stretches at the sea (Paket 053) ---------- */

/** Section between a and b at km, on the straight between them, with that straight's side and no mitre. */
function sectionAt(a: RibbonSection, b: RibbonSection, km: number): RibbonSection {
  const f = (km - a.km) / (b.km - a.km || 1);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const [nx, ny] = len < 1e-6 ? [a.nx, a.ny] : [-dy / len, dx / len];
  return { x: a.x + f * dx, y: a.y + f * dy, nx, ny, miter: 1, km, m: a.m + f * (b.m - a.m) };
}

/**
 * The ribbon sections from km `from` to `to` for every range of `seaKm`, cut exactly at the bounds. Ranges are clamped
 * to the course, empty ones dropped.
 */
export function seaStretches(sections: readonly RibbonSection[], seaKm: readonly (readonly [number, number])[]): RibbonSection[][] {
  if (sections.length < 2) return [];
  const first = sections[0].km;
  const last = sections[sections.length - 1].km;
  const out: RibbonSection[][] = [];
  for (const [a, b] of seaKm) {
    const from = Math.max(first, a);
    const to = Math.min(last, b);
    if (!(to > from)) continue;
    let i = 0;
    while (i + 2 < sections.length && sections[i + 1].km <= from) i++;
    const s: RibbonSection[] = [sections[i].km === from ? sections[i] : sectionAt(sections[i], sections[i + 1], from)];
    for (i++; i < sections.length && sections[i].km < to; i++) s.push(sections[i]);
    // to is at most the last km, so sections[i] exists and is the first section at or after it.
    s.push(sections[i].km === to ? sections[i] : sectionAt(sections[i - 1], sections[i], to));
    out.push(s);
  }
  return out;
}

/**
 * Two rails along every stretch, one on each side of the band, from `inner` to `outer` metres off its middle.
 * Per section the left rail gets (outer, inner), the right one (-inner, -outer), so railIndices faces up like the ribbon.
 */
export function railPositions(stretches: readonly (readonly RibbonSection[])[], inner: number, outer: number, out?: Float32Array): Float32Array {
  const n = stretches.reduce((a, s) => a + s.length, 0);
  const p = out ?? new Float32Array(n * 12);
  let o = 0;
  for (const st of stretches) {
    for (const [a, b] of [[outer, inner], [-inner, -outer]]) {
      for (const s of st) {
        p.set(toThree(s.x + s.nx * s.miter * a, s.y + s.ny * s.miter * a), o);
        p.set(toThree(s.x + s.nx * s.miter * b, s.y + s.ny * s.miter * b), o + 3);
        o += 6;
      }
    }
  }
  return p;
}

/** Indices for railPositions: every rail is a strip like the ribbon. */
export function railIndices(stretches: readonly (readonly RibbonSection[])[]): Uint32Array {
  const parts: Uint32Array[] = [];
  let base = 0;
  for (const st of stretches) {
    for (let r = 0; r < 2; r++) {
      const idx = ribbonIndices(st.length);
      parts.push(idx.map((i) => i + base));
      base += st.length * 2;
    }
  }
  const out = new Uint32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
}

/**
 * Where the run part ends: `whole` stretches lie completely behind the runner (draw 6 × whole indices in the strong colour),
 * the tip is the piece from the last section behind him to his position, as 4 vertices and their uv like the rest.
 */
export function ribbonSplit(sections: readonly RibbonSection[], km: number, at: { x: number; y: number }, width: number, patternM: number) {
  let i = 0;
  while (i + 1 < sections.length && sections[i + 1].km <= km) i++;
  const s = sections[i];
  const h = width / 2;
  const dx = at.x - s.x;
  const dy = at.y - s.y;
  const len = Math.hypot(dx, dy);
  // Side of the stretch the runner is on. Right at a section there is no stretch yet, take the section's own side.
  const [nx, ny] = len < 1e-6 ? [s.nx, s.ny] : [-dy / len, dx / len];
  const v0 = s.m / patternM;
  const v1 = (s.m + len) / patternM;
  return {
    whole: i,
    positions: new Float32Array([
      ...toThree(s.x + s.nx * s.miter * h, s.y + s.ny * s.miter * h),
      ...toThree(s.x - s.nx * s.miter * h, s.y - s.ny * s.miter * h),
      ...toThree(at.x + nx * h, at.y + ny * h),
      ...toThree(at.x - nx * h, at.y - ny * h),
    ]),
    uvs: new Float32Array([0, v0, 1, v0, 0, v1, 1, v1]),
  };
}
