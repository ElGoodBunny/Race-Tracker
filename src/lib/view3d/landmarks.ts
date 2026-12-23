// Landmarks with a model of their own (docs/tasks/042-claude-sagrada.md, step 14). Their OSM block is left out of the
// buildings when the scene is built (LANDMARK_OSM in osm.ts), the OSM outline comes along as footprint.
// One mesh per landmark with a colour per vertex, painted from the tokens (package 043), some pieces from a mix of two
// (package 086). The Sagrada Família has a second mesh for close up (package 082), only one of the two is drawn.
//
// Sagrada Família. From the English Wikipedia article "Sagrada Família" (wikitext read 02.12.2026): Jesus tower
// 172.5 m, finished 2026; central nave vault 45 m, side naves 30 m, central vault 60 m, apse vault 75 m; length 90 m,
// width 60 m; fourteen spires stand (8 apostles, 4 Evangelists, Mary, Jesus), the Glory facade is unfinished.
// The article gives no heights for the other towers, only their order (apostles, Evangelists, Mary, Jesus), and gives
// the star on the Mary tower as twelve pointed and 7 m across. The bell towers stand and end as on photos, see below. The
// shape of the middle towers, the cross, the roofs and the gables are an approximation on the axes of the OSM outline.
//
// Sagrada Família close up (package 082), a second model with what stands at the end of 2026. Read on 23.12.2026, "B" are
// the booklets on sagradafamilia.org (B10 of 27.02.2026), "WP" is the article above:
//   State: Jesus tower complete since 20.02.2026 (WP), of the Glory facade only the base pillars (domusweb.it 15.07.2026),
//     north sacristy, lanterns on the roofs and the four Glory towers still to come (ara.cat 06/2026), chapel of the
//     Assumption under construction until 2027 (ara.cat). None of these is drawn, except the pillars
//   Towers: Evangelists 135 m, Mary 138 m, Jesus 172.5 m, Mary and Jesus about 18 m across, bridges at 85 m, 12 ribs on
//     the Nativity and 14 on the Passion bell towers, square foot, 12, 14 and 8 paraboloids for Jesus, Mary and the
//     Evangelists (B10)
//   Cross: 17 m high, 13.5 m wide, lower arm 7.25 m, core 4.7 m, arms 4.4 × 4.5 m, eight corners inside and four outside,
//     white glazed ceramic and glass (sagradafamilia.org, blog.sagradafamilia.org)
//   Mary: stone crown 6 m with twelve iron stars, shaft 18 m in white and blue mosaic, star 7.5 m (sagradafamilia.org)
//   Evangelists: ox, lion, eagle, angel (B10), icosahedron in ochre and gold, white book, white wings 9 m (sagradafamilia.org)
//   Naves: 30, 45 and 60 m high (B9), bays of 7.5 m (B4), 90 × 60 m outside (WP), six pediments with a basket of
//     fruit on each side and which fruit stands where (B6, blog.sagradafamilia.org), grapes and wheat on the middle nave (B6)
//   Nativity facade: three portals framed by stalactites, two columns, trumpeting angels, cypress (B6), white doves
//     (blog.sagradafamilia.org), red tau cross (bluffton.edu). Passion facade: six columns that lean in, eighteen above
//     them, cross 7.5 × 4.25 m (B7), bridge with the bronze Ascension (WP)
//   Apse: seven chapels with three windows each, six buttresses, pinnacles almost 50 m high, built 1890 to 1893 (B5).
//     West sacristy: 43 m, 18.55 m square, twelve paraboloids, red ridges, bronze crown of 2 m (B10)
// Measured on photos (package 086): Google Landmarks Dataset v2, pictures from Wikimedia Commons taken before 2019, read
// on 23.12.2026. Four of the Nativity facade and one of the Passion facade, their cameras fitted to each other, scale from
// the inner Nativity tower of 107 m and the bay of 7.5 m. Good to about half a metre, on the Passion side to one or two:
//   Bell towers: 7.5 and 15 m to each side of the middle of the facade, tops 107 and 98.5 m, Passion 112 and 103 m. Louvres
//     over the upper 27 and 23 m of the shaft, a closed band, slots of 8 m, below that nearly closed. Tip of 23.3 m: grey
//     cone, red and white band, knob with a hole, neck, filled disc of 4 m with pale balls along the rim
//   Nave: rose of 5.2 m around 16.5 m, narrow windows from 21 to 24.4 m, aisle gables from 26.3 to 39.5 m, above them the
//     white gables up to 59.6 m, open under the tip, with an oval window around 41.3 m
//   Nativity facade: middle gable 39 m, opening 30 m, side gables 22 to 24 m, pinnacles 37 m, cypress from 48.8 to 61 m
//   Passion facade: roof over the columns up to about 33 m. Apse: stone spires up to 49.5 m
//   Colours: brightness of cones, louvres, facade, nave and gables, each against the closed band of the bell towers
// Where nave, apse, sacristy and cloister stand comes from the OSM outline (© OpenStreetMap contributors, ODbL). Neither
// text nor photo gives: which Evangelist stands where, height of the Passion gallery and the cloister, the lower half of
// the apse, number of windows, the exact curves, the colours of the middle towers. Those are approximations.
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
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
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
/** Where the middle of nave and apse lies in the OSM outline, this far to the north east of the middle of the outline. */
const NAVE_OFF_M = 2.4;

/**
 * Bell towers of the apostles, from the crossing: x towards the Nativity facade, z towards the Glory facade. Two pairs on
 * each facade with a wide gap between them, the inner towers higher. Louvres from `slats` on, the last 23.3 m are the tip.
 */
const BELLS = [-1, 1].flatMap((side) => [-15.3, -7.5, 7.5, 15.3].map((z) => {
  const inner = Math.abs(z) < 10;
  const top = side < 0 ? (inner ? 112 : 103) : inner ? 107 : 98.5;
  return { x: side < 0 ? -36.6 : 31.2, z, top, slats: top - (inner ? 50 : 46) };
}));
const BELL_R = 3.9;
const BELL_TIP_M = 23.3;
/** Outline of a bell tower up to its tip: height and radius. */
const bell = ({ top, slats }: { top: number; slats: number }): [number, number][] => {
  const tip = top - BELL_TIP_M;
  const at = (k: number) => slats + k * (tip - 2.8 - slats);
  return [[0, BELL_R], [slats - 11.7, BELL_R], [slats - 3.7, 3.8], [slats, 3.5], [at(0.4), 3.2], [at(0.75), 2.8], [at(1), 2.5], [tip, 2.35]];
};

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
  const t0 = (tMin + tMax) / 2 + NAVE_OFF_M;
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
    block("apse", t0, nC + 3 * BAY_M, 22, 22, 61),
    // Steep gables of the Passion (south west) and Nativity (north east) facades, between their four towers.
    block("gable", tMin + 3, nC, 3, 24, 72, BODY_M),
    block("gable", tMax - 3, nC, 3, 24, 66, BODY_M),
    tower("jesus", t0, nC, 60, 172.5, 9),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => tower("evangelist", t0 + 13 * a, nC + 13 * b, 45, 135, 5.5))),
    tower("mary", t0, nC + 3 * BAY_M, 45, 138, 9),
    ...BELLS.map(({ x, z, top }) => tower("apostle", t0 + x, nC - z, 0, top, BELL_R)),
  ];
}

/** Which token paints a run of vertices, and which part of the model it is. */
export interface ColorRange {
  key: string;
  /** A second token mixed in, and its share. */
  mix?: [string, number];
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

/** The triangles of a flat() geometry that pass, asked by their first corner. */
function pick(g: BufferGeometry, wanted: (i: number) => boolean): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, new BufferAttribute((a.array as Float32Array).filter((_, n) => wanted(3 * Math.floor(n / 9))), 3));
  return out;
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

/** A token, or two and the share of the second. */
type Paint = string | readonly [string, string, number];
interface Piece {
  g: BufferGeometry;
  key: string;
  part: string;
  mix?: [string, number];
}
const piece = (g: BufferGeometry, paint: Paint, part: string): Piece =>
  typeof paint === "string" ? { g, key: paint, part } : { g, key: paint[0], part, mix: [paint[1], paint[2]] };

/** Joins flat() pieces to one model and frees them. */
export function toModel(pieces: readonly Piece[]): Model {
  const ranges: ColorRange[] = [];
  let at = 0;
  for (const { g, ...rest } of pieces) {
    const count = g.getAttribute("position").count;
    ranges.push({ ...rest, start: at, count });
    at += count;
  }
  const geometry = mergeGeometries(pieces.map((p) => p.g))!;
  for (const p of pieces) p.g.dispose();
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(at * 3), 3));
  return { geometry, ranges };
}

/* Stone and colours of the Sagrada Família, both models. */
const STONE = "landmark";
const OLD = "landmark-old";
const NEW = "landmark-new";
const GLAZE = "landmark-glaze";
const RED = "landmark-red";
const NAVE: Paint = [STONE, NEW, 0.5];
/** Tips of the bell towers, Nativity and Passion: cone, red and white band, filled disc. */
const tipPaint = (passion: boolean): Record<"cone" | "band" | "disc", Paint> => ({
  cone: passion ? [STONE, GLAZE, 0.2] : [GLAZE, OLD, 0.6],
  band: [RED, GLAZE, 0.5],
  disc: [RED, NEW, 0.55],
});

