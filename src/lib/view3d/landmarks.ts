// Landmarks with a model of their own (docs/tasks/042-claude-sagrada.md, step 14). Their OSM block is left out of the
// buildings when the scene is built (LANDMARK_OSM in osm.ts), the OSM outline comes along as footprint.
// One mesh per landmark with a colour per vertex, painted from the tokens (package 043): stone in --landmark, the
// mosaic tips of the apostle towers in --flag-1 to --flag-4, cross and star in --building.
//
// Sagrada Família. From the English Wikipedia article "Sagrada Família" (wikitext read 02.12.2026): Jesus tower
// 172.5 m, finished 2026; central nave vault 45 m, side naves 30 m, central vault 60 m, apse vault 75 m; length 90 m,
// width 60 m; fourteen spires stand (8 apostles, 4 Evangelists, Mary, Jesus), the Glory facade is unfinished.
// The article gives no heights for the other towers, only their order (apostles, Evangelists, Mary, Jesus), and gives
// the star on the Mary tower as twelve pointed and 7 m across. Those heights, the shape of the towers, the cross, the
// roofs and the gables, and where exactly everything stands, are an approximation on the axes of the OSM outline.
//
// Elbphilharmonie (package 067). Form from the legacy artifact (legacy/hamburg-2026.html, buildLandmarks): the brick
// Kaispeicher A 37 m high, on it the glass top with a wavy roof between 84 and 108 m. The legacy drew a 120 × 40 m box
// turned by 0.38 rad. Here the walls stand on the OSM outline (way 24981342, about 108 × 83 m) and the wave of the
// legacy runs along its long side, its east end to the east. Brick and glass have tokens of their own.

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Shape,
  ShapeUtils,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Layer, Tokens } from "./layer";

/** A tower (round, pointed) or a block (on the axes of the church), in scene metres. */
export interface Part {
  kind: "tower" | "block";
  name: string;
  x: number;
  y: number;
  base: number;
  top: number;
  /** Tower: radius at the base. */
  r?: number;
  /** Block: size across (towards the Nativity facade) and along the nave (towards the apse). */
  w?: number;
  d?: number;
}

/** Side naves, the height the outline is raised to. */
const BODY_M = 30;

/** Unit vectors of the church in scene metres: t across towards the Nativity facade (NE), n along the nave towards the apse (NW). */
function axes(ring: number[]): { t: [number, number]; n: [number, number] } {
  // The Eixample grid: direction of the longest edge, taken modulo 90°.
  let best = 0;
  let angle = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const dx = ring[i + 2] - ring[i];
    const dy = ring[i + 3] - ring[i + 1];
    const len = Math.hypot(dx, dy);
    if (len > best) [best, angle] = [len, Math.atan2(dy, dx)];
  }
  const dirs: [number, number][] = [0, 1, 2, 3].map((k) => [Math.cos(angle + (k * Math.PI) / 2), Math.sin(angle + (k * Math.PI) / 2)]);
  const closest = (bx: number, by: number) => dirs.reduce((a, b) => (b[0] * bx + b[1] * by > a[0] * bx + a[1] * by ? b : a));
  return { t: closest(1, 1), n: closest(-1, 1) };
}

