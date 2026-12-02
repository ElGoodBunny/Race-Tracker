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
const ROOF_M = 20;

function lathe(profile: [number, number][], r: number, h: number): BufferGeometry {
  return new LatheGeometry(profile.map(([f, k]) => new Vector2(Math.max(k * r, 0.01), f * h)), SIDES);
}

/** Triangle of width w and height h in x and y, extruded by len along z, centred on x and z, standing on y = 0. */
function prism(w: number, h: number, len: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.lineTo(-w / 2, 0);
  return new ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

function flat(g: BufferGeometry): BufferGeometry {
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

/** The model geometry alone. */
export function sagradaGeometry(ring: number[]): BufferGeometry {
  return sagradaModel(ring).geometry;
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

const MODELS: Record<string, (ring: number[]) => Model> = { "sagrada-familia": sagradaModel };

/** All landmarks of the scene with a model, painted from the tokens. */
export function createLandmarks(list: readonly { key: string; ring: number[] }[]): Layer {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const group = new Group();
  const models: Model[] = [];
  for (const l of list) {
    const make = MODELS[l.key];
    if (!make) continue;
    const model = make(l.ring);
    models.push(model);
    const mesh = new Mesh(model.geometry, material);
    mesh.renderOrder = 3;
    group.add(mesh);
  }
  return {
    object: group,
    setColors(tokens) {
      for (const m of models) paintModel(m.geometry, m.ranges, tokens);
    },
    dispose() {
      for (const m of models) m.geometry.dispose();
      material.dispose();
    },
  };
}