/** The Sagrada Família with a colour per vertex (package 043). */
export function sagradaModel(ring: number[]): Model {
  const { t } = axes(ring);
  const angle = Math.atan2(t[1], t[0]);
  const parts = sagradaParts(ring);
  const pieces: Piece[] = [];
  // Built around the origin on the axes of the church (local x along t, local z against n), then turned and moved.
  const put = (g: BufferGeometry, p: { x: number; y: number }, y: number, paint: Paint, part: string) =>
    pieces.push(piece(flat(g.rotateY(angle).translate(p.x, y, -p.y)), paint, part));

  const shape = new Shape();
  for (let i = 0; i < ring.length - 2; i += 2) (i ? shape.lineTo : shape.moveTo).call(shape, ring[i], ring[i + 1]);
  const body = flat(new ExtrudeGeometry(shape, { depth: BODY_M, bevelEnabled: false }).rotateX(-Math.PI / 2));
  // Its walls at the Nativity facade and around the apse are of the old stone, as close up.
  const [at, normal, jesus] = [body.getAttribute("position"), body.getAttribute("normal"), parts.find((p) => p.name === "jesus")!];
  const old = (i: number) => {
    const middle = (of: (k: number) => number) => (Math.min(of(i), of(i + 1), of(i + 2)) + Math.max(of(i), of(i + 1), of(i + 2))) / 2;
    const [dx, dz] = [middle((k) => at.getX(k)) - jesus.x, middle((k) => at.getZ(k)) + jesus.y];
    const [x, z] = [dx * t[0] - dz * t[1], dx * t[1] + dz * t[0]];
    return Math.abs(normal.getY(i)) < 0.5 && (x > 28 ? z < 19 : x > -22 && z < -17);
  };
  for (const [paint, wanted] of [[NAVE, false], [OLD, true]] as const) pieces.push(piece(pick(body, (i) => old(i) === wanted), paint, "body"));
  body.dispose();

  let bells = 0;
  let gables = 0;
  for (const p of parts) {
    const h = p.top - p.base;
    if (p.kind === "block") {
      if (p.name === "crossing" || p.name === "apse") {
        put(new CylinderGeometry(p.w! / 2, p.w! / 2, h, SIDES, 1).translate(0, h / 2, 0), p, p.base, STONE, p.name);
      } else if (p.name === "gable") {
        // First the Passion facade, then the Nativity facade in its darker stone.
        put(prism(p.d!, h, p.w!).rotateY(Math.PI / 2), p, p.base, gables++ ? OLD : STONE, p.name);
      } else {
        put(new BoxGeometry(p.w!, h, p.d!).translate(0, h / 2, 0), p, p.base, NAVE, p.name);
        // Nave: ridge along the nave (local z). Transept: ridge across (local x).
        const roof = p.name === "nave" ? prism(p.w!, ROOF_M, p.d!) : prism(p.d!, ROOF_M, p.w!).rotateY(Math.PI / 2);
        put(roof, p, p.top, NAVE, "roof");
      }
      continue;
    }
    const r = p.r!;
    if (p.name === "apostle") {
      const b = BELLS[bells++];
      const paint = tipPaint(b.x < 0);
      const turned = (profile: [number, number][]) => new LatheGeometry(profile.map(([y, k]) => new Vector2(k, y)), SIDES);
      put(turned(bell(b)), p, 0, b.x < 0 ? STONE : OLD, p.name);
      const tip = p.top - BELL_TIP_M;
      put(turned([[0, 2.5], [9.7, 1.15]]), p, tip, paint.cone, "cone");
      put(turned([[9.7, 1.1], [14.5, 1.3], [19.5, 0.6]]), p, tip, paint.band, "band");
      put(turned([[19.5, 0.3], [21.4, 1.9], [BELL_TIP_M, 0.2]]).scale(0.4, 1, 1), p, tip, paint.disc, "disc");
    } else if (p.name === "jesus") {
      const body = h - CROSS_H;
      put(lathe(BODY, r, body * 0.9), p, p.base, NEW, p.name);
      put(lathe(POINT, r, body * 0.1 + 1), p, p.base + body * 0.9, NEW, p.name);
      const arms = [new BoxGeometry(1.6, CROSS_H, 1.6).translate(0, CROSS_H / 2, 0), new BoxGeometry(9, 1.6, 1.6).translate(0, CROSS_H * 0.68, 0), new BoxGeometry(1.6, 1.6, 9).translate(0, CROSS_H * 0.68, 0)].map(flat);
      put(mergeGeometries(arms)!, p, p.top - CROSS_H, "building", "cross");
      for (const a of arms) a.dispose();
    } else if (p.name === "mary") {
      const body = h - 2 * STAR_R;
      put(lathe(BODY, r, body * 0.9), p, p.base, NEW, p.name);
      put(lathe(POINT, r, body * 0.1 + 1), p, p.base + body * 0.9, NEW, p.name);
      put(star(), p, p.top - STAR_R, "building", "star");
    } else {
      put(lathe(BODY, r, h * 0.9), p, p.base, NEW, p.name);
      put(lathe(POINT, r, h * 0.1), p, p.base + h * 0.9, NEW, p.name);
    }
  }

  return toModel(pieces);
}

/** The model geometry alone. */
export function sagradaGeometry(ring: number[]): BufferGeometry {
  return sagradaModel(ring).geometry;
}

/* ---------- Sagrada Família close up (package 082) ---------- */

/** The base module of the church: one bay. */
const BAY_M = 7.5;

/**
 * What the shader draws on a wall (drawCarve): louvres between ribs, rhombs, round windows, two lancets under a rose,
 * tall slots, a rose window with twelve panes. SHADE: dark by the first number, uneven by the second.
 */
const SLATS = 1;
const RHOMB = 2;
const ROUND = 3;
const TRACERY = 4;
const SHADE = 5;
const SLOT = 6;
const ROSE = 7;

/**
 * Skin over rings of equally many points, bottom to top, with flat faces. at(ring, point, from) is the place in the pattern
 * of openings (column, row) on the strip that starts at ring `from`, kind(from) which one. `open`: the last point does not
 * join the first.
 */
function loft(rings: P3[][], at?: (i: number, j: number, from: number) => P2, kind: (i: number) => number = () => 0, open = false): BufferGeometry {
  const pos: number[] = [];
  const carve: number[] = [];
  const m = rings[0].length;
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < (open ? m - 1 : m); j++) {
    const k = kind(i);
    const corner = (r: number, c: number) => {
      pos.push(...rings[r][c % m]);
      carve.push(...(at ? at(r, c, i) : [0, 0]), k);
    };
    const same = (r: number) => rings[r][j].every((v, n) => Math.abs(v - rings[r][(j + 1) % m][n]) < 1e-6);
    if (!same(i)) [[i, j], [i + 1, j + 1], [i, j + 1]].forEach(([r, c]) => corner(r, c));
    if (!same(i + 1)) [[i, j], [i + 1, j], [i + 1, j + 1]].forEach(([r, c]) => corner(r, c));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("carve", new BufferAttribute(new Float32Array(carve), 3));
  g.computeVertexNormals();
  return g;
}

interface Skin {
  /** Ribs around the tower. Between two ribs the wall lies back by this share of the radius. */
  ribs: number;
  back: number;
  /** Openings: kind, height of one row, from this height up to this one. */
  open?: { kind: number; row: number; from: number; to: number }[];
  /** Light and dark patches on the wall without openings, and half as much shade on it below the first openings. */
  rough?: number;
  /** Square below this height, round from the second one on. */
  square?: [number, number];
  /** Wider across the nave (x) or along it (z). */
  sx?: number;
  sz?: number;
}

/** A tower with ribs. Profile: height and radius, bottom to top. */
function ribbed(profile: [number, number][], s: Skin): BufferGeometry {
  const n = 2 * s.ribs;
  const rings = profile.map(([y, r]) => {
    const q = s.square ? Math.min(1, Math.max(0, (s.square[1] - y) / (s.square[1] - s.square[0]))) : 0;
    return Array.from({ length: n }, (_, j): P3 => {
      const f = (j / n) * 2 * Math.PI;
      const [c, d] = [Math.cos(f), Math.sin(f)];
      const k = (1 - q) * (j % 2 ? 1 - s.back : 1) + q / Math.max(Math.abs(c), Math.abs(d));
      return [c * r * k * (s.sx ?? 1), y, d * r * k * (s.sz ?? 1)];
    });
  });
  const open = (i: number) => s.open?.find((o) => profile[i][0] >= o.from - 1e-6 && profile[i + 1][0] <= o.to + 1e-6);
  return loft(rings, (i, j, from) => {
    const o = open(from);
    const low = profile[from][0] < (s.open?.[0].from ?? Infinity) - 1e-6;
    return o ? [j / 2, (profile[i][0] - o.from) / o.row] : [low ? 0.5 * (s.rough ?? 0) : 0, s.rough ?? 0];
  }, (i) => open(i)?.kind ?? (s.rough ? SHADE : 0));
}

/** Wall panel w × h with cols × rows openings, standing on y = 0, facing z. The pattern starts at row `from`. */
function pane(w: number, h: number, cols: number, rows: number, kind: number, from = 0): BufferGeometry {
  const row = (y: number): P3[] => [[-w / 2, y, 0], [w / 2, y, 0]];
  return loft([row(h), row(0)], (i, j) => [j * cols, from + (1 - i) * rows], () => kind, true);
}

/** Leaning column: middle and radius from the foot up, cut level. */
function column(line: P3[], radii: number[], sides: number): BufferGeometry {
  return loft(line.map(([x, y, z], i) => Array.from({ length: sides }, (_, j): P3 => {
    const f = (j / sides) * 2 * Math.PI;
    return [x + Math.cos(f) * radii[i], y, z + Math.sin(f) * radii[i]];
  })));
}

/** Wall under a pointed line: foot and head at the sides (a, c) and in the middle (b, d). Facing z. */
function gableEnd(half: number, a: number, b: number, c: number, d: number): BufferGeometry {
  return loft([[[-half, c, 0], [0, d, 0], [half, c, 0]], [[-half, a, 0], [0, b, 0], [half, a, 0]]], undefined, undefined, true);
}

/** The whole piece this much darker, like a wall in the shade of what stands before it, and `rough`: with light and dark patches. */
function shaded(source: BufferGeometry, by: number, rough = 0): BufferGeometry {
  const g = flat(source);
  const n = g.getAttribute("position").count;
  return g.setAttribute("carve", new BufferAttribute(new Float32Array(3 * n).map((_, i) => [by, rough, SHADE][i % 3]), 3));
}

/** Rings around the upright axis with `sides` corners: height, radius. */
const turned = (sides: number, rings: P2[]) => loft(rings.map(([y, r]) => Array.from({ length: sides }, (_, j): P3 => {
  const f = (2 * Math.PI * (j + 0.5)) / sides;
  return [Math.cos(f) * r, y, Math.sin(f) * r];
})));

/** Rough stone: like turned(), with every corner a little out of place. */
const rubble = (sides: number, rings: P2[], seed: number) => shaded(loft(rings.map(([y, r], i) => Array.from({ length: sides }, (_, j): P3 => {
  const f = (2 * Math.PI * (j + 0.6 * dice(seed + 7 * i + 31 * j))) / sides;
  const k = r * (0.75 + 0.5 * dice(seed + 13 * i + 5 * j));
  return [Math.cos(f) * k, y, Math.sin(f) * k];
}))), 0.12, 0.5);