/** Towers and blocks of the Sagrada Família on its OSM outline. */
export function sagradaParts(ring: number[]): Part[] {
  const { t, n } = axes(ring);
  let cx = 0;
  let cy = 0;
  const pts = (ring.length - 2) / 2;
  for (let i = 0; i < ring.length - 2; i += 2) [cx, cy] = [cx + ring[i] / pts, cy + ring[i + 1] / pts];
  const ts: number[] = [];
  const ns: number[] = [];
  for (let i = 0; i < ring.length; i += 2) {
    ts.push((ring[i] - cx) * t[0] + (ring[i + 1] - cy) * t[1]);
    ns.push((ring[i] - cx) * n[0] + (ring[i + 1] - cy) * n[1]);
  }
  const [tMin, tMax, nMin, nMax] = [Math.min(...ts), Math.max(...ts), Math.min(...ns), Math.max(...ns)];
  const t0 = (tMin + tMax) / 2;
  // The crossing lies 54 m before the end of the apse, on the line of the six pillars of the Passion facade in OSM
  // (rings of relation 9194723). The Glory facade at the other end keeps 15 m for its steps.
  const nC = nMax - 54;
  const at = (u: number, v: number) => ({ x: cx + u * t[0] + v * n[0], y: cy + u * t[1] + v * n[1] });
  const tower = (name: string, u: number, v: number, base: number, top: number, r: number): Part => ({ kind: "tower", name, ...at(u, v), base, top, r });
  const block = (name: string, u: number, v: number, w: number, d: number, top: number, base = 0): Part => ({ kind: "block", name, ...at(u, v), base, top, w, d });
  const naveFrom = nMin + 15;
  return [
    block("nave", t0, (naveFrom + nC) / 2, 22, nC - naveFrom, 45),
    block("transept", t0, nC, tMax - tMin - 16, 22, 45),
    block("crossing", t0, nC, 22, 22, 60),
    block("apse", t0, nC + 30, 26, 26, 75),
    // Steep gables of the Passion (south west) and Nativity (north east) facades, between their four towers.
    block("gable", tMin + 3, nC, 3, 24, 72, BODY_M),
    block("gable", tMax - 3, nC, 3, 24, 66, BODY_M),
    tower("jesus", t0, nC, 60, 172.5, 9),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => tower("evangelist", t0 + 13 * a, nC + 13 * b, 45, 135, 5.5))),
    tower("mary", t0, nC + 30, 75, 138, 6.5),
    // Four apostles at each end of the transept: Passion to the south west, Nativity to the north east. The two in the
    // middle of each group stand higher than the two outside, as on both facades.
    ...[-12, -4, 4, 12].map((v) => tower("apostle", tMin + 6, nC + v, 0, Math.abs(v) < 8 ? 110 : 102, 4)),
    ...[-12, -4, 4, 12].map((v) => tower("apostle", tMax - 6, nC + v, 0, Math.abs(v) < 8 ? 100 : 92, 4)),
  ];
}

/** Which token paints a run of vertices, and which part of the model it is. */
export interface ColorRange {
  key: string;
  part: string;
  start: number;
  count: number;
  /** Surface of this run, instead of the one of its token in GRAIN. */
  grain?: [number, number, number, number];
}

/** A model: one geometry, not indexed, with a colour attribute, and the runs of vertices per token. */
export interface Model {
  geometry: BufferGeometry;
  ranges: ColorRange[];
}

/** Sides of the round towers and blocks. */
const SIDES = 16;
/** Tower outline from the foot (0) to where the tip starts (1), as part of the height and of the radius: almost
 * straight below, a long pointed curve above. */
const BODY: [number, number][] = [[0, 1], [0.4, 0.94], [0.6, 0.84], [0.72, 0.7], [0.82, 0.53], [0.9, 0.36], [0.96, 0.2], [1, 0.08]];
/** Mosaic tip of an apostle tower, a bulb on the point. Height as part of the tower height. */
const TIP_H = 0.14;
const TIP: [number, number][] = [[0, 0.08], [0.2, 0.42], [0.42, 0.52], [0.64, 0.4], [0.84, 0.16], [1, 0]];
/** Point of the Evangelist, Mary and Jesus towers above the outline. */
const POINT: [number, number][] = [[0, 0.08], [1, 0]];
/** Cross on the Jesus tower, its top is the 172.5 m of the tower. Arms to four sides. */
const CROSS_H = 15;
/** Star on the Mary tower, 7 m across, its top is the top of the tower. */
const STAR_R = 3.5;
/** Pitched roofs of nave and transept, height of the ridge above the vault. */
const ROOF_M = 28;

