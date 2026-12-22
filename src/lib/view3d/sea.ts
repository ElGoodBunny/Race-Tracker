// The sea at a coastal race: water out to the haze, small waves, surf on the beaches, and where the follow camera looks
// on the stretches at the sea (docs/decisions/2026-12-22-kartendetails.md). Without a coast there is nothing to draw.

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from "three";
import type { SceneData } from "../osm";
import { SEA_TILT, seaHeading } from "./camera";
import { areaMesh, ribbonIndices, ribbonSections } from "./geometry";
import type { Layer } from "./layer";
import { headingOf, toThree, type Track } from "./world";

export const SEA_TOKENS = ["ocean", "ocean-wave", "surf"] as const;

/** How far the sea runs on beyond the loaded map (m). The fog of the follow mode ends well before, the overview sees most of it. */
const REACH_M = 30_000;
/** Harbour basins and other water of this size (m²) get the look of the sea, so there is no seam at the harbour mouth. */
const BASIN_M2 = 50_000;
/** Shortest edge (m) along the cut of the loaded map, see coastOf. */
const BOX_EDGE_M = 400;
const WAVE_TILE_M = 90;
const WAVE_M_PER_S = 1.2;
/** Surf: a strip this wide (m) along the beaches, with FRONTS wave fronts that roll in. */
const SURF_M = 36;
const FRONTS = 3;
const SURF_S = 9;
const BEACH_NEAR_M = 30;

const area = (r: readonly number[]) => {
  let a = 0;
  for (let i = 0; i + 3 < r.length; i += 2) a += r[i] * r[i + 3] - r[i + 2] * r[i + 1];
  return a / 2;
};

/**
 * scene.json cuts the sea at the edge of the loaded map, with corners of that box in the ring (osm.ts, seaAreas). Splits the
 * ring there: `coast` is the shore in the direction of OSM (sea on the right), null when the ring has no such corner.
 */
export function coastOf(ring: readonly number[]): [number, number][] | null {
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < ring.length - 2; i += 2) pts.push([ring[i], ring[i + 1]]);
  const n = pts.length;
  // A corner of the box: one long edge exactly north-south, the other exactly east-west. No real shore does that.
  const corner = pts.map(([x, y], i) => {
    const [px, py] = pts[(i + n - 1) % n];
    const [qx, qy] = pts[(i + 1) % n];
    const long = Math.hypot(px - x, py - y) >= BOX_EDGE_M && Math.hypot(qx - x, qy - y) >= BOX_EDGE_M;
    return long && ((px === x && qy === y) || (py === y && qx === x));
  });
  const start = corner.findIndex((c, i) => c && !corner[(i + 1) % n]);
  if (start < 0) return null;
  const coast: [number, number][] = [];
  for (let k = 1; k < n && !corner[(start + k) % n]; k++) coast.push(pts[(start + k) % n]);
  return coast.length >= 2 ? coast : null;
}