/** Two struts that lean against each other like an A, open between them. Half as wide as `half` at the foot, facing z. */
function struts(half: number, foot: number, head: number, thick: number, depth: number): BufferGeometry {
  const drop = (thick * (head - foot)) / half;
  const cut = (x: number, y: number, dx: number, dy: number): P3[] => [[x, y, depth], [x + dx, y - dy, depth], [x + dx, y - dy, 0], [x, y, 0]];
  return loft([cut(-half, foot, thick, 0), cut(0, head, 0, drop), cut(half, foot, -thick, 0)]);
}

/** Box standing on y = 0. */
const cuboid = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, h / 2, 0);
const ball = (r: number, y = 0) => new IcosahedronGeometry(r, 0).translate(0, y, 0);
/** Repeatable "random" number from 0 to 1. */
const dice = (n: number) => {
  const x = Math.imul(n + 7, 2654435761);
  return ((x ^ (x >>> 15)) >>> 8 & 1023) / 1023;
};
/** One piece from several, without openings. */
export const join = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts.map(flat))!;
  for (const p of parts) p.dispose();
  return g;
};

/** Takes one piece: paint, part, where its foot stands and how far it is turned around it. */
type Put = (g: BufferGeometry, paint: Paint, part: string, x?: number, y?: number, z?: number, turn?: number) => void;

/**
 * The Sagrada Família as it stands at the end of 2026, for the view from the course (packages 082 and 086). Built around the
 * crossing in metres: x towards the Nativity facade, z towards the Glory facade, so the apse is at negative z. At the end
 * it is turned onto the OSM outline.
 */
export function sagradaDetail(ring: number[]): Model {
  const { t } = axes(ring);
  const crossing = sagradaParts(ring).find((p) => p.name === "jesus")!;
  const pieces: Piece[] = [];
  const put: Put = (source, paint, part, x = 0, y = 0, z = 0, turn = 0) => {
    const carve = source.getAttribute("carve");
    const g = flat(source).rotateY(turn).translate(x, y, z);
    g.setAttribute("carve", carve ?? new BufferAttribute(new Float32Array(g.getAttribute("position").count * 3), 3));
    pieces.push(piece(g, paint, part));
  };
  naveAndTransept(put);
  middleTowers(put);
  bellTowers(put);
  nativityFacade(put);
  passionFacade(put);
  apseAndSacristy(put);
  cloister(put);
  const model = toModel(pieces);
  model.geometry.rotateY(Math.atan2(t[1], t[0])).translate(crossing.x, 0, -crossing.y);
  return model;
}

/** Side walls of the aisles, half the width of the middle nave, first and last metre of the five bays. */
const AISLE_X = 23;
const NAVE_X = 8.2;
const NAVE_FROM = 2 * BAY_M;
const NAVE_TO = 7 * BAY_M;
/** Top of the aisle wall, there the gables begin. */
const EAVES = 26.3;
/** The transept from the Passion facade to the Nativity facade. */
const TRANSEPT: P2 = [-36, 31.5];
const WHITE: Paint = [GLAZE, NEW, 0.25];

/** Nave with lower aisles, transept and the end wall at the Glory facade. Every bay ends in a gable, below at the aisle and above it at the nave. */
function naveAndTransept(put: Put) {
  const [long, middle] = [NAVE_TO - NAVE_FROM, (NAVE_FROM + NAVE_TO) / 2];
  put(cuboid(2 * AISLE_X, EAVES, long), NAVE, "aisle", 0, 0, middle);
  put(cuboid(2 * NAVE_X, 47, long), NAVE, "nave", 0, 0, middle);
  const width = TRANSEPT[1] - TRANSEPT[0];
  put(cuboid(width, 31, 30), NAVE, "aisle", (TRANSEPT[0] + TRANSEPT[1]) / 2);
  put(cuboid(width, 47, 2 * NAVE_X), NAVE, "transept", (TRANSEPT[0] + TRANSEPT[1]) / 2);
  for (const x of [-30, -22.5, 22.5, 28]) put(prism(BAY_M, 11.5, 2 * NAVE_X + 0.4), NAVE, "pediment", x, 46.8);

  // One bay of an aisle, facing `turn`: windows, a rose of 5.2 m, a row of narrow windows, an open gable with a small
  // oval window and fruit on its tip.
  const bay = (x: number, z: number, turn: number, fruit: string) => {
    const on = (g: BufferGeometry, paint: Paint, part: string, y: number, out: number) => put(g, paint, part, x + out * Math.sin(turn), y, z + out * Math.cos(turn), turn);
    on(pane(5.6, 9, 2, 1, TRACERY), NAVE, "window", 4, 0.12);
    on(pane(5.6, 5.6, 1, 1, ROSE), NAVE, "rose", 13.7, 0.12);
    on(cuboid(BAY_M, 0.6, 0.6), NAVE, "aisle", 19.7, 0.2);
    on(pane(5.8, 3.4, 5, 0.66, SLOT, 0.34), NAVE, "window", 21.4, 0.12);
    on(struts(3.75, EAVES, 39.5, 1.25, 1.1), [STONE, NEW, 0.75], "pediment-aisle", 0, 0);
    on(gableEnd(2.9, EAVES, EAVES, 26.4, 35), NAVE, "aisle", 0, 0.4);
    on(pane(1.6, 2.8, 1, 1, ROUND), NAVE, "window", 27, 0.5);
    on(shaded(gableEnd(1.3, 30.6, 30.6, 30.6, 35.2), 0.65), STONE, "aisle", 0, 0.5);
    on(join([ball(1).scale(1, 1.15, 1), new ConeGeometry(0.75, 1.5, 5, 1, true).translate(0, 1.3, 0)]), [fruit, NEW, 0.6], "fruit", 39.6, 0.5);
  };
  // East from the apse: loquats, cherries, plums, peaches, pears. West from the apse: chestnuts, persimmons, figs,
  // almonds, apples. On the transept oranges towards the sea and pomegranates towards the mountains.
  const east = ["landmark-gold", "flag-6", "flag-5", "flag-1", "flag-4"];
  const west = ["landmark-brick", "flag-1", "flag-5", "landmark-gold", "flag-6"];
  bay(26.5, 15, 0, "flag-1");
  bay(-29, -15, Math.PI, "flag-6");
  for (let i = 0; i < 5; i++) {
    const z = NAVE_FROM + (i + 0.5) * BAY_M;
    // The roof lies behind the white gables, in their shade.
    put(shaded(prism(BAY_M, 10, 2 * NAVE_X - 2).rotateY(Math.PI / 2), 0.35), NAVE, "roof", 0, 46.8, z);
    for (const s of [-1, 1]) {
      const turn = (s * Math.PI) / 2;
      bay(s * AISLE_X, z, turn, (s > 0 ? east : west)[i]);
      put(cuboid(1.3, EAVES + 0.4, 1.1), NAVE, "pier", s * (AISLE_X + 0.4), 0, z + BAY_M / 2);
      // Low roof of the aisle. The lanterns planned on top of it do not stand yet.
      put(new ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).scale(AISLE_X - NAVE_X - 1, 5, BAY_M), NAVE, "roof", (s * (AISLE_X + NAVE_X)) / 2, EAVES + 2.5, z);
      // The middle nave above it: a white wall with jagged top and an oval window between two white struts, open above,
      // grapes and wheat on the tip.
      const on = (g: BufferGeometry, paint: Paint, part: string, y: number, out: number) => put(g, paint, part, s * (NAVE_X + out), y, z, turn);
      const jagged = [[-3.7, 37], [-2.3, 43.8], [-1.5, 43.4], [-0.8, 44.9], [0, 44.1], [0.8, 44.9], [1.5, 43.4], [2.3, 43.8], [3.7, 37]];
      on(loft([jagged.map(([x, y]): P3 => [x, y, 0]), jagged.map(([x]): P3 => [x, 33.5, 0])], undefined, undefined, true), WHITE, "gable", 0, 0.5);
      on(struts(4, 35.5, 59.6, 1.2, 1.2), WHITE, "gable", 0, 0.1);
      on(pane(2.4, 5, 1, 1, ROUND), WHITE, "window", 38.8, 0.62);
      on(pane(5.2, 2.2, 3, 0.66, SLOT, 0.34), WHITE, "window", 34.8, 0.62);
      on(shaded(gableEnd(3, 40, 40, 40, 54), 0.6), STONE, "nave", 0, 0.05);
      on(join([ball(0.85).scale(1, 1.3, 1), cuboid(0.35, 1.2, 0.35).translate(0, 0.9, 0)]), [i % 2 ? "flag-5" : "flag-2", NEW, 0.6], "grapes", 59.6, 0.6);
    }
  }
  // The transept ends in the same gable between the towers of the Passion facade.
  put(struts(4, 40, 56.5, 1.3, 1), WHITE, "gable", -36, 0, 0, -Math.PI / 2);
  put(gableEnd(3, 40, 40, 44, 50), WHITE, "gable", -36.3, 0, 0, -Math.PI / 2);
  put(pane(3.4, 6.4, 1, 1, ROUND), WHITE, "window", -36.4, 40.6, 0, -Math.PI / 2);
  // The crossing with the working platform at 54 m, on it the slopes up to the Jesus tower.
  put(cuboid(30, 54, 30), STONE, "crossing");
  put(new CylinderGeometry(9.5, 21, 8, 4, 1, true).rotateY(Math.PI / 4), STONE, "crossing", 0, 58);

  // Glory facade: the end wall of the nave and the base pillars in front of it, nothing more stands.
  for (const x of [-15.5, 15.5]) put(pane(11, 18, 3, 1, TRACERY), NAVE, "window", x, 6, NAVE_TO + 0.12);
  put(pane(13, 26, 3, 1, TRACERY), NAVE, "window", 0, 18, NAVE_TO + 0.12);
  put(prism(2 * NAVE_X, 11.5, 1), NAVE, "glory", 0, 46.8, NAVE_TO - 0.4);
  for (const x of [-21, -13.5, -7, 0, 7, 13.5, 21]) put(new CylinderGeometry(1.1, 1.5, 9, 8), NAVE, "glory", x, 4.5, NAVE_TO + 1);
}

/** One arm of the big cross, upright: eight corners at the core, four at the end. */
function crossArm(len: number, foot: number, end: number): BufferGeometry {
  const corners = (y: number, r: number, square: boolean) => Array.from({ length: 8 }, (_, j): P3 => {
    const f = (j * Math.PI) / 4;
    const k = square && j % 2 ? r * Math.SQRT2 : r;
    return [Math.cos(f) * k, y, Math.sin(f) * k];
  });
  return loft([corners(0, foot, false), corners(len, end, true), corners(len, 0, true)]);
}