export function lathe(profile: [number, number][], r: number, h: number): BufferGeometry {
  return new LatheGeometry(profile.map(([f, k]) => new Vector2(Math.max(k * r, 0.01), f * h)), SIDES);
}

/** Triangle of width w and height h in x and y, extruded by len along z, centred on x and z, standing on y = 0. */
export function prism(w: number, h: number, len: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.lineTo(-w / 2, 0);
  return new ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

export function flat(g: BufferGeometry): BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  if (f !== g) g.dispose();
  f.clearGroups();
  for (const name of Object.keys(f.attributes)) if (name !== "position" && name !== "normal") f.deleteAttribute(name);
  return f;
}

/** Twelve points on the directions of the corners of an icosahedron, around a small core. Centred on 0. */
function star(): BufferGeometry {
  const ico = new IcosahedronGeometry(1, 0);
  const pos = ico.getAttribute("position");
  const dirs: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const d = new Vector3().fromBufferAttribute(pos, i).normalize();
    if (!dirs.some((o) => o.distanceTo(d) < 1e-3)) dirs.push(d);
  }
  ico.dispose();
  const up = new Vector3(0, 1, 0);
  const len = STAR_R - 1;
  const parts = [
    new IcosahedronGeometry(1.4, 0),
    ...dirs.map((d) => new ConeGeometry(0.7, len, 4, 1).translate(0, 1 + len / 2, 0).applyQuaternion(new Quaternion().setFromUnitVectors(up, d))),
  ].map(flat);
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

/** Joins flat() pieces to one model and frees them. */
export function toModel(pieces: readonly { g: BufferGeometry; key: string; part: string }[]): Model {
  const ranges: ColorRange[] = [];
  let at = 0;
  for (const { g, key, part } of pieces) {
    const count = g.getAttribute("position").count;
    ranges.push({ key, part, start: at, count });
    at += count;
  }
  const geometry = mergeGeometries(pieces.map((p) => p.g))!;
  for (const p of pieces) p.g.dispose();
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(at * 3), 3));
  return { geometry, ranges };
}

/** The Sagrada Família with a colour per vertex (package 043). */
export function sagradaModel(ring: number[]): Model {
  const { t } = axes(ring);
  const angle = Math.atan2(t[1], t[0]);
  const pieces: { g: BufferGeometry; key: string; part: string }[] = [];
  // Built around the origin on the axes of the church (local x along t, local z against n), then turned and moved.
  const put = (g: BufferGeometry, p: { x: number; y: number }, y: number, key: string, part: string) =>
    pieces.push({ g: flat(g.rotateY(angle).translate(p.x, y, -p.y)), key, part });

  const shape = new Shape();
  for (let i = 0; i < ring.length - 2; i += 2) (i ? shape.lineTo : shape.moveTo).call(shape, ring[i], ring[i + 1]);
  pieces.push({ g: flat(new ExtrudeGeometry(shape, { depth: BODY_M, bevelEnabled: false }).rotateX(-Math.PI / 2)), key: "landmark", part: "body" });

  let flag = 0;
  for (const p of sagradaParts(ring)) {
    const h = p.top - p.base;
    if (p.kind === "block") {
      if (p.name === "crossing" || p.name === "apse") {
        put(new CylinderGeometry(p.w! / 2, p.w! / 2, h, SIDES, 1).translate(0, h / 2, 0), p, p.base, "landmark", p.name);
      } else if (p.name === "gable") {
        put(prism(p.d!, h, p.w!).rotateY(Math.PI / 2), p, p.base, "landmark", p.name);
      } else {
        put(new BoxGeometry(p.w!, h, p.d!).translate(0, h / 2, 0), p, p.base, "landmark", p.name);
        // Nave: ridge along the nave (local z). Transept: ridge across (local x).
        const roof = p.name === "nave" ? prism(p.w!, ROOF_M, p.d!) : prism(p.d!, ROOF_M, p.w!).rotateY(Math.PI / 2);
        put(roof, p, p.top, "landmark", "roof");
      }
      continue;
    }
    const r = p.r!;
    if (p.name === "apostle") {
      const tip = h * TIP_H;
      put(lathe(BODY, r, h - tip), p, p.base, "landmark", p.name);
      put(lathe(TIP, r, tip), p, p.top - tip, `flag-${(flag++ % 4) + 1}`, "tip");
    } else if (p.name === "jesus") {
      const body = h - CROSS_H;
      put(lathe(BODY, r, body * 0.9), p, p.base, "landmark", p.name);
      put(lathe(POINT, r, body * 0.1 + 1), p, p.base + body * 0.9, "landmark", p.name);
      const arms = [new BoxGeometry(1.6, CROSS_H, 1.6).translate(0, CROSS_H / 2, 0), new BoxGeometry(9, 1.6, 1.6).translate(0, CROSS_H * 0.68, 0), new BoxGeometry(1.6, 1.6, 9).translate(0, CROSS_H * 0.68, 0)].map(flat);
      put(mergeGeometries(arms)!, p, p.top - CROSS_H, "building", "cross");
      for (const a of arms) a.dispose();
    } else if (p.name === "mary") {
      const body = h - 2 * STAR_R;
      put(lathe(BODY, r, body * 0.9), p, p.base, "landmark", p.name);
      put(lathe(POINT, r, body * 0.1 + 1), p, p.base + body * 0.9, "landmark", p.name);
      put(star(), p, p.top - STAR_R, "building", "star");
    } else {
      put(lathe(BODY, r, h * 0.9), p, p.base, "landmark", p.name);
      put(lathe(POINT, r, h * 0.1), p, p.base + h * 0.9, "landmark", p.name);
    }
  }

  return toModel(pieces);
}

