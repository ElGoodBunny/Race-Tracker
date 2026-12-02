// Landmarks with a model of their own (docs/tasks/042-claude-sagrada.md, step 14). Their OSM block is left out of the
// buildings when the scene is built (LANDMARK_OSM in osm.ts), the OSM outline comes along as footprint.
// One mesh per landmark in the building colour, drawn like the buildings.
//
// Sagrada Família. From the English Wikipedia article "Sagrada Família" (wikitext read 02.12.2026): Jesus tower
// 172.5 m, finished 2026; central nave vault 45 m, side naves 30 m, central vault 60 m, apse vault 75 m; length 90 m,
// width 60 m; fourteen spires stand (8 apostles, 4 Evangelists, Mary, Jesus), the Glory facade is unfinished.
// The article gives no heights for the other towers, only their order (apostles, Evangelists, Mary, Jesus). Those
// heights and where exactly the towers and blocks stand are an approximation on the axes of the OSM outline.

import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshLambertMaterial, Shape } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Layer } from "./layer";

/** A tower (8 sided, pointed) or a block (box on the axes of the church), in scene metres. */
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
  const block = (name: string, u: number, v: number, w: number, d: number, top: number): Part => ({ kind: "block", name, ...at(u, v), base: 0, top, w, d });
  const naveFrom = nMin + 15;
  return [
    block("nave", t0, (naveFrom + nC) / 2, 22, nC - naveFrom, 45),
    block("transept", t0, nC, tMax - tMin - 16, 22, 45),
    block("crossing", t0, nC, 22, 22, 60),
    block("apse", t0, nC + 30, 24, 30, 75),
    tower("jesus", t0, nC, 60, 172.5, 9),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => tower("evangelist", t0 + 13 * a, nC + 13 * b, 45, 135, 5.5))),
    tower("mary", t0, nC + 30, 75, 138, 6.5),
    // Four apostles at each end of the transept: Passion to the south west, Nativity to the north east.
    ...[-12, -4, 4, 12].map((v) => tower("apostle", tMin + 6, nC + v, 0, 110, 4)),
    ...[-12, -4, 4, 12].map((v) => tower("apostle", tMax - 6, nC + v, 0, 100, 4)),
  ];
}

/** The model as one geometry in three.js coordinates (x east, y up, z south), not indexed. */
export function sagradaGeometry(ring: number[]): BufferGeometry {
  const { t } = axes(ring);
  const shape = new Shape();
  for (let i = 0; i < ring.length - 2; i += 2) (i ? shape.lineTo : shape.moveTo).call(shape, ring[i], ring[i + 1]);
  const parts: BufferGeometry[] = [new ExtrudeGeometry(shape, { depth: BODY_M, bevelEnabled: false }).rotateX(-Math.PI / 2)];
  for (const p of sagradaParts(ring)) {
    const h = p.top - p.base;
    const g =
      p.kind === "tower"
        ? new CylinderGeometry(0.8, p.r!, h, 8, 1)
        : new BoxGeometry(p.w!, h, p.d!).rotateY(Math.atan2(t[1], t[0]));
    parts.push(g.translate(p.x, p.base + h / 2, -p.y));
  }
  const flat = parts.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    f.clearGroups();
    return f;
  });
  const merged = mergeGeometries(flat)!;
  for (const g of new Set([...parts, ...flat])) g.dispose();
  return merged;
}

const MODELS: Record<string, (ring: number[]) => BufferGeometry> = { "sagrada-familia": sagradaGeometry };

/** All landmarks of the scene with a model, in the building colour. */
export function createLandmarks(list: readonly { key: string; ring: number[] }[]): Layer {
  const material = new MeshLambertMaterial({ flatShading: true });
  const group = new Group();
  for (const l of list) {
    const model = MODELS[l.key];
    if (!model) continue;
    const mesh = new Mesh(model(l.ring), material);
    mesh.renderOrder = 3;
    group.add(mesh);
  }
  return {
    object: group,
    setColors(tokens) {
      material.color.set(tokens.building);
    },
    dispose() {
      for (const m of group.children) (m as Mesh).geometry.dispose();
      material.dispose();
    },
  };
}