/** Jesus with the cross, the four Evangelists with their figures, Mary with crown and star. */
function middleTowers(put: Put) {
  put(ribbed([[52, 9], [66, 9], [76, 8.9], [86, 8.6], [96, 8.15], [106, 7.5], [115, 6.75], [123, 5.95], [130, 5.1], [136, 4.3], [142, 3.5], [148, 2.8], [153, 2.3], [155.6, 2.1]],
    { ribs: 12, back: 0.09, open: [{ kind: RHOMB, row: 5, from: 52, to: 148 }] }), NEW, "jesus");
  // Lower arm 7.25 m, core 4.7 m, arms 4.4 m: 17 m high and 13.5 m wide. Glass at the ends.
  const core = 155.5 + 7.25 + 2.35;
  const around = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
  put(join([
    crossArm(7.25, 1.9, 1.75).translate(0, 155.5, 0),
    new CylinderGeometry(2.35, 2.35, 4.7, 8).rotateY(Math.PI / 8).translate(0, core, 0),
    crossArm(172.5 - core - 2.35, 1.8, 2.25).translate(0, core + 2.35, 0),
    ...around.map((f) => crossArm(4.4, 1.8, 2.25).translate(0, 2.35, 0).rotateZ(-Math.PI / 2).rotateY(f).translate(0, core, 0)),
  ]), GLAZE, "cross");
  put(shaded(join(around.map((f) => new PlaneGeometry(2.8, 2.8).translate(0, core, 6.8).rotateY(f))), 0.3), "landmark-glass", "cross-glass");

  const figures: [string, number, number][] = [["ox", 1, 1], ["lion", -1, 1], ["angel", 1, -1], ["eagle", -1, -1]];
  for (const [name, sx, sz] of figures) {
    const [x, z] = [13 * sx, 13 * sz];
    const out = Math.atan2(sx, sz);
    put(ribbed([[44, 5], [60, 5], [74, 5], [84, 4.85], [93, 4.5], [101, 3.95], [108, 3.3], [114, 2.6], [118, 2.1], [120, 1.9]],
      { ribs: 8, back: 0.15, open: [{ kind: RHOMB, row: 4.4, from: 44, to: 118 }] }), NEW, "evangelist", x, 0, z);
    put(cuboid(8, 2, 2), NEW, "bridge", 0.72 * x, 85, 0.72 * z, Math.atan2(-z, x));
    put(ball(2.3), "landmark-gold", "icosahedron", x, 121.8, z);
    put(cuboid(2.4, 1, 1.9), GLAZE, "book", x, 123.9, z, out);
    put(figure(name), GLAZE, name, x, 124.9, z, out);
    put(join([-1, 1].map(wing)), GLAZE, "wings", x, 125.6, z, out);
  }

  const mary = -3 * BAY_M;
  put(ribbed([[45, 9], [62, 9], [72, 8.8], [80, 8.2], [87, 7.4], [93, 6.4], [98, 5.4], [102, 4.5], [105, 3.8], [106.5, 3.5]],
    { ribs: 14, back: 0.08, open: [{ kind: RHOMB, row: 4.4, from: 45, to: 102 }] }), NEW, "mary", 0, 0, mary);
  // Stone crown 6 m high with twelve iron stars, white and blue shaft 18 m high, star 7.5 m across.
  put(ribbed([[106.5, 3.4], [109, 3.1], [111, 3.6], [112.5, 4.2], [112.4, 2.4]], { ribs: 12, back: 0.18 }), NEW, "crown", 0, 0, mary);
  put(join(Array.from({ length: 12 }, (_, i) => ball(0.55).translate(4.5, 111.6 + (i % 3) * 0.9, 0).rotateY((i * Math.PI) / 6))), "landmark-iron", "crown", 0, 0, mary);
  const waist = (k: number) => 1 + 1.4 * ((k - 0.62) / 0.62) ** 2;
  for (let i = 0; i < 6; i++) {
    const rings = [i / 6, (i + 1) / 6].map((k) => Array.from({ length: 9 }, (_, j): P3 => {
      const f = (j / 9 + k / 3) * 2 * Math.PI;
      return [Math.cos(f) * waist(k), 112.4 + 18.2 * k, Math.sin(f) * waist(k)];
    }));
    put(loft(rings), i % 2 ? GLAZE : "landmark-blue", "shaft", 0, 0, mary);
  }
  // star() turned so that one of its points looks straight up.
  const size = 7.5 / (2 * STAR_R);
  put(star().rotateZ(-Math.atan(2 / (1 + Math.sqrt(5)))).scale(size, size, size), GLAZE, "star", 0, 138 - 7.5 / 2, mary);
}

/** The eight bell towers of the apostles: slots, a closed band and dense louvres between ribs, square foot, on top a pale cone and a filled disc. */
function bellTowers(put: Put) {
  for (const b of BELLS) {
    const { x, z, top, slats } = b;
    const passion = x < 0;
    const [stone, paint, tip, side] = [passion ? STONE : OLD, tipPaint(passion), top - BELL_TIP_M, Math.sign(x)];
    put(ribbed(bell(b), {
      ribs: passion ? 14 : 12, back: 0.1, rough: passion ? 0.2 : 0.6, square: [slats - 28, slats - 18],
      open: [{ kind: SLOT, row: 8, from: slats - 11.7, to: slats - 3.7 }, { kind: SLATS, row: 1.5, from: slats, to: tip - 2.8 }, { kind: SLOT, row: 2.8, from: tip - 2.8, to: tip }],
    }), stone, "apostle", x, 0, z);
    // The apostle under his canopy, looking out.
    put(rubble(5, [[-2, 0.3], [0, 1.2], [3, 0.9], [5, 0.2]], z), [stone, NEW, passion ? 0.4 : 0], "statue", x + side * BELL_R, slats - 18, z);
    // Cone, red and white band, knob with a hole, neck, disc with pale balls along its rim.
    put(turned(8, [[0, 2.45], [0.7, 2.65], [1.2, 2.35], [9.7, 1.15]]), paint.cone, "cone", x, tip, z);
    put(turned(6, [[9.7, 1.05], [13, 0.95]]), paint.band, "band", x, tip, z);
    put(turned(6, [[13, 0.95], [14.2, 1.35], [15.4, 1.3], [16.2, 0.95]]), ["landmark-gold", GLAZE, 0.55], "knob", x, tip, z);
    for (const s of [-1, 1]) put(shaded(new PlaneGeometry(0.8, 0.9), 0.7), OLD, "knob", x + s * 1.3, tip + 14.8, z, (s * Math.PI) / 2);
    put(turned(5, [[16.2, 0.95], [18.6, 0.8], [19.6, 0.6]]), [GLAZE, stone, 0.45], "neck", x, tip, z);
    const rim = (f: number, k: number): P2 => {
      const [c, d] = [Math.cos(f), Math.sin(f)];
      const r = k / (Math.abs(c) ** 1.5 + Math.abs(d) ** 1.5) ** (1 / 1.5);
      return [21.4 + 1.55 * r * c, 1.5 * r * d];
    };
    const plate = [-0.55, 0, 0.55].map((out) => Array.from({ length: 10 }, (_, j): P3 => {
      const [y, w] = rim((j * Math.PI) / 5, out ? 0.55 : 1);
      return [out, y, w];
    }));
    put(loft([plate[0].map((): P3 => [-0.6, 21.4, 0]), ...plate, plate[0].map((): P3 => [0.6, 21.4, 0])]), paint.disc, "disc", x, tip, z);
    put(join(Array.from({ length: 10 }, (_, j) => {
      const [y, w] = rim((j * Math.PI) / 5, 1);
      return new OctahedronGeometry(0.45).translate(0, y, w);
    })), [stone, GLAZE, 0.5], "rim", x, tip, z);
  }
  // Walls and small bridges within a pair, the arched bridge between the pairs.
  for (const x of [31.2, -36.6]) {
    const [stone, up] = x > 0 ? [OLD, 0] : [STONE, 3];
    for (const z of [-11.4, 11.4]) {
      put(shaded(cuboid(4.5, 42 + up, 3), 0.3, 0.3), stone, "wall", x, 0, z);
      for (const y of [61.5, 70.5]) put(shaded(cuboid(1.4, 2, 3), 0.2), stone, "bridge", x, y + up, z);
    }
    const arch = new Shape([[-5, 2], [-5, -0.5], [-2.5, 1.2], [0, 1.7], [2.5, 1.2], [5, -0.5], [5, 2], [0, 3]].map(([u, v]) => new Vector2(u, v)));
    put(new ExtrudeGeometry(arch, { depth: 1.8, bevelEnabled: false }).translate(0, 0, -0.9).rotateY(Math.PI / 2), stone, "bridge", x, 57.5 + up / 1.5, 0);
  }
}

/**
 * Porch of the Nativity facade: two ragged arms of stone that lean together to a steep gable, and behind them the wall that
 * falls back into the shade, dark under the tip, with a door below. Half width, top of the upright foot, tip of the gable,
 * of the opening and of the door. Facing z, the wall stands at z = 0.
 */
function porch(half: number, foot: number, tip: number, opening: number, door: number, seed: number): BufferGeometry[] {
  const n = 16;
  // Half width, foot, tip, bend of the line, depth and shade of each ring.
  const skin = (rings: number[][], rough: number, dark: (y: number) => number) => {
    const at = rings.map(([w, f, h, bend, deep], k) => Array.from({ length: n + 3 }, (_, i): P3 => {
      if (i === 0 || i === n + 2) return [i ? w : -w, 0, deep];
      const x = (2 * (i - 1)) / n - 1;
      const off = deep ? dice(seed * 131 + k * 17 + i * 29) - 0.5 : 0;
      return [w * x * (1 + 0.12 * off), f + (h - f) * (1 - Math.abs(x) ** bend) + 0.2 * half * off, deep * (1 - 0.3 * (1 - Math.abs(x))) + (0.4 + 0.12 * half) * off];
    }));
    return loft(at, (i, j) => [Math.min(0.85, rings[i][5] + dark(at[i][j][1])), rough], () => SHADE, true);
  };
  const inner = [0.68 * half, foot - 1.5, opening, 1.15];
  return [
    skin([[half + 0.5, foot, tip, 0.85, 0, 0.3], [half, foot, tip, 0.85, 4, 0], [...inner, 4.6, 0], [...inner, 2.4, 0.5]], 0.55, () => 0),
    skin([[...inner, 2.4, 0.4], [0.62 * half, foot - 2, 0.85 * opening, 1.4, 1.2, 0.3], [0.5 * half, 0.6 * foot, 0.6 * opening, 2, 0.9, 0.15], [0.42 * half, 0.5 * door, door, 2, 0.5, 0.6]],
      0.8, (y) => (y > 0.6 * opening ? 0.5 : 0)),
  ];
}