/** The model geometry alone. */
export function sagradaGeometry(ring: number[]): BufferGeometry {
  return sagradaModel(ring).geometry;
}

/** Height of the brick warehouse (legacy). */
const BRICK_M = 37;
/** Roof of the glass top along the building, as in the legacy: position from -58 (west end) to 58 (east end), height in m. */
export const ELPHI_WAVE: readonly (readonly [number, number])[] = [[-58, 86], [-50, 95], [-36, 88], [-20, 104], [-4, 94], [14, 108], [30, 90], [44, 97], [58, 84]];

/** Direction of the long side of the smallest rectangle around the outline, pointing east. Unit vector in scene metres. */
export function longAxis(ring: number[]): [number, number] {
  let best = Infinity;
  let axis: [number, number] = [1, 0];
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const len = Math.hypot(ring[i + 2] - ring[i], ring[i + 3] - ring[i + 1]);
    if (len < 1e-6) continue;
    const a: [number, number] = [(ring[i + 2] - ring[i]) / len, (ring[i + 3] - ring[i + 1]) / len];
    const us: number[] = [];
    const vs: number[] = [];
    for (let j = 0; j < ring.length; j += 2) {
      us.push(ring[j] * a[0] + ring[j + 1] * a[1]);
      vs.push(ring[j + 1] * a[0] - ring[j] * a[1]);
    }
    const [lu, lv] = [Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)];
    if (lu * lv < best) [best, axis] = [lu * lv, lu >= lv ? a : [-a[1], a[0]]];
  }
  return axis[0] < 0 ? [-axis[0], -axis[1]] : axis;
}

type P2 = [number, number];
type P3 = [number, number, number];