/** The sea without the cut: the coast runs on in its overall direction at both ends, the open side lies REACH_M out. */
export function extendSea(ring: readonly number[]): number[] {
  const coast = coastOf(ring);
  if (!coast) return [...ring];
  const [a, b] = [coast[0], coast[coast.length - 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [((b[0] - a[0]) / len) * REACH_M, ((b[1] - a[1]) / len) * REACH_M];
  const out = [...coast, [b[0] + ux, b[1] + uy], [b[0] + ux + uy, b[1] + uy - ux], [a[0] - ux + uy, a[1] - uy - ux], [a[0] - ux, a[1] - uy], a];
  return out.flat();
}

/** Nearest point of a closed or open flat line to x, y. */
function nearest(line: readonly number[], x: number, y: number): { d: number; x: number; y: number } {
  let best = { d: Infinity, x: 0, y: 0 };
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i];
    const dy = line[i + 3] - line[i + 1];
    const t = Math.max(0, Math.min(1, ((x - line[i]) * dx + (y - line[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
    const [px, py] = [line[i] + t * dx, line[i + 1] + t * dy];
    const d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { d, x: px, y: py };
  }
  return best;
}

/** The pieces of the coast that lie on a beach, for the surf. Quays and breakwaters get none. */
export function beachCoast(coast: readonly [number, number][], sand: readonly number[][]): [number, number][][] {
  const out: [number, number][][] = [];
  let run: [number, number][] = [];
  for (const p of coast) {
    if (sand.some((r) => nearest(r, p[0], p[1]).d <= BEACH_NEAR_M)) run.push(p);
    else {
      if (run.length >= 3) out.push(run);
      run = [];
    }
  }
  if (run.length >= 3) out.push(run);
  return out;
}

/** On a stretch at the sea: direction to the water (radians) and how much the camera looks there, 0 to 1. */
export interface SeaLook {
  bearing: number;
  weight: number;
}

const NEAR_WATER_M = 700;
/** The stretches are looked at every STEP_KM. A clear run shorter than MIN_CLEAR steps is not worth a swing. */
const STEP_KM = 0.05;
const MIN_CLEAR = 6;
/** Steps over which the swing comes and goes: 200 m. */
const EASE_STEPS = 4;
/** Line of sight: from the hips of the runner (m above the ground) back to the camera, over houses up to this far away. */
const HIP_M = 6;
const SIGHT_M = 140;
/** Houses are looked up by one corner, so a bit farther out than the line of sight. */
const HOUSES_M = SIGHT_M + 150;

function insideRing(r: readonly number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  }
  return hit;
}

/**
 * For every stretch of seaKm one steady direction to the water, the mean of the shortest ways from the course to it, and a
 * weight along the course: 0 where houses would stand between the swung camera and the runner, soft in between.
 */
export function seaLooks(track: Track, scene: Pick<SceneData, "water" | "buildings">, seaKm: readonly (readonly [number, number])[]): (km: number) => SeaLook | undefined {
  const basins = scene.water.filter((w) => Math.abs(area(w.ring)) >= BASIN_M2);
  const stretches = seaKm.flatMap(([from, to]) => {
    const n = Math.max(2, Math.round((to - from) / STEP_KM));
    const points = Array.from({ length: n + 1 }, (_, i) => track.at(from + ((to - from) * i) / n));
    let [sx, sy] = [0, 0];
    for (const p of points) {
      const w = basins.map((b) => nearest(b.ring, p.x, p.y)).reduce((a, b) => (b.d < a.d ? b : a), { d: Infinity, x: 0, y: 0 });
      if (w.d > NEAR_WATER_M || w.d < 1) continue;
      sx += (w.x - p.x) / w.d;
      sy += (w.y - p.y) / w.d;
    }
    if (!sx && !sy) return [];
    const bearing = Math.atan2(sy, sx);
    // Once per stretch, the whole city is long: only houses near its points can stand in the way.
    const [x0, x1] = [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
    const [y0, y1] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
    const near = scene.buildings.filter(({ ring: [x, y] }) => x > x0 - HOUSES_M && x < x1 + HOUSES_M && y > y0 - HOUSES_M && y < y1 + HOUSES_M);
    const clear = points.map((p) => {
      const heading = seaHeading(headingOf(p), bearing, 1);
      const houses = near.filter((b) => Math.hypot(b.ring[0] - p.x, b.ring[1] - p.y) < HOUSES_M);
      for (let d = 6; d <= SIGHT_M; d += 4) {
        const [x, y] = [p.x - Math.cos(heading) * d, p.y - Math.sin(heading) * d];
        const sight = HIP_M + d * Math.tan(SEA_TILT);
        if (houses.some((b) => b.h > sight && insideRing(b.ring, x, y))) return false;
      }
      return true;
    });
    // Distance in steps to the nearest blocked point or end of the stretch, inside runs that are long enough.
    const weights = clear.map(() => 0);
    for (let i = 0; i <= n; i++) {
      if (!clear[i]) continue;
      let j = i;
      while (j < n && clear[j + 1]) j++;
      if (j - i >= MIN_CLEAR) {
        for (let k = i; k <= j; k++) {
          const t = Math.min(1, Math.min(k - i, j - k) / Math.min(EASE_STEPS, (j - i) / 2));
          weights[k] = t * t * (3 - 2 * t);
        }
      }
      i = j;
    }
    return [{ from, to, n, bearing, weights }];
  });
  return (km) => {
    const s = stretches.find((q) => km > q.from && km < q.to);
    if (!s) return undefined;
    const f = ((km - s.from) / (s.to - s.from)) * s.n;
    const i = Math.min(s.n - 1, Math.floor(f));
    return { bearing: s.bearing, weight: s.weights[i] + (s.weights[i + 1] - s.weights[i]) * (f - i) };
  };
}

function texture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Short bent strokes on the colour of the sea. Strokes over the edge are drawn on both sides, so the tile repeats without a seam. */
function waveTexture(sea: string, wave: string): CanvasTexture {
  return texture(256, 256, (g) => {
    g.fillStyle = sea;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = wave;
    g.lineWidth = 3;
    g.lineCap = "round";
    for (const [x, y, l] of [[30, 28, 34], [150, 52, 46], [84, 104, 40], [214, 118, 30], [20, 168, 44], [130, 190, 34], [226, 222, 42]]) {
      for (const dx of [-256, 0, 256]) {
        g.beginPath();
        g.moveTo(x + dx - l / 2, y);
        g.quadraticCurveTo(x + dx, y - 9, x + dx + l / 2, y);
        g.stroke();
      }
    }
  });
}

/** One wave front: foam that starts sharp towards the beach and fades out behind. */
function surfTexture(token: string): CanvasTexture {
  // The build shortens #FFFFFF to #fff, so go through Color to append the alpha.
  const foam = `#${new Color(token).getHexString()}`;
  return texture(64, 4, (g) => {
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, `${foam}00`);
    grad.addColorStop(0.1, `${foam}FF`);
    grad.addColorStop(0.28, `${foam}FF`);
    grad.addColorStop(0.75, `${foam}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 4);
  });
}

/** Strip from the shore line out to sea. u counts wave fronts, alpha fades to nothing at the open side. */
function surfGeometry(runs: readonly (readonly [number, number][])[]): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const run of runs) {
    const base = pos.length / 3;
    const sections = ribbonSections(run, run.map(() => 0));
    sections.forEach((s, i) => {
      // The sea lies on the right of the coast, so its side is minus the left normal. The strip narrows at both ends.
      const w = i === 0 || i === sections.length - 1 ? 0 : SURF_M * s.miter;
      pos.push(...toThree(s.x - s.nx * w, s.y - s.ny * w), ...toThree(s.x, s.y));
      uv.push(FRONTS, 0, 0, 0);
      col.push(1, 1, 1, 0, 1, 1, 1, 0.9);
    });
    // Vertex order is (sea, shore): turned round, so the triangles face up.
    const strip = ribbonIndices(sections.length);
    for (let i = 0; i < strip.length; i += 3) idx.push(base + strip[i], base + strip[i + 2], base + strip[i + 1]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 4));
  g.setIndex(idx);
  return g;
}

/** Null when the scene has no coast. Drawn over the plain water of scene.ts (2) and below the beach (2.1). */
export function createSea(data: SceneData, sand: readonly number[][]): Layer | null {
  const coasts = data.water.map((w) => coastOf(w.ring));
  if (!coasts.some(Boolean)) return null;

  const group = new Group();
  const polygons = data.water.flatMap((w, i) => (coasts[i] ? [{ ring: extendSea(w.ring), holes: w.holes }] : Math.abs(area(w.ring)) >= BASIN_M2 ? [w] : []));
  const m = areaMesh(polygons);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(m.positions, 3));
  const uv = new Float32Array((m.positions.length / 3) * 2);
  for (let i = 0; i < uv.length / 2; i++) {
    uv[2 * i] = m.positions[3 * i] / WAVE_TILE_M;
    uv[2 * i + 1] = -m.positions[3 * i + 2] / WAVE_TILE_M;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(new BufferAttribute(m.indices, 1));
  const sea = new Mesh(g, new MeshBasicMaterial({ depthWrite: false }));
  sea.renderOrder = 2.02;
  sea.frustumCulled = false;
  group.add(sea);

  const runs = coasts.flatMap((c) => (c ? beachCoast(c, sand) : []));
  const surf = new Mesh(surfGeometry(runs), new MeshBasicMaterial({ depthWrite: false, transparent: true, vertexColors: true }));
  // See-through, so three.js draws it after everything solid, also over the sand. The strips lie on the water side.
  surf.renderOrder = 2.05;
  surf.visible = runs.length > 0;
  if (runs.length) group.add(surf);

  return {
    object: group,
    frame(f) {
      if (!f.animate) return;
      const s = f.now / 1000;
      sea.material.map?.offset.set(((s * WAVE_M_PER_S) / WAVE_TILE_M) % 1, ((s * WAVE_M_PER_S * 0.6) / WAVE_TILE_M) % 1);
      // u grows out to sea, so a growing offset moves the fronts towards the beach.
      surf.material.map?.offset.set((s / SURF_S) % 1, 0);
    },
    setColors(t) {
      sea.material.map?.dispose();
      sea.material.map = waveTexture(t["ocean"], t["ocean-wave"]);
      surf.material.map?.dispose();
      surf.material.map = surfTexture(t["surf"]);
      sea.material.needsUpdate = surf.material.needsUpdate = true;
    },
    dispose() {
      for (const x of [sea, surf]) {
        x.geometry.dispose();
        x.material.map?.dispose();
        x.material.dispose();
      }
    },
  };
}