/** Nativity facade: three porches like caves under steep gables, the middle one highest, on it the cypress with doves and the red tau cross. */
function nativityFacade(put: Put) {
  put(shaded(cuboid(4, 42, 8), 0.65, 0.4), OLD, "nativity", 30.6);
  [{ z: 0, half: 7.2, foot: 13.5, tip: 39, opening: 30, door: 9.5 }, { z: 11.7, half: 4, foot: 10, tip: 24, opening: 19, door: 7.5 }, { z: -11.7, half: 4, foot: 10, tip: 24, opening: 19, door: 7.5 }].forEach((p, n) => {
    const [arms, hollow] = porch(p.half, p.foot, p.tip, p.opening, p.door, 29 + 11 * n);
    put(arms, [OLD, NEW, 0.2], "nativity", 34.4, 0, p.z, Math.PI / 2);
    put(hollow, OLD, "nativity", 34.4, 0, p.z, Math.PI / 2);
    put(shaded(archway(0.42 * p.half, p.door), 0.72), OLD, "portal", 34.95, 0, p.z, Math.PI / 2);
    // Stalactites along the opening.
    put(shaded(join(Array.from({ length: 10 }, (_, i) => {
      const k = (i < 5 ? i - 5.5 : i - 3.5) / 6;
      const len = (0.18 + 0.2 * dice(39 * i + 13 * n)) * p.half;
      return new ConeGeometry(0.07 * p.half, len, 4, 1, true).rotateX(Math.PI).translate(38.4 - 1.2 * (1 - Math.abs(k)), p.foot + (p.opening - p.foot) * (1 - Math.abs(k) ** 1.2) - len / 2, p.z + 0.66 * p.half * k);
    })), 0, 0.5), [OLD, NEW, 0.2], "nativity");
  });
  // Rough pinnacles over the outer porches, over the middle one the fluted rock that carries the cypress.
  for (const z of [-11.8, 11.8]) put(rubble(7, [[20, 1.5], [23.5, 1.9], [26, 1.4], [28.5, 1.7], [32, 1.2], [35.5, 1.1], [37, 0.4]], 5 + z), [OLD, NEW, 0.12], "nativity", 36.6, 0, z);
  put(ribbed([[30, 3.6], [35, 3.3], [39, 2.8], [41, 2.9], [44, 2], [47, 1.5], [48.8, 1.8]], { ribs: 6, back: 0.35, rough: 0.5 }), [OLD, NEW, 0.12], "nativity", 36.2);
  // Two columns between the porches, each with a trumpeting angel, small turrets at both ends.
  for (const s of [-1, 1]) {
    put(column([[0, 0, 0], [0, 2, 0], [0, 13, 0], [0, 16, 0]], [1.2, 0.8, 0.7, 1.5], 7), OLD, "nativity", 39.6, 0, 7.6 * s);
    put(join([new ConeGeometry(0.8, 3.6, 6).translate(0, 1.8, 0), ball(0.5, 3.8), new ConeGeometry(0.3, 2.6, 4).rotateZ(Math.PI / 2 - 0.4).translate(1.4, 4.2, 0)]), [OLD, NEW, 0.25], "angels", 39.6, 16, 7.6 * s);
    put(rubble(6, [[0, 1.2], [12, 1.2], [13.5, 1.7], [18, 1.2], [22, 0.7], [25, 0.1]], 60 + s), OLD, "nativity", 34.6, 0, 20.4 * s);
  }
  put(ribbed([[0, 1], [1.2, 2.1], [3.2, 2.4], [6, 1.8], [9, 1.05], [12, 0.1]], { ribs: 5, back: 0.2, rough: 0.5 }), ["tree", STONE, 0.5], "cypress", 37.4, 48.8);
  put(join(Array.from({ length: 11 }, (_, i) => new OctahedronGeometry(0.45).scale(1.3, 0.8, 0.8).translate(2.4 - i * 0.13, 1.8 + i * 0.8, 0).rotateY(i * 2.4))), GLAZE, "dove", 37.4, 48.8);
  put(join([cuboid(0.6, 2.6, 0.6), cuboid(0.6, 0.7, 2.2).translate(0, 1.7, 0)]), [RED, "flag-1", 0.4], "tau", 37.4, 60.6);
}

/** Passion facade: six columns that lean in, on them a gallery of eighteen thin ones under a pediment, the stone cross on top. */
function passionFacade(put: Put) {
  const W = 20;
  // Heights of roof and pediment at the sides and in the middle.
  const [roof, foot, top]: P2[] = [[18.5, 31], [20, 33], [24, 41]];
  const sloped = ([side, middle]: P2, thick: number, depth: number) => {
    const s = new Shape();
    s.moveTo(-W, side);
    s.lineTo(0, middle);
    s.lineTo(W, side);
    s.lineTo(W, side + thick);
    s.lineTo(0, middle + thick * 1.6);
    s.lineTo(-W, side + thick);
    return new ExtrudeGeometry(s, { depth, bevelEnabled: false }).rotateY(-Math.PI / 2);
  };
  // The walls behind the columns lie in their shade.
  put(shaded(gableEnd(W, 0, 0, ...roof), 0.62), STONE, "passion", -40.8, 0, 0, -Math.PI / 2);
  put(shaded(gableEnd(W, ...roof, ...top), 0.62), STONE, "passion", -40.85, 0, 0, -Math.PI / 2);
  for (const z of [-11, 0, 11]) put(shaded(archway(2.4, z ? 7 : 9), 0.75), STONE, "door", -40.9, 0, z, -Math.PI / 2);
  put(sloped(roof, 1.3, 7.5), STONE, "passion", -36.7);
  put(sloped(top, 1.8, 6), STONE, "gallery", -37.6);
  const slope = ([side, middle]: P2, z: number) => middle - ((middle - side) * z) / W;
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [[10.5, 2.8], [16.5, 11.5], [21.5, 16]]) {
      const h = slope(roof, z1) + 0.4;
      put(column([0, 0.12, 0.5, 0.86, 1].map((k): P3 => [-46 + 5.4 * k, h * k, s * (z0 + (z1 - z0) * k)]), [1.5, 1.05, 0.8, 1.1, 1.8], 8), STONE, "column");
    }
    for (let i = 0; i < 9; i++) {
      const z = 1 + i * 2.2;
      const [y0, y1] = [slope(foot, z) - 0.6, slope(top, z) + 0.2];
      put(column([0, 0.3, 0.7, 1].map((k): P3 => [-42.4 + 0.9 * k, y0 + (y1 - y0) * k, s * (z - 0.35 * k)]), [0.62, 0.32, 0.32, 0.62], 5), STONE, "bone");
    }
  }
  put(join([cuboid(0.9, 7.5, 0.9), cuboid(0.9, 0.9, 4.25).translate(0, 4.9, 0)]), STONE, "passion-cross", -40.5, 43.6);
  // On the bridge between the pairs the bronze Ascension.
  put(join([new ConeGeometry(0.9, 3.4, 5).translate(0, 1.7, 0), ball(0.5, 3.6)]), "landmark-gold", "ascension", -37.4, 62.4);
}

/** The apse with seven chapels of three windows, six buttresses with tall pinnacles, the high choir under the Mary tower, the west sacristy. */
function apseAndSacristy(put: Put) {
  const Z = -22;
  const DARK = 0.25;
  const step = 180 / 7;
  const at = (deg: number, r: number): P2 => [r * Math.sin((deg * Math.PI) / 180), Z - r * Math.cos((deg * Math.PI) / 180)];
  for (let i = 0; i < 7; i++) {
    const deg = (i - 3) * step;
    const corners = [-1 / 2, -1 / 5, 1 / 5, 1 / 2].map((k) => at(deg + k * step, Math.abs(k) < 0.3 ? 22.8 : 19.8));
    const row = (y: number, k = 1) => corners.map(([x, z]): P3 => [x * k, y, (z - Z) * k + Z]);
    const back = at(deg, 15);
    put(shaded(loft([row(0), row(23), row(24.5, 1.03), row(24.5), row(24.5).map((): P3 => [back[0], 33, back[1]])], undefined, undefined, true), DARK, 0.3), OLD, "chapel");
    put(loft([row(3, 1.006), row(22, 1.006)], (r, j) => [j, r], () => TRACERY, true), OLD, "window-apse");
  }
  // Buttresses with stepped stone spires up to almost 50 m, a small one before each. The outer two stand where the apse
  // meets the transept.
  for (let i = 0; i < 8; i++) {
    const deg = (i - 3.5) * step;
    const turn = (-deg * Math.PI) / 180;
    const [x, z] = at(deg, 21.4);
    put(shaded(cuboid(1.8, 28, 4.4), DARK, 0.3), OLD, "buttress", x, 0, z, turn);
    put(shaded(turned(4, [[26, 1.2], [32, 0.1]]), DARK), OLD, "finial", x, 0, z, turn);
    const [u, v] = at(deg, 17.5);
    put(shaded(turned(4, [[24, 2.5], [35, 2.3], [35.4, 2.9], [36.6, 2.2], [44, 0.95], [44.5, 1.2], [45, 0.6], [49.5, 0.1]]), DARK, 0.3), OLD, "finial", u, 0, v, turn);
  }
  put(shaded(new CylinderGeometry(15.5, 15.5, 33, 20).translate(0, 16.5, 0), DARK), OLD, "apse", 0, 0, Z);
  put(ribbed([[30, 11], [40, 10.8], [50, 10.4], [55, 10], [59, 9.6], [61, 8.9]], { ribs: 14, back: 0.07, open: [{ kind: TRACERY, row: 10, from: 30, to: 50 }] }), STONE, "apse", 0, 0, Z - 0.5);
  put(cuboid(30, 45, 12), STONE, "apse", 0, 0, -18);

  // Sacristy: twelve paraboloids over a square of 18.55 m, red ridges, bronze crown. Beside it the stair tower of the outline.
  const [x, z] = [-31.9, -44];
  const dome: P2[] = [[0, 9.27], [10, 9.27], [14, 9.6], [20, 9.3], [26, 8.2], [31, 6.7], [35.5, 4.7], [39, 2.6], [41, 1.1]];
  put(ribbed(dome, { ribs: 12, back: 0.07, square: [10, 14], open: [{ kind: RHOMB, row: 4.2, from: 14, to: 35.5 }] }), NEW, "sacristy", x, 0, z);
  const ridge = () => loft(dome.slice(2).map(([y, r]): P3[] => [[r + 0.1, y, -0.22], [r + 0.35, y, 0], [r + 0.1, y, 0.22]]), undefined, undefined, true);
  put(join(Array.from({ length: 12 }, (_, i) => ridge().rotateY((i * Math.PI) / 6))), "landmark-red", "ridge", x, 0, z);
  put(new CylinderGeometry(1.3, 0.8, 2, 8), "landmark-gold", "sacristy", x, 42, z);
  put(new CylinderGeometry(2.7, 2.7, 22, 8), STONE, "sacristy", -19, 11, -43);
  put(new ConeGeometry(3, 7, 8), STONE, "sacristy", -19, 25.5, -43);
}