/** The Elbphilharmonie on its OSM outline: brick walls, glass walls and the wavy glass roof (package 067). */
export function elphiModel(ring: number[]): Model {
  const pts: P2[] = [];
  for (let i = 0; i < ring.length - 2; i += 2) pts.push([ring[i], ring[i + 1]]);
  const ax = longAxis(ring);
  const along = (p: P2) => p[0] * ax[0] + p[1] * ax[1];
  const [u0, u1] = [Math.min(...pts.map(along)), Math.max(...pts.map(along))];
  const knots = ELPHI_WAVE.map(([x, h]) => [u0 + ((x + 58) / 116) * (u1 - u0), h] as P2);
  const roof = (p: P2) => {
    const u = along(p);
    let k = 1;
    while (k < knots.length - 1 && u > knots[k][0]) k++;
    const [[a, ha], [b, hb]] = [knots[k - 1], knots[k]];
    return ha + Math.min(1, Math.max(0, (u - a) / (b - a))) * (hb - ha);
  };
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const turn = area > 0 ? 1 : -1;
  const at = (p: P2, h: number): P3 => [p[0], h, -p[1]];
  // A triangle turned so that it faces `face` (scene x, height, scene -y).
  const tri = (out: number[], a: P3, b: P3, c: P3, face: P3) => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const dot = (uy * vz - uz * vy) * face[0] + (uz * vx - ux * vz) * face[1] + (ux * vy - uy * vx) * face[2];
    out.push(...a, ...(dot < 0 ? c : b), ...(dot < 0 ? b : c));
  };
  const quad = (out: number[], s: P2, e: P2, sLo: number, eLo: number, sHi: number, eHi: number, face: P3) => {
    tri(out, at(s, sLo), at(e, eLo), at(e, eHi), face);
    tri(out, at(s, sLo), at(e, eHi), at(s, sHi), face);
  };

  const brick: number[] = [];
  const glass: number[] = [];
  // Walls, split where the roof bends, so the glass follows the wave exactly.
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    const face: P3 = [turn * (q[1] - p[1]), 0, turn * (q[0] - p[0])];
    const [up, uq] = [along(p), along(q)];
    const ts = [0, ...knots.map(([u]) => (u - up) / (uq - up)).filter((t) => t > 1e-9 && t < 1 - 1e-9).sort((a, b) => a - b), 1];
    for (let k = 1; k < ts.length; k++) {
      const s: P2 = [p[0] + ts[k - 1] * (q[0] - p[0]), p[1] + ts[k - 1] * (q[1] - p[1])];
      const e: P2 = [p[0] + ts[k] * (q[0] - p[0]), p[1] + ts[k] * (q[1] - p[1])];
      quad(brick, s, e, 0, 0, BRICK_M, BRICK_M, face);
      quad(glass, s, e, BRICK_M, BRICK_M, roof(s), roof(e), face);
    }
  }
  // Roof: the outline cut into strips between the bends, each strip flat in itself.
  const clip = (poly: P2[], keep: (p: P2) => number): P2[] => {
    const out: P2[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [prev, cur] = [poly[(i + poly.length - 1) % poly.length], poly[i]];
      const [dp, dc] = [keep(prev), keep(cur)];
      const cut = (): P2 => {
        const t = dp / (dp - dc);
        return [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])];
      };
      if (dc >= 0) {
        if (dp < 0) out.push(cut());
        out.push(cur);
      } else if (dp >= 0) out.push(cut());
    }
    return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 1e-6);
  };
  for (let k = 1; k < knots.length; k++) {
    const strip = clip(clip(pts, (p) => along(p) - knots[k - 1][0]), (p) => knots[k][0] - along(p));
    if (strip.length < 3) continue;
    for (const [a, b, c] of ShapeUtils.triangulateShape(strip.map(([x, y]) => new Vector2(x, y)), [])) {
      tri(glass, at(strip[a], roof(strip[a])), at(strip[b], roof(strip[b])), at(strip[c], roof(strip[c])), [0, 1, 0]);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([...brick, ...glass]), 3));
  geometry.computeVertexNormals();
  const [nb, ng] = [brick.length / 3, glass.length / 3];
  geometry.setAttribute("color", new BufferAttribute(new Float32Array((nb + ng) * 3), 3));
  return {
    geometry,
    ranges: [
      { key: "landmark-brick", part: "warehouse", start: 0, count: nb },
      { key: "landmark-glass", part: "glass", start: nb, count: ng },
    ],
  };
}