/** The cloister, only where the OSM outline has it: along the Passion side and beside the Nativity facade. Middle, width and length. */
function cloister(put: Put) {
  for (const [x, z, w, d] of [[-36.1, 32.5, 7.4, 25], [-37.6, -27, 8, 14], [34.6, -21.2, 7, 3]]) {
    const s = Math.sign(x);
    const stone = s > 0 ? OLD : STONE;
    put(cuboid(w, 12, d), stone, "cloister", x, 0, z);
    put(prism(w + 0.5, 4, d), stone, "cloister", x, 12, z);
    put(pane(d - 1.5, 9.5, 2 * Math.max(1, Math.round(d / BAY_M)), 1, TRACERY), stone, "cloister", x + s * (w / 2 + 0.1), 1.5, z, (s * Math.PI) / 2);
  }
}

/** Winged figure on an Evangelist tower, without its wings. Looks along z, stands on y = 0. */
function figure(name: string): BufferGeometry {
  const head = (r: number, y: number, z: number) => ball(r).translate(0, y, z);
  if (name === "angel") return join([new ConeGeometry(1.2, 6, 6).translate(0, 3, 0), head(0.75, 6.3, 0)]);
  if (name === "eagle") return join([new ConeGeometry(1.3, 5.5, 6).rotateX(-0.12).translate(0, 2.75, 0), head(0.85, 5.6, 0.4), new ConeGeometry(0.4, 1.2, 4).rotateX(Math.PI / 2 + 0.4).translate(0, 5.4, 1.4)]);
  const body = [cuboid(1.5, 2.8, 2.6).translate(0, 0.7, 0), cuboid(1.1, 2.6, 0.8).translate(0, 0, 1.2)];
  if (name === "lion") return join([...body, head(1.35, 4, 1), cuboid(0.8, 0.8, 0.9).translate(0, 3.4, 2)]);
  return join([...body, cuboid(1.1, 1.3, 1.8).translate(0, 3.2, 1.6), ...[-1, 1].map((s) => new ConeGeometry(0.25, 1.5, 4).rotateZ(-0.7 * s).translate(0.9 * s, 4.9, 1.3))]);
}

/** One wing (side -1 or 1), 9.4 m high: half of an open shell that narrows and widens again. */
function wing(side: number): BufferGeometry {
  const at = (y: number, k: number): P3 => {
    const r = 1.25 + 1.1 * ((y - 0.35) / 0.65) ** 2;
    const f = (k - 0.5) * 2.1;
    return [side * Math.cos(f) * r * 1.25, y * 9.4 * (1 - 0.22 * Math.abs(k - 0.5) * 2 * y), Math.sin(f) * r];
  };
  return loft([0, 0.25, 0.5, 0.75, 1].map((y) => [0, 0.25, 0.5, 0.75, 1].map((k) => at(y, k))), undefined, undefined, true);
}

/** Pointed arch, w to each side and h high, facing z. */
function archway(w: number, h: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w, 0);
  s.lineTo(w, 0);
  for (let i = 1; i <= 8; i++) {
    const x = w * (1 - i / 4);
    s.lineTo(x, h * (1 - (Math.abs(x) / w) ** 1.8 * 0.6));
  }
  s.lineTo(-w, 0);
  return new ShapeGeometry(s);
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

/** Colours every run of vertices from its token, or from two mixed. */
export function paintModel(geometry: BufferGeometry, ranges: readonly ColorRange[], tokens: Tokens): void {
  const color = geometry.getAttribute("color") as BufferAttribute;
  const c = new Color();
  const second = new Color();
  for (const r of ranges) {
    c.set(tokens[r.key]);
    if (r.mix) c.lerp(second.set(tokens[r.mix[0]]), r.mix[1]);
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
  "landmark-old": [1.6, 0.8, 0.14, 0],
  "landmark-new": [2, 0.9, 0.06, 0],
  "landmark-glaze": [0.7, 0.7, 0.06, 0],
  building: [2.4, 1.2, 0.04, 0],
};
/** Everything else is mosaic: the tips of the Sagrada Família, tiles, the golden fish. */
const MOSAIC: [number, number, number, number] = [0.7, 0.7, 0.24, 0];

/** Last value of a grain from here on: a surface of its own, the first two values are then its middle (scene x and z). */
export const TOWER_SKIN = 2;

/** The grain of every vertex, for a mesh that stands at x, z. */
function grainAttribute(ranges: readonly ColorRange[], count: number, x: number, z: number): BufferAttribute {
  const a = new Float32Array(count * 4);
  for (const r of ranges) {
    const [u, v, value, kind] = r.grain ?? GRAIN[r.key] ?? MOSAIC;
    const g = kind < TOWER_SKIN ? [u, v, value, kind] : [u - x, v - z, value, kind];
    for (let i = r.start; i < r.start + r.count; i++) a.set(g, i * 4);
  }
  return new BufferAttribute(a, 4);
}

/** Brickwork of the Arc de Triomf. The third value is how dark the wall is for `brick` and `shaft`, else the height where the pattern begins or, for tiles, its middle. */
export const MASONRY = { brick: 4, shaft: 5, stars: 6, medal: 7, square: 8, leaves: 9, stripes: 10, ring: 11, chain: 12, corbels: 13, cupola: 14, wreath: 15, figures: 16 } as const;
/** Colours of the Torre Glòries: red and blue metal sheets, the glass in front of them. */
const SHEETS = ["landmark-sheet-red", "landmark-sheet-blue", "landmark-glass"];

/** Tools for all patterns. The bars are exact for the width of a pixel, so far away they turn into their mean by themselves. */
const PATTERNS = `
/** Chance from 0 to 1 for a cell. Without a sine, graphics chips of phones lose the digits of a large one. */
float roll(vec2 c) {
  vec3 p = fract(c.xyx * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
/** Share of a pixel, px wide, under a bar of width w around 0. */
float bar(float at, float w, float px) {
  return clamp(min(at + 0.5 * px, 0.5 * w) - max(at - 0.5 * px, -0.5 * w), 0.0, px) / px;
}
/** The same for bars around every whole number. */
float bars(float at, float w, float px) {
  vec2 end = at + 0.5 * w + vec2(0.5, -0.5) * px;
  vec2 run = floor(end) * w + min(fract(end), w);
  return (run.x - run.y) / px;
}`;

/**
 * Skin of the Torre Glòries, round the middle of the tower, so nothing breaks at the edges of the triangles: metal sheets
 * behind glass louvres, a dark ring at every storey. `facing`: 1 where the wall looks at the camera, 0 at its outline.
 */
const TOWER = `
uniform vec3 sheets[${SHEETS.length}];
/** How many of the sheets are red here: loose flames from the foot up to 60 m, single spots above. */
float redness(float turn, float y) {
  // Place round the tower, half width in turns, height.
  vec3 flames[4] = vec3[4](vec3(0.955, 0.08, 64.0), vec3(0.46, 0.07, 66.0), vec3(0.7, 0.055, 50.0), vec3(0.2, 0.12, 40.0));
  float r = 0.17 * (1.0 - smoothstep(28.0, 46.0, y));
  for (int i = 0; i < 4; i++) {
    float wide = max(flames[i].y * pow(max(1.0 - y / flames[i].z, 0.0), 1.25), 1e-4);
    float off = abs(fract(turn - flames[i].x - 0.016 * sin(y * 0.13 + 2.0 * float(i)) + 0.5) - 0.5);
    r = max(r, 0.8 * (1.0 - smoothstep(0.1, 2.0, off / wide)) * step(y, flames[i].z));
  }
  // Place, height and radius (m).
  vec3 spots[4] = vec3[4](vec3(0.87, 84.0, 2.8), vec3(0.94, 108.0, 2.6), vec3(0.38, 82.0, 2.6), vec3(0.6, 102.0, 2.6));
  for (int i = 0; i < 4; i++) {
    vec2 off = vec2(117.0 * (abs(fract(turn - spots[i].x + 0.5) - 0.5)), 0.6 * (y - spots[i].y));
    r = max(r, 0.8 * (1.0 - smoothstep(0.5, 1.6, length(off) / spots[i].z)));
  }
  return r;
}
/** One sheet: red or blue by chance, deep, medium, pale, or silver where the glass in front of it shines. Some areas are deeper. */
vec3 sheet(vec2 cell, vec2 place) {
  float red = redness(place.x, place.y);
  float shade = roll(cell + 17.0) + 0.13 * sin(18.85 * place.x + 0.05 * place.y) * sin(0.11 * place.y), hue = step(roll(cell), red);
  vec3 deep = mix(vec3(0.2, 0.28, 0.42), vec3(0.42, 0.18, 0.18), hue), medium = mix(vec3(0.45, 0.56, 0.7), vec3(0.8, 0.34, 0.29), hue);
  vec3 c = mix(sheets[1], sheets[0], hue) * (shade < 0.34 ? deep : shade < 0.66 ? medium : mix(vec3(0.75, 0.83, 0.9), vec3(0.95, 0.7, 0.66), hue));
  return shade > 0.9 ? 0.6 * sheets[2] : c;
}
vec3 tower(vec3 spot, float facing, float gloss) {
  vec2 d = spot.xz;
  // Turns round the tower, and its size in a pixel without the jump behind the tower.
  float turn = atan(d.y, d.x) / 6.2831853;
  float px = max(min(fwidth(turn), fwidth(atan(-d.y, -d.x) / 6.2831853)), 1e-6);
  float py = max(fwidth(spot.y), 1e-5);
  turn = fract(turn);
  float red = redness(turn, spot.y);
  // What a sheet looks like on average.
  vec3 mean = mix(sheets[1] * vec3(0.39, 0.47, 0.58), sheets[0] * vec3(0.63, 0.34, 0.31), red) + 0.06 * sheets[2];
  // Large sheets of 1.2 × 2.2 m still show in the pan on a phone, the real ones of 92.5 cm between them only from near.
  vec2 at = vec2(turn * 98.0, spot.y / 2.2);
  vec2 cell = floor(at);
  float seen = 1.0 - smoothstep(0.35, 0.9, max(px * 98.0, py / 2.2));
  vec3 c = mix(mean, sheet(cell, (cell + 0.5) * vec2(1.0 / 98.0, 2.2)), seen);
  float glint = mix(0.5, roll(cell + 5.0), seen);
  at = vec2(turn * 127.0, spot.y / 0.925);
  cell = floor(at);
  seen = 1.0 - smoothstep(0.35, 0.9, max(px * 127.0, py / 0.925));
  c = mix(c, sheet(cell + 200.0, (cell + 0.5) * vec2(1.0 / 127.0, 0.925)), 0.5 * seen);
  // The dome is glass on a frame: over ten metres the sheets fade out, and light bars come in.
  float dome = smoothstep(108.0, 118.0, spot.y);
  c = mix(c, 0.36 * mean, 0.8 * dome);
  // Two storeys of machines with a row of dark windows.
  float dark = max(bar(spot.y - 31.0, 1.8, py), bar(spot.y - 72.0, 1.8, py)) * mix(0.6, step(0.4, roll(vec2(floor(turn * 98.0), 3.0))), 1.0 - smoothstep(0.35, 0.9, px * 98.0));
  c *= 1.0 - 0.6 * dark;
  // Louvres 30 cm high, a dark ring every 4.4 m with a light edge, in the dome light bars between them.
  c *= 1.0 - 0.14 * bars(spot.y / 0.3, 0.35, py / 0.3);
  c = mix(c, 0.6 * sheets[2], 0.4 * bars(spot.y / 4.4 - 0.1, 0.08, py / 4.4));
  c = mix(c, 0.4 * sheets[2], dome * max(0.4 * bars(spot.y / 1.47, 0.25, py / 1.47), 0.25 * bars(turn * 52.0, 0.12, px * 52.0)));
  c *= 1.0 - 0.62 * bars(spot.y / 4.4, 0.125, py / 4.4);
  // Seen from the side only the louvres are left, and the sun draws a silver streak on them.
  c = mix(c, 0.45 * sheets[2], 0.5 * pow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.0));
  return mix(c, sheets[2], gloss * (0.3 + 0.6 * glint * glint));
}
`;

/** Brickwork of the Arc de Triomf after photos (sights.ts), c is the brick of this wall, spot counts from the middle of its pattern. */
const BRICKWORK = `
/** Tiled square, side s: rim, ground and a star in the middle. */
vec3 tile(vec3 c, vec2 p, float s, vec2 px, vec3 rim, vec3 ground) {
  c = mix(c, rim, bar(p.x, s, px.x) * bar(p.y, s, px.y));
  c = mix(c, ground, bar(p.x, 0.76 * s, px.x) * bar(p.y, 0.76 * s, px.y));
  return mix(c, rim, bar(p.x + p.y, 0.6 * s, px.x + px.y) * bar(p.x - p.y, 0.6 * s, px.x + px.y));
}
/** Relief of the friezes: draped figures in loose groups with their shadows, a tall one in the middle. How bright it is here. */
float relief(vec2 at, vec2 px) {
  float light = 1.0;
  for (int k = 0; k < 3; k++) {
    float shift = float(k) / 3.0;
    float id = floor(at.x / 1.35 + 0.5 + shift);
    vec2 cell = vec2(id, shift + 3.0);
    bool middle = k == 0 && id == 0.0;
    if (!middle && (roll(cell + 40.0) < 0.2 || abs((id - shift) * 1.35) < 0.9)) continue;
    float size = middle ? 1.3 : 0.82 + 0.2 * roll(cell);
    vec2 p = vec2(at.x - (id - shift) * 1.35 - (middle ? 0.0 : 0.24 * (roll(cell + 7.0) - 0.5)), at.y) / size;
    // Half as wide as the robe at this height, then neck and head.
    float wide = p.y < 1.55 ? 0.2 + 0.1 * abs(p.y / 0.75 - 1.0) : 0.06;
    wide = max(wide, sqrt(max(0.024 - (p.y - 1.84) * (p.y - 1.84), 0.0))) * step(p.y, 2.0);
    float blur = 0.03 + px.x / size;
    float body = 1.0 - smoothstep(wide - blur, wide + blur, abs(p.x));
    float shadow = (1.0 - smoothstep(wide - 0.02, wide + 0.06 + blur, abs(p.x - 0.17))) * step(p.y, 1.95);
    light = mix(min(light, 1.0 - 0.36 * shadow), 1.1 - 0.26 * smoothstep(-0.05, 0.25, p.x), body);
  }
  return light;
}
vec3 masonry(vec3 c, vec3 spot, vec4 g, vec3 face) {
  int kind = int(g.w + 0.5);
  // Along the wall from the middle of the pattern, and up.
  vec2 at = abs(face.y) > 0.9 ? spot.xz : vec2(dot(spot.xz, normalize(vec2(-face.z, face.x) + 1e-5)), spot.y);
  vec2 px = max(fwidth(at), 1e-4);
  if (kind == ${MASONRY.figures}) {
    at.y -= g.z;
    return c * mix(relief(at, px), 0.87, smoothstep(0.12, 0.35, px.x));
  }
  if (kind == ${MASONRY.wreath}) {
    // Grey stone: shields side by side round the arch, pointed towards its middle, a moulding on both sides.
    at.y -= g.z;
    c *= 0.8;
    float r = at.y > 0.0 ? length(at) : abs(at.x);
    float along = at.y > 0.0 ? 25.0 * atan(at.x, at.y) / 3.1415927 : sign(at.x) * (12.5 - at.y / 0.8);
    float pr = max(fwidth(r), 1e-4), pa = clamp(fwidth(along), 1e-4, 1.0);
    float tip = 6.05 - 0.6 * abs(fract(along) - 0.5);
    float dark = max(bars(along - 0.5, 0.16, pa) * (1.0 - smoothstep(6.8, 6.84, r)), 1.0 - smoothstep(tip - pr, tip + pr, r));
    return c * (1.0 - 0.5 * max(dark * smoothstep(5.7, 5.74, r), bar(r - 6.84, 0.1, pr)));
  }
  vec2 brick = at / vec2(0.5, 0.17);
  brick.x += 0.5 * mod(floor(brick.y), 2.0);
  c *= 1.0 + 0.08 * (2.0 * roll(floor(brick) + 300.0) - 1.0) * (1.0 - smoothstep(0.35, 0.9, max(px.x / 0.5, px.y / 0.17)));
  if (kind == ${MASONRY.brick}) return c * (1.0 - g.z);
  // A slot in the middle of each side of the towers.
  if (kind == ${MASONRY.shaft}) return c * (1.0 - g.z) * (1.0 - 0.55 * bar(at.x, 0.2, px.x));
  at.y -= g.z;
  vec3 cream = c * vec3(1.0, 1.26, 1.22), green = c * vec3(0.28, 0.4, 0.28);
  if (kind == ${MASONRY.stars}) return tile(c, vec2(0.56 * (fract(at.x / 0.56) - 0.5), at.y), 0.46, px, cream, green);
  if (kind == ${MASONRY.medal}) return tile(c, at.xy, 0.72, px, cream, green);
  if (kind == ${MASONRY.square}) return tile(c, at.xy, 0.8, px, 1.08 * c, 0.55 * c);
  if (kind == ${MASONRY.leaves}) {
    c = mix(c, green, bar(at.y, 0.72, px.y));
    return mix(c, cream, max(bars(at.x / 0.36, 0.55, px.x / 0.36) * bar(at.y + 0.08, 0.5, px.y), bar(at.y - 0.28, 0.1, px.y)));
  }
  if (kind == ${MASONRY.stripes}) {
    // Slots standing side by side, five rows, a shadow above each.
    float rows = bars(at.y / 0.83 - 0.18, 0.36, px.y / 0.83);
    c *= 1.0 - 0.4 * bars(at.y / 0.83 - 0.4, 0.08, px.y / 0.83);
    return mix(c, mix(cream, 0.6 * c, bars(at.x / 0.13, 0.4, px.x / 0.13)), rows);
  }
  if (kind == ${MASONRY.ring} || kind == ${MASONRY.chain}) {
    // One square ring on each side of a tower, a chain of them on the walls, two mouldings below.
    float gap = kind == ${MASONRY.ring} ? 1.4 : 0.56;
    float x = at.x / gap, w = px.x / gap, y = at.y - 1.13;
    float rings = bars(x, 0.5 / gap, w) * bar(y, 0.66, px.y) - bars(x, 0.26 / gap, w) * bar(y, 0.4, px.y);
    return c * (1.0 - 0.45 * max(rings, max(bar(at.y - 0.08, 0.1, px.y), bar(at.y - 0.66, 0.1, px.y))));
  }
  if (kind == ${MASONRY.corbels}) return c * (1.0 - 0.6 * bars(at.x / 0.57, 0.55, px.x / 0.57));
  // Cupola: a rib on every edge of the eight sides, between them a narrow dark window.
  float side = abs(at.x) / (0.4142 * dot(spot.xz, normalize(face.xz))), ps = max(fwidth(side), 1e-4);
  c *= 1.0 - 0.72 * bar(side, 0.62, ps) * bar(at.y - 0.85, 1.5, px.y);
  return mix(0.92 * c, c * vec3(0.96, 0.8, 0.64), smoothstep(0.7 - ps, 0.7 + ps, side));
}
`;

/** Draws the surfaces. Returns what gives the sheets of the tower their colours from the tokens. */
function drawGrain(m: MeshLambertMaterial): (tokens: Tokens) => void {
  const sheets = { value: SHEETS.map(() => new Color()) };
  m.onBeforeCompile = (s) => {
    s.uniforms.sheets = sheets;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 grain;\nvarying vec4 vGrain;\nvarying vec3 vSpot;")
      // From the middle of the pattern, for the turn around the tower and the straight lines of the arch.
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = position;\nif (grain.w > ${TOWER_SKIN - 0.5}) vSpot.xz -= grain.xy;\nvGrain = grain;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vGrain;\nvarying vec3 vSpot;${PATTERNS}${TOWER}${BRICKWORK}`).replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec3 face = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
      if (vGrain.w > ${MASONRY.brick - 0.5}) diffuseColor.rgb = masonry(diffuseColor.rgb, vSpot, vGrain, face);
      else if (vGrain.w > ${TOWER_SKIN - 0.5}) {
        vec3 side = normalize(vNormal), eye = normalize(vViewPosition);
        float gloss = 0.0;
        #if NUM_DIR_LIGHTS > 0
        // The louvres stand level, so only the direction round the tower counts.
        vec3 sun = directionalLights[0].direction, up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        vec3 half_ = sun + eye;
        gloss = pow(max(dot(normalize(side - dot(side, up) * up), normalize(half_ - dot(half_, up) * up)), 0.0), 60.0) * step(0.0, dot(side, sun));
        #endif
        diffuseColor.rgb = tower(vSpot, dot(side, eye), gloss);
      } else if (vGrain.z > 0.0) {
        vec2 at = abs(face.y) > 0.7 ? vSpot.xz : vec2(dot(vSpot.xz, normalize(vec2(-face.z, face.x) + 1e-5)), vSpot.y);
        at /= vGrain.xy;
        // Every second course starts half a block further, like in a wall.
        at.x += 0.5 * mod(floor(at.y), 2.0);
        vec2 px = max(fwidth(at), 1e-4);
        float seen = 1.0 - smoothstep(0.35, 0.9, max(px.x, px.y));
        float shade = 1.0 + vGrain.z * (2.0 * roll(mod(floor(at), 289.0)) - 1.0) * seen;
        vec2 edge = min(fract(at), 1.0 - fract(at));
        float frame = 1.0 - min(smoothstep(0.03, 0.03 + px.x, edge.x), smoothstep(0.02, 0.02 + px.y, edge.y));
        diffuseColor.rgb *= shade * (1.0 - 0.4 * vGrain.w * frame * seen);
      }`,
    );
  };
  return (tokens) => sheets.value.forEach((c, i) => c.set(tokens[SHEETS[i]]));
}