/** Colours every run of vertices from its token. */
export function paintModel(geometry: BufferGeometry, ranges: readonly ColorRange[], tokens: Tokens): void {
  const color = geometry.getAttribute("color") as BufferAttribute;
  const c = new Color();
  for (const r of ranges) {
    c.set(tokens[r.key]);
    for (let i = r.start; i < r.start + r.count; i++) color.setXYZ(i, c.r, c.g, c.b);
  }
  color.needsUpdate = true;
}

/**
 * Surface of each token, drawn in the shader without a triangle more: blocks of this width and height (m) that differ
 * this much in brightness, and for glass the dark line of a frame around each pane. A pattern that says "brick",
 * "stone" or "tiles", not the real joints. It fades out where a block gets smaller than a pixel.
 */
const GRAIN: Record<string, [number, number, number, number]> = {
  landmark: [2, 0.9, 0.1, 0],
  "landmark-red": [1.2, 0.45, 0.16, 0],
  "landmark-brick": [1.2, 0.45, 0.16, 0],
  "landmark-glass": [1.8, 3.4, 0.1, 1],
  "landmark-iron": [1, 1, 0, 0],
  "landmark-blue": [2.4, 1.2, 0.12, 0],
  building: [2.4, 1.2, 0.04, 0],
};
/** Everything else is mosaic: the tips of the Sagrada Família, tiles, the golden fish. */
const MOSAIC: [number, number, number, number] = [0.7, 0.7, 0.24, 0];

function grainAttribute(ranges: readonly ColorRange[], count: number): BufferAttribute {
  const a = new Float32Array(count * 4);
  for (const r of ranges) {
    const g = r.grain ?? GRAIN[r.key] ?? MOSAIC;
    for (let i = r.start; i < r.start + r.count; i++) a.set(g, i * 4);
  }
  return new BufferAttribute(a, 4);
}

/** Last value of a grain: blocks without panes, on walls whose direction does not shake from pixel to pixel (Arc de Triomf). */
export const STEADY = -1;
/** Surfaces of the Torre Glòries, last value of a grain: the first two are then the middle of the tower (scene x and z). */
export const TOWER_WALL = 2;
export const TOWER_DOME = 3;
/** Colours of its metal sheets from the ground up, the last two for single sheets and the windows (sights.ts). */
const SHEETS = ["landmark-red", "flag-1", "landmark-red", "landmark-blue", "flag-3", "landmark-blue", "landmark-glass", "landmark-gold", "landmark-iron"];

/**
 * Wall and dome of the Torre Glòries, round the middle of the tower, so nothing breaks at the edges of the triangles.
 * Every pattern fades to its mean colour before it gets smaller than a pixel. `facing`: 1 where the wall looks at the
 * camera, 0 at its outline.
 */