/** How dark an opening is, as a share of the stone around it: between the louvres of the bell towers, and everywhere else. */
const DEEP_SHADE = 0.8;
const OPENING_SHADE = 0.52;
const RHOMB_SHADE = 0.35;

const CARVE = `
varying vec3 vCarve;
varying float vEast;
/** Soft box around the middle of a cell, half as wide and high as \`size\`. */
float slot(vec2 off, vec2 size, vec2 px) {
  vec2 e = 1.0 - smoothstep(size - px, size + px, off);
  return e.x * e.y;
}
/** Soft ellipse around the middle of a cell. */
float oval(vec2 off, vec2 size, vec2 px) {
  float w = length(px / size);
  return 1.0 - smoothstep(1.0 - w, 1.0 + w, length(off / size));
}
/** Between the chances of the four corners of a cell. */
float blend(vec2 c, vec2 f) {
  return mix(mix(roll(c), roll(c + vec2(1.0, 0.0)), f.x), mix(roll(c + vec2(0.0, 1.0)), roll(c + 1.0), f.x), f.y);
}
/** Uneven stone between 0 and 1, patches of this size (m). Even where they get smaller than a pixel. */
float patches(vec3 spot, float size) {
  vec3 at = spot / size, f = smoothstep(0.0, 1.0, fract(at));
  // Every layer takes its cells from another place.
  vec2 low = floor(at.xz) + 57.0 * floor(at.y);
  float wide = max(max(fwidth(at.x), fwidth(at.y)), fwidth(at.z));
  return mix(mix(blend(low, f.xz), blend(low + 57.0, f.xz), f.y), 0.5, smoothstep(0.35, 0.9, wide));
}
`;

/**
 * Openings of the Sagrada Família (attribute `carve`: column, row, kind), drawn like the grain without a triangle more.
 * Where a row gets smaller than a few pixels the wall takes their mean brightness, so towers keep their tone and nothing
 * flickers. The Nativity facade never gets the sun of the scene, so its walls are also lit a little from the east by how
 * they stand (vEast), or nothing of its relief could be seen.
 */
function drawCarve(m: MeshLambertMaterial): (tokens: Tokens) => void {
  const paint = drawGrain(m);
  const grain = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    grain.call(m, s, renderer);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 carve;\nvarying vec3 vCarve;\nvarying float vEast;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCarve = carve;\nvEast = max(dot(normal, vec3(0.8, 0.35, -0.49)), 0.0);");
    // Below the tools of drawGrain, it uses them.
    s.fragmentShader = s.fragmentShader.replace("void main() {", `${CARVE}void main() {`).replace(
      "#include <lights_lambert_fragment>",
      `int kind = int(vCarve.z + 0.5);
      if (kind == ${SHADE}) {
        float stone = 0.55 * patches(vSpot, 1.5) + 0.45 * patches(vSpot + 31.0, 0.6);
        diffuseColor.rgb *= (1.0 - vCarve.x) * (1.0 + 2.0 * vCarve.y * (stone - 0.5));
      } else if (kind > 0) {
        vec2 px = max(fwidth(vCarve.xy), 1e-4);
        vec2 cell = fract(vCarve.xy);
        vec2 off = abs(cell - 0.5);
        float near = 1.0 - smoothstep(0.3, 0.75, max(px.x, px.y));
        float hole, mean, dark = ${OPENING_SHADE};
        if (kind == ${SLATS}) {
          // Ladders of openings between the ribs, their rungs in half shade, each a bit higher than the one beside it.
          vec2 at = vec2(off.x, abs(fract(vCarve.y + 0.4 * floor(vCarve.x)) - 0.5));
          hole = 0.4 * slot(vec2(at.x, 0.0), vec2(0.34, 1.0), px) + 0.6 * slot(at, vec2(0.34, 0.32), px);
          mean = 0.53;
          dark = ${DEEP_SHADE};
        } else if (kind == ${RHOMB}) {
          float w = px.x / 0.26 + px.y / 0.42;
          hole = 1.0 - smoothstep(1.0 - w, 1.0 + w, off.x / 0.26 + off.y / 0.42);
          mean = 0.22;
          dark = ${RHOMB_SHADE};
        } else if (kind == ${ROUND}) {
          hole = oval(off, vec2(0.4), px);
          mean = 0.5;
        } else if (kind == ${SLOT}) {
          // A tall slot, below it a short one.
          hole = max(slot(vec2(off.x, abs(cell.y - 0.66)), vec2(0.21, 0.3), px), slot(vec2(off.x, abs(cell.y - 0.15)), vec2(0.21, 0.12), px));
          mean = 0.35;
          dark = 0.72;
        } else if (kind == ${ROSE}) {
          vec2 at = cell - 0.5;
          float r = length(at);
          float bar = min(r * abs(sin(6.0 * atan(at.y, at.x))) / 6.0, r - 0.07);
          hole = oval(off, vec2(0.46), px) * smoothstep(0.012, 0.012 + px.x, bar);
          mean = 0.5;
        } else {
          hole = max(oval(vec2(off.x - 0.2, cell.y - 0.34), vec2(0.13, 0.29), px), oval(vec2(off.x, cell.y - 0.82), vec2(0.24, 0.13), px));
          mean = 0.33;
        }
        // The wall between two ribs lies in their shade, also on the side away from the sun.
        if (kind == ${SLATS} || kind == ${RHOMB}) diffuseColor.rgb *= 1.0 - 0.2 * mix(0.5, 1.0 - 2.0 * off.x, 1.0 - smoothstep(0.3, 0.75, px.x));
        diffuseColor.rgb *= 1.0 - dark * mix(mean, hole, near);
      }
      diffuseColor.rgb *= 0.8 + 0.42 * vEast;
      #include <lights_lambert_fragment>`,
    );
  };
  return paint;
}

type Make = (ring: number[], holes?: number[][]) => Model;
const MODELS: Record<string, Make> = { "sagrada-familia": sagradaModel, elbphilharmonie: elphiModel };
/** Landmarks with a second, detailed model for close up (package 082). */
const CLOSE_UP: Record<string, Make> = { "sagrada-familia": sagradaDetail };

/** All landmarks of the scene with a model, painted from the tokens. setNear: the detailed models in place of the plain ones, near: whether they are. */
export function createLandmarks(
  list: readonly { key: string; ring: number[]; holes?: number[][] }[],
  makers = MODELS,
): Layer & { tops: number[]; setNear(near: boolean): void; readonly near: boolean } {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const paintSheets = drawGrain(material);
  // Wings, crown and gallery are open skins, seen from both sides.
  const carved = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const paintCarved = drawCarve(carved);
  const group = new Group();
  const models: Model[] = [];
  /** Plain and detailed mesh of the same landmark. */
  const pairs: { far: Mesh; near: Mesh }[] = [];
  /** Height of each entry of the list (m), 0 without a model. */
  const tops: number[] = list.map(() => 0);
  const build = (model: Model, m: MeshLambertMaterial) => {
    models.push(model);
    const g = model.geometry;
    g.computeBoundingBox();
    // The mesh stands at the middle of the building: the shader counts its patterns from there, a kilometre from the origin
    // the digits are too coarse and the stone gets noisy.
    const { x, z } = g.boundingBox!.getCenter(new Vector3());
    g.translate(-x, 0, -z);
    g.setAttribute("grain", grainAttribute(model.ranges, g.getAttribute("position").count, x, z));
    const mesh = new Mesh(g, m);
    mesh.position.set(x, 0, z);
    mesh.renderOrder = 3;
    group.add(mesh);
    return mesh;
  };
  for (const [i, l] of list.entries()) {
    const make = makers[l.key];
    if (!make) continue;
    const far = build(make(l.ring, l.holes), material);
    tops[i] = far.geometry.boundingBox!.max.y;
    const detail = CLOSE_UP[l.key];
    if (!detail) continue;
    const near = build(detail(l.ring, l.holes), carved);
    near.visible = false;
    // The first time it is drawn wherever it stands, so shader and corners get to the graphics card when the follow mode
    // starts and not in the middle of the run, where they would hold up the picture.
    near.frustumCulled = false;
    near.onAfterRender = () => (near.frustumCulled = true);
    pairs.push({ far, near });
  }
  return {
    object: group,
    tops,
    setNear(near) {
      for (const p of pairs) [p.far.visible, p.near.visible] = [!near, near];
    },
    get near() {
      return pairs.some((p) => p.near.visible);
    },
    setColors(tokens) {
      for (const m of models) paintModel(m.geometry, m.ranges, tokens);
      paintSheets(tokens);
      paintCarved(tokens);
    },
    dispose() {
      for (const m of models) m.geometry.dispose();
      material.dispose();
      carved.dispose();
    },
  };
}