const TOWER = `
uniform vec3 sheets[${SHEETS.length}];
float roll(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
/** Slow noise between 0 and 1 around the tower, n knots per turn. */
float drift(vec2 at, float n) {
  vec2 i = floor(at), f = smoothstep(0.0, 1.0, fract(at));
  vec2 a = vec2(mod(i.x, n), i.y), b = vec2(mod(i.x + 1.0, n), i.y);
  return mix(mix(roll(a), roll(b), f.x), mix(roll(a + vec2(0.0, 1.0)), roll(b + vec2(0.0, 1.0)), f.x), f.y);
}
/** Share of a pixel under a line of width w around the whole numbers, px wide pixels. */
float line(float at, float w, float px) {
  float d = abs(fract(at + 0.5) - 0.5);
  return min(1.0, w / px) * (1.0 - smoothstep(0.5 * w, 0.5 * w + px, d));
}
/** Colour at place p of the row, 0 at the foot to 6 under the dome. Red goes over into blue at once, or softly for the mean. */
vec3 sheet(float p, float soft) {
  int i = int(min(p, 5.99));
  float f = min(p, 6.0) - float(i);
  if (i == 2) f = mix(step(0.5, f), f, soft);
  vec3 a = sheets[i], b = i == 5 ? mix(sheets[6], sheets[5], 0.4) : sheets[i + 1];
  // The two bright flag colours only by half, or they glow in the dark theme.
  if (i == 1 || i == 4) a = mix(a, b, 0.4);
  if (i == 0 || i == 3) b = mix(b, a, 0.4);
  return mix(a, b, f);
}
vec3 tower(vec3 spot, vec4 g, float facing, float gloss) {
  vec2 d = spot.xz - g.xy;
  // Turns round the tower, and its size in a pixel without the jump behind the tower.
  float turn = atan(d.y, d.x) / 6.2831853;
  float step1 = max(min(fwidth(turn), fwidth(atan(-d.y, -d.x) / 6.2831853)), 1e-6);
  float step2 = max(fwidth(spot.y), 1e-5);
  vec3 glass = sheets[6];
  float edge = pow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.5);
  if (g.w > 2.5) {
    // 26 meridians, a parallel every 1.85 m, a pane between them.
    vec2 at = vec2(turn * 26.0, (spot.y - 115.0) / 1.85);
    vec2 px = vec2(step1 * 26.0, step2 / 1.85);
    float seen = 1.0 - smoothstep(0.35, 0.9, max(px.x, px.y));
    float pane = roll(vec2(mod(floor(at.x), 26.0), floor(at.y)));
    vec3 c = mix(glass, sheets[5], 0.55 - 0.014 * at.y + 0.25 * (pane - 0.5) * seen);
    float bar = max(line(at.x, 0.07, px.x), line(at.y, 0.1, px.y));
    return mix(mix(c, glass, 0.5 * edge), 1.3 * glass, 0.8 * bar) + 0.3 * gloss;
  }
  // Sheets and windows on a grid of 92.5 cm, 127 of them round the foot.
  vec2 at = vec2(turn * 127.0, spot.y / 0.925);
  vec2 px = vec2(step1 * 127.0, step2 / 0.925);
  float seen = 1.0 - smoothstep(0.2, 0.7, max(px.x, px.y));
  vec2 cell = vec2(mod(floor(at.x), 127.0), floor(at.y));
  // Place in the row of colours: by height, in drifts, and by chance from sheet to sheet.
  float rise = clamp(spot.y / 20.0 + 2.2 * (drift(vec2(turn * 14.0, spot.y / 26.0), 14.0) - 0.5), 0.0, 6.0);
  float chance = 2.0 * roll(cell) - 1.0;
  vec3 one = sheet(clamp(rise + 0.5 * chance + 1.6 * chance * chance * chance, 0.0, 6.0), 0.0);
  one = mix(one, sheets[7], step(0.97, roll(cell + 29.0))) * (0.88 + 0.06 * floor(5.0 * roll(cell + 17.0)));
  vec3 all = sheet(rise, 1.0);
  one = mix(one, all, 0.4);
  // More windows to the north than to the south, 4,400 in all.
  float share = 0.28 - 0.1 * d.y / length(d);
  vec2 mid = abs(fract(at) - 0.5);
  float open = step(roll(cell + 41.0), share) * (1.0 - smoothstep(0.36, 0.36 + px.x, mid.x)) * (1.0 - smoothstep(0.36, 0.36 + px.y, mid.y));
  // Glass louvres in front, 1.2 m × 30 cm, some clearer than others, a fine shadow below each.
  vec2 lat = vec2(turn * 98.0, spot.y / 0.3);
  float near = 1.0 - smoothstep(0.3, 0.8, max(step1 * 98.0, step2 / 0.3));
  vec3 c = mix(mix(all, sheets[8], 0.3 * share), mix(one, sheets[8], (0.6 + 0.2 * near) * open), seen);
  float veil = 0.18 + 0.2 * (roll(vec2(mod(floor(lat.x), 98.0), floor(lat.y)) + 5.0) - 0.5) * near;
  c = mix(c, glass, veil + 0.45 * edge);
  return c * (1.1 - 0.16 * near * (1.0 - smoothstep(0.0, 0.35, fract(lat.y))) + 0.028 * near) + 0.3 * gloss;
}
`;

/** Draws the surfaces. Returns what gives the sheets of the tower their colours from the tokens. */
function drawGrain(m: MeshLambertMaterial): (tokens: Tokens) => void {
  const sheets = { value: SHEETS.map(() => new Color()) };
  m.onBeforeCompile = (s) => {
    s.uniforms.sheets = sheets;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 grain;\nvarying vec4 vGrain;\nvarying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;\nvGrain = grain;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vGrain;\nvarying vec3 vSpot;${TOWER}`).replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      if (vGrain.w > 1.5) {
        vec3 side = normalize(vNormal), eye = normalize(vViewPosition);
        float gloss = 0.0;
        #if NUM_DIR_LIGHTS > 0
        gloss = pow(max(dot(side, normalize(directionalLights[0].direction + eye)), 0.0), 40.0);
        #endif
        diffuseColor.rgb = tower(vSpot, vGrain, dot(side, eye), gloss);
      } else if (vGrain.z > 0.0) {
        vec3 face = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
        if (vGrain.w < 0.0) face = normalize(floor(32.0 * face + 0.5));
        vec2 at = abs(face.y) > 0.7 ? vSpot.xz : vec2(dot(vSpot.xz, normalize(vec2(-face.z, face.x) + 1e-5)), vSpot.y);
        at /= vGrain.xy;
        // Every second course starts half a block further, like in a wall.
        at.x += 0.5 * mod(floor(at.y), 2.0);
        vec2 px = max(fwidth(at), 1e-4);
        float seen = 1.0 - smoothstep(0.35, 0.9, max(px.x, px.y));
        vec2 cell = mod(floor(at), 289.0);
        float dice = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float shade = 1.0 + vGrain.z * (2.0 * dice - 1.0) * seen;
        vec2 edge = min(fract(at), 1.0 - fract(at));
        float frame = 1.0 - min(smoothstep(0.03, 0.03 + px.x, edge.x), smoothstep(0.02, 0.02 + px.y, edge.y));
        diffuseColor.rgb *= shade * (1.0 - 0.4 * max(vGrain.w, 0.0) * frame * seen);
      }`,
    );
  };
  return (tokens) => sheets.value.forEach((c, i) => c.set(tokens[SHEETS[i]]));
}

type Make = (ring: number[], holes?: number[][]) => Model;
const MODELS: Record<string, Make> = { "sagrada-familia": sagradaModel, elbphilharmonie: elphiModel };

/** All landmarks of the scene with a model, painted from the tokens. */
export function createLandmarks(list: readonly { key: string; ring: number[]; holes?: number[][] }[], makers = MODELS): Layer & { tops: number[] } {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const paintSheets = drawGrain(material);
  const group = new Group();
  const models: Model[] = [];
  /** Height of each entry of the list (m), 0 without a model. */
  const tops: number[] = list.map(() => 0);
  for (const [i, l] of list.entries()) {
    const make = makers[l.key];
    if (!make) continue;
    const model = make(l.ring, l.holes);
    models.push(model);
    model.geometry.setAttribute("grain", grainAttribute(model.ranges, model.geometry.getAttribute("position").count));
    model.geometry.computeBoundingBox();
    tops[i] = model.geometry.boundingBox!.max.y;
    const mesh = new Mesh(model.geometry, material);
    mesh.renderOrder = 3;
    group.add(mesh);
  }
  return {
    object: group,
    tops,
    setColors(tokens) {
      for (const m of models) paintModel(m.geometry, m.ranges, tokens);
      paintSheets(tokens);
    },
    dispose() {
      for (const m of models) m.geometry.dispose();
      material.dispose();
    },
  };
}
