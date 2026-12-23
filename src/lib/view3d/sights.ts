// Barcelona's well-known buildings along the course, close up (docs/decisions/2026-12-23-wahrzeichen-barcelona.md).
// Each model stands on its OSM outline (details.json, `sights`) and takes the place of the plain block there. From further
// out than FINE_UNTIL_M the blocks of scene.json are drawn again.
//
// Heights and sizes, read on 23.12.2026. OSM: © OpenStreetMap contributors, ODbL. "WP" is the English Wikipedia.
//   La Monumental: hall 25 m, eight towers 28 m, three with a white dome up to 33 m (OSM building parts)
//   Casa Batlló: 32 m high, 14.5 m wide (es.wikiarquitectura.com), roof from green over blue to red, tower with a cross with four arms (WP)
//   Casa Milà: 26 m (OSM), six storeys of stone, two whiter ones set back, six stair heads, 28 chimneys (WP)
//   Casa de les Punxes: seven storeys, six round towers with red roofs and their places (OSM), pointed cones, red brick (WP, bluffton.edu)
//   Tres Xemeneies: 72 m (OSM), red brick (thisisbarcelona.com)
//   Columbus Monument: 60 m, column 40 m, statue 7.2 m, foot 20 m (WP), steps at 1, 5 and 13 m (OSM), points to the sea (aviewoncities.com)
//   Santa Maria del Mar: nave 32 m, two towers 42 m (OSM)
//   Castell dels Tres Dragons: 20.1 m (OSM), brick, four corner towers, battlements with blue and white shields (WP)
//   Hotel Arts: 154 m, 44 storeys (WP), glass inside a white steel frame (es.wikipedia.org)
//   Torre Mapfre: 154 m (WP), 43 storeys (OSM), mirrored window bands
//   El Peix: 35 m (OSM), 54 to 56 m long, golden steel, faces the sea (aviewoncities.com, waymarking.com)
//   Edifici Fòrum: triangle, 180 m sides, 25 m, seems to float (WP, aviewoncities.com)
//   Torre Glòries (package 083), "MDPI" is Garrido Torres et al., Buildings 2025, 15(9), 1454 (mdpi.com/2075-5309/15/9/1454):
//     144.4 m (WP). Oval of 39.4 × 35.4 m, leaning in from 76 m, at 115 m an oval of 32 × 28 m with the dome on it (MDPI)
//     Dome of glass and steel, 26 meridians and 17 fields between two of them (MDPI), the lower rings 1.85 m apart
//       (mainproject-arquitectos.blogspot.com), a small cap built on its own (MDPI)
//     Wall on a grid of 92.5 cm (same blog), about 4,400 square windows without order, more to the north (auladehistoria.org)
//     Metal sheets in 25 colours, earthy and red at the foot, bluish at the top (arquitecturaviva.com), white, grey, yellow (MDPI)
//     In front 59,619 glass louvres of 120 × 30 cm, some clearer than others (es.wikipedia.org)
//     Stands in a crater with water at the bottom (arquitecturaviva.com). How wide the water is: an assumption
//   Arc de Triomf (package 083), "COAC" is arquitecturacatalana.cat/en/works/arc-de-triomf:
//     29.8 × 27.7 × 12.4 m (WP), opening 20 m high (OSM building part), feet of the piers on the OSM outline
//     Red brick, plinth with stone of Montjuïc, bands of yellow and red brick and a yellow and green tiled frieze (COAC)
//     Two pairs of giant half columns on each side of the arch, with brick capitals (COAC)
//     Stone wreath with the arms of 49 provinces, Barcelona's on the keystone (COAC), 24 others on each face (willysplan.com)
//     Bats, the emblem of James I, where the arch begins, brick reliefs and earth coloured tiles in the spandrels (COAC)
//     Four stone friezes over a row of corbels (COAC), the main one 3.47 × 15.86 m (es.wikipedia.org)
//     Twelve winged Fames on spheres, with iron trumpets, on the capitals beside the friezes (COAC), at the corners (willysplan.com)
//     Yellow stars in the cornice, the royal arms between two lions in the middle of the long faces (COAC)
//     Eight brick cupolas in yellow and green tiles with earth coloured crowns of a count (COAC), at the four corners
//       (modernismobarcelona.com)
//     Assumptions: heights inside the 29.8 m, three Fames to a corner, stripes on the cupolas, number and pose of the figures
//       in the friezes, the fields of the shields. Only the outline of the figures is meant, not the real scenes.
// The surfaces (brick, stone, tiles, panes) are a pattern from the shader in landmarks.ts, not the real joints.
// Everything finer (curves of the towers, number of windows, balconies, crowns, braces, shades) is an approximation.

import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, OctahedronGeometry, Path, PlaneGeometry, RingGeometry, Shape, SphereGeometry, TetrahedronGeometry, Vector2 } from "three";
import { STEADY, TOWER_DOME, TOWER_WALL, flat, lathe, longAxis, prism, toModel, type Model } from "./landmarks";

export const SIGHT_TOKENS = ["landmark-red", "landmark-gold", "landmark-iron", "landmark-blue", "landmark-tile", "landmark-green"] as const;

const STONE = "landmark";
const RED = "landmark-red";
const GLASS = "landmark-glass";
const IRON = "landmark-iron";
const BLUE = "landmark-blue";
const TILE = "landmark-tile";
const GREEN = "landmark-green";
const GOLD = "landmark-gold";
const WHITE = "building";

type XY = [number, number];

/** Collects pieces. Local axes: x along `axis`, y up, z to the right of it. Places are scene metres (x east, y north). */
class Kit {
  private pieces: { g: BufferGeometry; key: string; part: string }[] = [];
  private angle: number;
  constructor(axis: XY = [1, 0]) {
    this.angle = Math.atan2(axis[1], axis[0]);
  }
  /** Turned with the axes of the kit, or by `turn` (radians) instead. */
  put(g: BufferGeometry, key: string, [x, y]: XY, h = 0, part = "body", turn = this.angle) {
    this.pieces.push({ g: flat(g.rotateY(turn).translate(x, h, -y)), key, part });
  }
  /** Outline raised from h0 to h1. */
  raise(ring: number[], holes: number[][] | undefined, h0: number, h1: number, key: string, part = "body") {
    const s = new Shape();
    trace(s, ring);
    for (const h of holes ?? []) {
      const p = new Path();
      trace(p, h);
      s.holes.push(p);
    }
    this.pieces.push({ g: flat(new ExtrudeGeometry(s, { depth: h1 - h0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, h0, 0)), key, part });
  }
  /** Panels w × h just in front of the walls of an outline, one every `step` metres. */
  panels(ring: number[], step: number, w: number, h: number, base: number, key: string, part = "window", shape?: () => BufferGeometry) {
    for (const { mid, out, len } of walls(ring)) {
      const n = Math.floor(len / step);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) * (len / n) - len / 2;
        this.put(shape ? shape() : new PlaneGeometry(w, h).translate(0, h / 2, 0), key, [mid[0] - out[1] * u + out[0] * 0.15, mid[1] + out[0] * u + out[1] * 0.15], base, part, facing(out));
      }
    }
  }
  model(): Model {
    return toModel(this.pieces);
  }
}

function trace(p: Path, ring: number[]) {
  for (let i = 0; i < ring.length - 2; i += 2) (i ? p.lineTo : p.moveTo).call(p, ring[i], ring[i + 1]);
}

/** Turn that points the front of a plane (z) towards `out`. */
const facing = (out: XY) => Math.atan2(out[0], -out[1]);

/** Edges of a closed ring: middle, length and direction out of the building. */
function walls(ring: number[]): { mid: XY; out: XY; len: number }[] {
  let area = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) area += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  const turn = area > 0 ? 1 : -1;
  const list: { mid: XY; out: XY; len: number }[] = [];
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const [dx, dy] = [ring[i + 2] - ring[i], ring[i + 3] - ring[i + 1]];
    const len = Math.hypot(dx, dy);
    if (len > 0) list.push({ mid: [ring[i] + dx / 2, ring[i + 1] + dy / 2], out: [(turn * dy) / len, (-turn * dx) / len], len });
  }
  return list;
}

/** Middle and size of the outline along an axis. at(u, v): u along it, v to the left. */
function frame(ring: number[], a: XY = longAxis(ring)) {
  const us: number[] = [];
  const vs: number[] = [];
  for (let i = 0; i < ring.length; i += 2) {
    us.push(ring[i] * a[0] + ring[i + 1] * a[1]);
    vs.push(ring[i + 1] * a[0] - ring[i] * a[1]);
  }
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const at = (u: number, v: number): XY => [(cu + u) * a[0] - (cv + v) * a[1], (cu + u) * a[1] + (cv + v) * a[0]];
  return { a, at, len: u1 - u0, wide: v1 - v0 };
}
const north = (ring: number[]) => frame(ring, [1, 0]);

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, h / 2, 0);
const tube = (top: number, foot: number, h: number, sides = 12) => new CylinderGeometry(top, foot, h, sides).translate(0, h / 2, 0);
/** Upper half of a ball, stretched to height h. */
const dome = (r: number, h: number) => new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / r, 1);

function monumental(ring: number[], holes?: number[][]): Model {
  const k = new Kit([Math.SQRT1_2, Math.SQRT1_2]);
  const { at } = north(ring);
  k.raise(ring, holes, 0, 23, RED);
  k.raise(ring, holes, 23, 25, WHITE, "frieze");
  k.panels(ring, 4.5, 2.4, 6, 2, GLASS);
  k.panels(ring, 4.5, 2.4, 5, 13, GLASS);
  k.panels(ring, 4.5, 2.6, 1, 21.5, BLUE, "tiles");
  // Round heads on the windows, like the horseshoe arches, and merlons on the rim.
  k.panels(ring, 4.5, 2.4, 0, 8, GLASS, "arch", () => new CircleGeometry(1.5, 8, 0, Math.PI));
  k.panels(ring, 4.5, 2.4, 0, 18, GLASS, "arch", () => new CircleGeometry(1.5, 8, 0, Math.PI));
  k.panels(ring, 2.2, 1.1, 1.1, 25, WHITE, "merlon");
  // Places of the towers from OSM, measured from the middle of the outline.
  const towers: [number, number, boolean][] = [
    [-10.7, -49, true], [56.4, -12.5, true], [20.8, -48.3, true], [-46.4, -12.8, false], [-46.4, 18.6, false], [-11.3, 53.8, false], [55.6, 19, false], [20.4, 54.3, false],
  ];
  for (const [x, y, egg] of towers) {
    const p = at(x, y);
    k.put(box(6.2, 26, 6.2), RED, p, 0, "tower");
    k.put(box(6.8, 1, 6.8), WHITE, p, 25, "tower");
    if (egg) {
      k.put(tube(2.6, 2.8, 2), BLUE, p, 26, "dome");
      k.put(dome(2.8, 5), WHITE, p, 28, "dome");
      k.put(tube(2.45, 2.85, 0.7), BLUE, p, 29.3, "dome");
      k.put(tube(0.1, 0.5, 1.2, 6), BLUE, p, 32.6, "dome");
    } else k.put(new CylinderGeometry(0.01, 4.4, 2, 4).rotateY(Math.PI / 4).translate(0, 1, 0), BLUE, p, 26, "roof");
  }
  return k.model();
}

function batllo(ring: number[], holes?: number[][]): Model {
  // The narrow end to the north east is the front on Passeig de Gràcia.
  const { a, at, len, wide } = frame(ring);
  const k = new Kit(a);
  const front = len / 2;
  const W = 14.5;
  k.raise(ring, holes, 0, 25, WHITE);
  k.put(box(1, 25, W), TILE, at(front - 0.2, 0), 0, "front");
  // Stone gallery of the main floor, then windows with the pale mask balconies.
  k.put(box(1.8, 1.2, W - 0.6), STONE, at(front + 0.6, 0), 4, "gallery");
  k.put(box(1.8, 1.2, W - 2), STONE, at(front + 0.6, 0), 8.4, "gallery");
  for (let i = 0; i < 5; i++) k.put(box(0.8, 3.2, 0.7), STONE, at(front + 0.8, (i - 2) * 2.9), 5.2, "gallery");
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4; i++) {
      const p = (i - 1.5) * 3.3;
      k.put(box(0.3, 2.4, 1.5), GLASS, at(front + 0.4, p), 10.6 + row * 3.7, "window");
      if (row < 3 || i % 3) k.put(dome(1.1, 1.3).rotateX(Math.PI), STONE, at(front + 0.9, p), 11.7 + row * 3.7, "balcony");
    }
  }
  // Dragon's back: from green at the right end over blue to red at the left, seen from the street.
  const scales = [TILE, "flag-4", TILE, BLUE, "flag-3", BLUE, "flag-5", "flag-6", RED];
  const n = scales.length;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const h = 2.6 + 3.6 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.8;
    const r = 3.4;
    k.put(new CylinderGeometry(r, r, W / n + 0.05, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, h / r, 1), scales[i], at(front - r, W / 2 - t * W), 25, "roof");
  }
  // The spine of the dragon: a row of balls on the ridge.
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const h = 2.6 + 3.6 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.8;
    k.put(new SphereGeometry(0.45, 6, 4), i % 2 ? GOLD : TILE, at(front - 3.4, W / 2 - t * W), 25 + h + 0.2, "spine");
  }
  // Ground floor: five openings between stone columns that look like bones.
  k.put(box(1.2, 4, W), STONE, at(front + 0.1, 0), 0, "ground");
  for (let i = 0; i < 5; i++) k.put(box(0.3, 3, 1.9), GLASS, at(front + 0.65, (i - 2) * 2.8), 0, "door");
  for (let i = 0; i < 6; i++) k.put(lathe([[0, 1], [0.3, 0.6], [0.7, 0.6], [1, 1]], 0.35, 4), STONE, at(front + 1.1, (i - 2.5) * 2.8), 0, "bone");
  // Discs of broken tiles on the wall, from golden orange to greenish blue.
  const discs = [GOLD, "flag-1", GOLD, TILE, BLUE, "flag-4", GOLD, BLUE];
  for (let i = 0; i < 26; i++) {
    const mix = Math.imul(i + 3, 2654435761) >>> 0;
    const [v, h] = [((mix % 1000) / 1000 - 0.5) * (W - 1.6), 10 + (((mix >>> 10) % 1000) / 1000) * 14];
    k.put(new CircleGeometry(0.3 + ((mix >>> 20) % 4) * 0.12, 8).rotateY(Math.PI / 2), discs[(i + Math.floor(h / 4)) % discs.length], at(front + 0.36, v), h, "disc");
  }
  const tower = at(front - 2.4, -W / 2 + 3.6);
  k.put(lathe([[0, 1], [0.7, 0.85], [0.85, 1.15], [1, 0.3]], 1.3, 4.6), STONE, tower, 25, "tower");
  k.put(box(0.4, 2.4, 0.4), WHITE, tower, 29.6, "cross");
  k.put(box(1.7, 0.4, 0.4), WHITE, tower, 30.7, "cross");
  k.put(box(0.4, 0.4, 1.7), WHITE, tower, 30.7, "cross");
  k.put(box(3, 3, wide * 0.6), STONE, at(-front + 8, 0), 25, "chimneys");
  return k.model();
}

/** Outline moved in by d metres, for the storeys set back. Good for gentle corners only. */
function inset(ring: number[], d: number): number[] {
  const w = walls(ring);
  const out: number[] = [];
  for (let i = 0; i < w.length; i++) {
    const [p, q] = [w[(i + w.length - 1) % w.length].out, w[i].out];
    const m = Math.max(0.5, 1 + p[0] * q[0] + p[1] * q[1]);
    out.push(ring[2 * i] - (d * (p[0] + q[0])) / m, ring[2 * i + 1] - (d * (p[1] + q[1])) / m);
  }
  return [...out, out[0], out[1]];
}

function mila(ring: number[], holes?: number[][]): Model {
  const k = new Kit();
  // Six storeys of cream stone: deep window bands between slabs that follow the waves of the outline.
  const deep = inset(ring, 0.9);
  k.raise(deep, holes, 0, 21.6, GLASS, "window");
  for (let i = 0; i < 6; i++) k.raise(ring, holes, i * 3.6, i * 3.6 + 1.7, STONE, "slab");
  for (let i = 0; i < 6; i++) k.panels(ring, 3.4, 1.2, 1.9, i * 3.6 + 1.7, STONE, "pillar");
  // Wrought iron balconies in front of the windows.
  for (let i = 1; i < 6; i++) k.panels(ring, 3.4, 2.3, 0.9, i * 3.6 + 1.7, IRON, "balcony");
  k.raise(ring, holes, 21.6, 22.2, STONE, "slab");
  k.raise(inset(ring, 2.5), holes, 22.2, 26, WHITE, "attic");
  // Stair heads and chimneys on the roof, along the outline.
  const roof = inset(ring, 6);
  const line = walls(roof);
  const total = line.reduce((s, w) => s + w.len, 0);
  const spot = (t: number): XY => {
    let rest = t * total;
    for (const { mid, out, len } of line) {
      if (rest <= len) return [mid[0] - out[1] * (rest - len / 2), mid[1] + out[0] * (rest - len / 2)];
      rest -= len;
    }
    return line[0].mid;
  };
  for (let i = 0; i < 6; i++) {
    const p = spot((i + 0.5) / 6);
    k.put(lathe([[0, 1], [0.5, 0.85], [0.7, 1], [0.9, 0.5], [1, 0.05]], 2.3, 6.5), i % 3 ? WHITE : STONE, p, 26, "stairs");
  }
  for (let i = 0; i < 28; i++) k.put(lathe([[0, 0.8], [0.7, 0.55], [0.75, 1], [1, 0.1]], 0.6, 3.4), STONE, spot((i + 0.3) / 28), 26, "chimney");
  return k.model();
}

function punxes(ring: number[]): Model {
  const k = new Kit();
  const { at } = north(ring);
  k.raise(ring, undefined, 0, 4.5, STONE);
  k.raise(ring, undefined, 4.5, 23, RED);
  k.raise(ring, undefined, 23, 23.6, STONE, "eaves");
  for (let i = 0; i < 6; i++) k.panels(ring, 3.4, 1.3, 2, 1.5 + i * 3.5, i ? GLASS : IRON);
  // Gables with tile pictures over the long walls.
  for (const { mid, out, len } of walls(ring)) if (len > 8) k.put(prism(6, 5, 0.8), RED, mid, 23.6, "gable", facing(out));
  // Places and radius of the towers from OSM. The one on the corner of the Diagonal is the largest.
  const towers: [number, number, number, number][] = [[-18.5, -16.8, 3.3, 30], [-27.2, -8.8, 2.5, 25.5], [24.4, -3.6, 2.8, 25.5], [27, 8.5, 2.7, 25.5], [17.8, 17.6, 2.6, 25.5], [-0.1, 17.7, 2.7, 25.5]];
  for (const [x, y, r, h] of towers) {
    k.put(tube(r, r, h), RED, at(x, y), 0, "tower");
    k.put(tube(r + 0.3, r + 0.3, 1.6), STONE, at(x, y), h - 2.5, "tower");
    k.put(tube(0.05, r + 0.5, r * 3.4), RED, at(x, y), h, "spire");
    k.put(tube(r + 0.2, r + 0.2, 0.5), STONE, at(x, y), 4.5, "tower");
    k.put(tube(r + 0.2, r + 0.2, 0.5), STONE, at(x, y), 13, "tower");
    k.put(tube(0.03, 0.12, 2.2, 4), IRON, at(x, y), h + r * 3.4 - 0.2, "finial");
  }
  return k.model();
}

function xemeneies(ring: number[]): Model {
  const { a, at } = frame(ring);
  const k = new Kit(a);
  k.raise(ring, undefined, 0, 7, RED, "foot");
  k.put(tube(1.7, 2.7, 63, 14), RED, at(0, 0), 7, "chimney");
  for (const h of [40, 55]) k.put(tube(2.2, 2.3, 0.6, 14), STONE, at(0, 0), h, "ring");
  k.put(tube(2.2, 1.8, 2, 14), RED, at(0, 0), 70, "crown");
  return k.model();
}

function colom(ring: number[]): Model {
  const { at } = north(ring);
  const c = at(0, 0);
  // Local x points to the sea, south east.
  const k = new Kit([Math.SQRT1_2, -Math.SQRT1_2]);
  const put = (g: BufferGeometry, key: string, h: number, part: string) => k.put(g, key, c, h, part);
  k.raise(ring, undefined, 0, 1, STONE, "steps");
  for (let i = 0; i < 4; i++) put(tube(10 - i * 0.4, 10 - i * 0.4, 1, 24), STONE, 1 + i, "steps");
  put(tube(6.1, 6.1, 5.5, 8), STONE, 5, "pedestal");
  put(tube(6.6, 6.6, 0.6, 8), STONE, 10.5, "pedestal");
  put(tube(3.2, 4.2, 1.9, 8), STONE, 11.1, "pedestal");
  for (let i = 0; i < 4; i++) {
    const t = Math.PI / 4 + (i * Math.PI) / 2;
    const [u, v] = [Math.cos(t), Math.sin(t)];
    k.put(box(2, 6.5, 2), STONE, [c[0] + 6.2 * u, c[1] + 6.2 * v], 5, "buttress");
    k.put(tube(0.2, 0.7, 2.6, 6), IRON, [c[0] + 6.2 * u, c[1] + 6.2 * v], 11.5, "figure");
    k.put(box(2.4, 1.6, 1), IRON, [c[0] + 10.4 * u, c[1] + 10.4 * v], 1, "lion");
  }
  put(tube(1.7, 1.9, 2.4), IRON, 13, "column");
  put(tube(1.1, 1.3, 31.5), IRON, 15.4, "column");
  put(tube(2.5, 1.2, 3.2, 8), IRON, 46.9, "capital");
  put(tube(2.6, 2.6, 0.7, 8), IRON, 50.1, "capital");
  put(dome(1.7, 2), GOLD, 50.8, "crown");
  // Bronze: reliefs on the eight sides of the pedestal, four winged figures at the foot of the column.
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    k.put(new PlaneGeometry(3, 2.6), IRON, [c[0] + 5.72 * Math.cos(t), c[1] + 5.72 * Math.sin(t)], 7.6, "relief", facing([Math.cos(t), Math.sin(t)]));
  }
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2;
    const p: XY = [c[0] + 2.6 * Math.cos(t), c[1] + 2.6 * Math.sin(t)];
    k.put(tube(0.25, 0.6, 2.4, 6), IRON, p, 13, "victory");
    k.put(new PlaneGeometry(2.2, 1.1), IRON, p, 15, "wings", facing([Math.cos(t), Math.sin(t)]));
  }
  for (let i = 0; i < 4; i++) {
    const t = Math.PI / 8 + (i * Math.PI) / 2;
    k.put(box(2.4, 1.6, 1), IRON, [c[0] + 10.4 * Math.cos(t), c[1] + 10.4 * Math.sin(t)], 1, "lion");
  }
  put(new SphereGeometry(1.15, 10, 6), IRON, 52.3, "globe");
  // The statue is 7.2 m to the raised hand.
  put(tube(0.55, 0.95, 4.3, 8), IRON, 52.8, "statue");
  put(new SphereGeometry(0.55, 8, 6), IRON, 57.6, "statue");
  put(new BoxGeometry(3.5, 0.42, 0.42).translate(1.75, 0, 0).rotateZ(0.95), IRON, 57, "statue");
  put(box(0.9, 1, 1.7), IRON, 56, "statue");
  return k.model();
}

function mar(ring: number[]): Model {
  const { at } = north(ring);
  // From the front between the towers to the apse, places from OSM.
  const [front, back] = [at(-15.6, -30.8), at(14, 21)];
  const len = Math.hypot(back[0] - front[0], back[1] - front[1]);
  const a: XY = [(back[0] - front[0]) / len, (back[1] - front[1]) / len];
  const k = new Kit(a);
  const mid: XY = [(front[0] + back[0]) / 2, (front[1] + back[1]) / 2];
  k.raise(ring, undefined, 0, 13, STONE);
  k.panels(ring, 6, 1.6, 6, 4, GLASS);
  k.put(box(len, 29, 14), STONE, mid, 0, "nave");
  k.put(prism(14, 3, len).rotateY(Math.PI / 2), RED, mid, 29, "roof");
  k.put(tube(7, 7, 29, 14), STONE, back, 0, "apse");
  k.put(tube(0.1, 7, 3, 14), RED, back, 29, "roof");
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const u = ((i + 0.5) / 5 - 0.5) * len;
    k.put(box(1.4, 24, 5), STONE, [mid[0] + u * a[0] - s * 9 * a[1], mid[1] + u * a[1] + s * 9 * a[0]], 0, "buttress");
  }
  k.put(new CylinderGeometry(3.6, 3.6, 0.4, 20).rotateZ(Math.PI / 2), GLASS, [front[0] - 0.1 * a[0], front[1] - 0.1 * a[1]], 20, "rose");
  for (const p of [at(-2.5, -38.4), at(-29.2, -23.3)]) {
    k.put(tube(2.4, 2.6, 36, 8), STONE, p, 0, "tower");
    k.put(tube(3, 3, 0.7, 8), STONE, p, 36, "tower");
    k.put(tube(1.8, 2, 5.3, 8), STONE, p, 36.7, "tower");
  }
  return k.model();
}

function dragons(ring: number[]): Model {
  const { at } = north(ring);
  const k = new Kit([Math.SQRT1_2, Math.SQRT1_2]);
  k.raise(ring, undefined, 0, 14, RED);
  k.panels(ring, 4, 1.8, 3.5, 2, GLASS);
  k.panels(ring, 4, 1.8, 3.5, 7.5, GLASS);
  // Battlements with shields, blue on white.
  for (const { mid, out, len } of walls(ring)) {
    const n = Math.floor(len / 2.6);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * (len / n) - len / 2;
      const p: XY = [mid[0] - out[1] * u - out[0] * 0.3, mid[1] + out[0] * u - out[1] * 0.3];
      k.put(box(1.5, 1.8, 0.6), WHITE, p, 14, "battlement", facing(out));
      k.put(new PlaneGeometry(0.8, 1).translate(0, 0.5, 0.32), BLUE, p, 14.3, "shield", facing(out));
    }
  }
  for (const [x, y, r] of [[-30, 10.5, 4], [0.5, -22.5, 3.8], [29.5, 5.3, 3.4], [12.7, 23.3, 3.6]]) {
    k.put(box(r * 1.7, 18.3, r * 1.7), RED, at(x, y), 0, "tower");
    k.put(box(r * 1.9, 0.6, r * 1.9), STONE, at(x, y), 17.6, "tower");
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.put(box(1.2, 1.9, 1.2), RED, at(x + (u + v) * r * 0.5, y + (v - u) * r * 0.5), 18.2, "battlement");
  }
  return k.model();
}

function arts(ring: number[]): Model {
  const { a, at, len } = frame(ring);
  const k = new Kit(a);
  const H = 154;
  const half = len / 2;
  k.put(box(len - 5, H - 4, len - 5), GLASS, at(0, 0), 0, "glass");
  // White steel frame outside: posts, a beam every four storeys, crosses in the outer bays.
  const levels = 11;
  const step = H / levels;
  const bay = len / 3;
  const slant = Math.atan2(step, bay);
  const reach = Math.hypot(step, bay);
  for (let f = 0; f < 4; f++) {
    const turn = Math.atan2(a[1], a[0]) + (f * Math.PI) / 2;
    const side = (g: BufferGeometry, h: number, part: string) => k.put(g.translate(0, 0, half), WHITE, at(0, 0), h, part, turn);
    for (const x of [-half + 0.6, -bay / 2, bay / 2]) side(box(1.1, H, 0.8).translate(x, 0, 0), 0, "post");
    for (let i = 1; i <= levels; i++) side(new BoxGeometry(len, 0.9, 0.5), i * step - 0.5, "beam");
    for (let i = 0; i < levels; i++) for (const x of [-bay, bay]) for (const s of [-1, 1]) {
      side(new PlaneGeometry(reach, 0.6).rotateZ(s * slant).translate(x, step / 2, 0.1), i * step, "brace");
    }
  }
  k.put(box(12, 3, 12), WHITE, at(0, 0), H - 4, "roof");
  return k.model();
}

function mapfre(ring: number[]): Model {
  const { a, at, len, wide } = frame(ring);
  const k = new Kit(a);
  const H = 154;
  const floors = 43;
  const step = (H - 8) / floors;
  for (let i = 0; i < floors; i++) {
    k.put(new CylinderGeometry(len * Math.SQRT1_2, len * Math.SQRT1_2 - 0.9, step * 0.45, 4, 1, true).rotateY(Math.PI / 4).translate(0, step * 0.225, 0), WHITE, at(0, 0), i * step, "band");
    k.put(new CylinderGeometry(len * Math.SQRT1_2 - 0.9, len * Math.SQRT1_2 - 0.9, step * 0.55, 4, 1, true).rotateY(Math.PI / 4).translate(0, step * 0.725, 0), GLASS, at(0, 0), i * step, "window");
  }
  k.put(box(len, 1, wide), WHITE, at(0, 0), H - 8, "roof");
  k.put(box(25, 7, 25), GLASS, at(0, 0), H - 7, "roof");
  return k.model();
}

function peix(ring: number[]): Model {
  // The outline is widest from north west (one narrow point, the tail) to south east (the head, towards the sea).
  const { at } = north(ring);
  const a: XY = [0.72, -0.694];
  const L = 55;
  const k = new Kit();
  // Along the body: position, middle height, half height, half width. The back reaches 35 m.
  const cut: [number, number, number, number][] = [
    [0, 27, 7.5, 0.4], [0.08, 24, 4, 0.8], [0.16, 21, 3.4, 1.7], [0.28, 20.5, 6, 4.2], [0.42, 22, 9.5, 6.6], [0.56, 23.5, 11.5, 7.6], [0.7, 22.5, 11, 7.2], [0.82, 20, 8.6, 5.8], [0.92, 17.5, 5.6, 3.9], [1, 16, 2.4, 1.6],
  ];
  const sides = 18;
  const mid = at(0, 0);
  // Twice as many sections, the new ones half way between two.
  const fine = cut.flatMap((s, i) => (i + 1 < cut.length ? [s, s.map((v, n) => (v + cut[i + 1][n]) / 2) as (typeof cut)[0]] : [s]));
  const point = (i: number, j: number) => {
    const [t, y, h, w] = fine[i];
    const f = (j / sides) * Math.PI * 2;
    const u = (t - 0.5) * L;
    const v = Math.cos(f) * w;
    return [mid[0] + u * a[0] - v * a[1], y + Math.sin(f) * h, -(mid[1] + u * a[1] + v * a[0])];
  };
  const skin: Record<string, number[]> = { [GOLD]: [], [STONE]: [] };
  for (let i = 0; i + 1 < fine.length; i++) for (let j = 0; j < sides; j++) {
    const [p, q, r, s] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
    // Woven bands: they run slanted over the body.
    skin[(i + 2 * j) % 5 < 3 ? GOLD : STONE].push(...p, ...q, ...r, ...p, ...r, ...s);
  }
  for (const [key, pos] of Object.entries(skin)) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    k.put(g, key, [0, 0], 0, "skin", 0);
  }
  const along = (u: number, v: number): XY => [mid[0] + u * a[0] - v * a[1], mid[1] + u * a[1] + v * a[0]];
  for (const u of [-10, 2, 14]) for (const v of [-4, 4]) k.put(tube(0.4, 0.4, 16, 6), IRON, along(u, v), 0, "leg");
  return k.model();
}

function forum(ring: number[]): Model {
  const k = new Kit();
  // The triangle floats on a glass storey set back below it.
  k.raise(inset(ring, 14), undefined, 0, 5, GLASS, "foot");
  k.raise(ring, undefined, 5, 25, BLUE);
  k.raise(ring, undefined, 25, 25.4, GLASS, "roof");
  walls(ring).forEach(({ mid, out, len }, w) => {
    const n = Math.floor(len / 11);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * (len / n) - len / 2;
      const h = 8 + ((i * 7 + w * 5) % 12);
      k.put(new PlaneGeometry(2.4, h).rotateZ((((i * 5 + w) % 7) - 3) * 0.03).translate(0, 15, 0), GLASS, [mid[0] - out[1] * u + out[0] * 0.15, mid[1] + out[0] * u + out[1] * 0.15], 0, "mirror", facing(out));
    }
  });
  return k.model();
}

function glories(ring: number[]): Model {
  const { a, at } = frame(ring);
  const k = new Kit(a);
  const [H, straight, foot] = [144.4, 76, 115];
  // Straight up to 76 m, then one quarter of an ellipse to the top. At 115 m it is 32 × 29 m wide, there the dome starts.
  const radius = (h: number) => Math.sqrt(Math.max(0, 1 - (Math.max(0, h - straight) / (H - straight)) ** 2));
  const skin = (from: number, to: number, rows: number) => {
    const [t0, t1] = [from, to].map((h) => Math.asin((h - straight) / (H - straight)));
    const line = Array.from({ length: rows + 1 }, (_, i) => straight + (H - straight) * Math.sin(t0 + (i / rows) * (t1 - t0)));
    return new LatheGeometry((from > straight ? line : [0, ...line]).map((h) => new Vector2(Math.max(radius(h), 1e-3), h)), 56).scale(39.4 / 2, 1, 35.4 / 2);
  };
  const c = at(0, 0);
  k.put(skin(straight, foot, 10), BLUE, c, 0, "wall");
  k.put(skin(foot, H - 0.4, 12), GLASS, c, 0, "dome");
  k.put(tube(1.6, 2.2, 0.4, 16), WHITE, c, H - 0.4, "cap");
  // The tower stands in a crater with water at the bottom. The ground of the map is flat, so the water lies level with it.
  k.put(new RingGeometry(0.97, 1.2, 56).rotateX(-Math.PI / 2).scale(39.4 / 2, 1, 35.4 / 2), "water", c, 0.1, "water");
  const model = k.model();
  for (const r of model.ranges) if (r.part === "wall" || r.part === "dome") r.grain = [c[0], -c[1], 1, r.part === "wall" ? TOWER_WALL : TOWER_DOME];
  return model;
}

/** A flat piece with this outline in x and y, its back on z = 0. */
function slab(line: XY[], depth: number): BufferGeometry {
  const s = new Shape();
  trace(s, [...line.flat(), ...line[0]]);
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

function arc(ring: number[]): Model {
  const { a, at } = frame(ring);
  const k = new Kit(a);
  const c = at(0, 0);
  const turn = Math.atan2(a[1], a[0]);
  const open = 6.1;
  const spring = 20 - open;
  const [wall, side] = [4.8, 12.4];
  /** Built looking along z, x to the right, then turned to one of the four faces: 0 the sea, 2 the mountain, 1 and 3 the ends. */
  const on = (face: number, g: BufferGeometry, key: string, h: number, part: string) => k.put(g, key, c, h, part, turn + (face * Math.PI) / 2);
  const spin = (line: [number, number][], sides: number, from = 0, angle = Math.PI * 2) => new LatheGeometry(line.map(([r, h]) => new Vector2(Math.max(r, 0.01), h)), sides, from, angle);

  // Walls with the opening cut in from below.
  const s = new Shape();
  s.moveTo(-side, 0);
  s.lineTo(-open, 0);
  s.lineTo(-open, spring);
  s.absarc(0, spring, open, Math.PI, 0, true);
  s.lineTo(open, 0);
  s.lineTo(side, 0);
  s.lineTo(side, 25.9);
  s.lineTo(-side, 25.9);
  on(0, new ExtrudeGeometry(s, { depth: 2 * wall, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -wall), RED, 0, "body");

  // Plinth of the two piers on the OSM outline: stone of Montjuïc, bands of yellow and red brick, a tiled frieze on top.
  const foot: XY[] = [[6.05, 4.85], [7.4, 6.4], [12.7, 6.4], [14.1, 4.9], [14.1, 3.4], [12.8, 2.6], [12.8, -2.6], [14.1, -3.4], [14.1, -4.9], [12.7, -6.4], [7.4, -6.4], [6.05, -4.85]];
  const courses: [number, string][] = [[1.3, STONE], [0.6, GOLD], [0.6, RED], [0.6, GOLD], [0.6, RED]];
  for (const m of [1, -1]) {
    const pier = foot.map(([u, v]) => at(m * u, m * v)).flat();
    pier.push(pier[0], pier[1]);
    let h = 0;
    for (const [high, key] of courses) {
      for (const { mid, out, len } of walls(pier)) k.put(new PlaneGeometry(len, high).translate(0, high / 2, 0), key, mid, h, "plinth", facing(out));
      h += high;
    }
    k.raise(pier, undefined, h, h + 0.9, GREEN, "tiles");
  }

  // The cross that parts a shield into four fields.
  const quarters = (f: number, w: number, h: number, y: number, z: number) => {
    on(f, new PlaneGeometry(0.14, h).translate(0, 0, z), STONE, y, "quarter");
    on(f, new PlaneGeometry(w, 0.14).translate(0, 0, z), STONE, y, "quarter");
  };
  for (const f of [0, 2]) {
    // Voussoirs as a wreath of stone, on it the shields of 48 provinces, Barcelona's on the keystone.
    const hoop = new Shape();
    hoop.absarc(0, spring, open + 1.7, 0, Math.PI, false);
    hoop.absarc(0, spring, open, Math.PI, 0, true);
    on(f, new ExtrudeGeometry(hoop, { depth: 0.35, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, wall - 0.05), STONE, 0, "hoop");
    const shield = (w: number, h: number) => slab([[-w / 2, h / 2], [-w / 2, -h * 0.15], [0, -h / 2], [w / 2, -h * 0.15], [w / 2, h / 2]], 0.18);
    for (let i = 0; i < 25; i++) {
      const t = ((i + 0.5) / 25 - 0.5) * Math.PI;
      const g = i === 12 ? shield(1.7, 2.2).translate(0, 0.25, 0.1) : shield(0.62, 0.95);
      on(f, g.translate(0, open + 0.85, wall + 0.3).rotateZ(-t), WHITE, spring, i === 12 ? "keystone" : "shield");
    }
    quarters(f, 1.7, 2, spring + open + 0.95, wall + 0.6);
    for (const m of [-1, 1]) {
      // Stone capital of the arch with the bat of James I.
      on(f, box(1.7, 1.3, 0.5).translate(m * (open + 0.85), 0, wall + 0.2), STONE, spring - 1.3, "impost");
      const bat = slab([[0, -0.4], [0.35, 0], [0.75, -0.1], [0.8, 0.45], [0.3, 0.3], [0, 0.5], [-0.3, 0.3], [-0.8, 0.45], [-0.75, -0.1], [-0.35, 0]], 0.1);
      on(f, bat.translate(m * (open + 0.85), 0, wall + 0.45), WHITE, spring - 0.7, "bat");
    }
    // Spandrels with brick reliefs and glazed tiles the colour of earth.
    for (const m of [-1, 1]) {
      const rim = Array.from({ length: 7 }, (_, i) => 0.28 + (i / 6) * 1.02).map((t) => [m * (open + 2) * Math.sin(t), (open + 2) * Math.cos(t)] as XY);
      const corner: XY[] = [[m * 7.8, rim[6][1]], [m * 7.8, 7.7], [rim[0][0], 7.7]];
      on(f, slab([...rim, ...corner], 0.12).translate(0, 0, wall), RED, spring, "spandrel");
    }
    // The royal arms between two lions, where the cornice is interrupted.
    on(f, box(6.4, 0.5, 1).translate(0, 0, wall - 0.1), STONE, 26.6, "gable");
    on(f, slab([[-1.1, 1.4], [-1.1, -0.7], [0, -1.6], [1.1, -0.7], [1.1, 1.4]], 0.4).translate(0, 0, wall + 0.5), WHITE, 27.1, "crest");
    quarters(f, 2.2, 2.7, 27.1, wall + 0.92);
    on(f, spin([[0.85, 0], [1.05, 0.5], [0.6, 0.8], [0, 0.9]], 8).scale(1, 1, 0.45).translate(0, 0, wall + 0.5), GOLD, 28.5, "arms");
    for (const m of [-1, 1]) {
      const p = (g: BufferGeometry, part: string) => on(f, g.translate(m * 2, 0, wall), STONE, 27.1, part);
      p(new OctahedronGeometry(0.62, 1).scale(1, 0.9, 0.8).translate(m * 0.75, 0.45, 0), "haunch");
      p(new CylinderGeometry(0.4, 0.55, 1.5, 6, 1, true).rotateZ(m * 0.6).translate(m * 0.35, 0.85, 0), "lion");
      p(new OctahedronGeometry(0.52, 1).translate(-m * 0.02, 1.55, 0.05), "mane");
      p(box(0.3, 1.1, 0.7).translate(-m * 0.1, 0, 0), "leg");
    }
  }

  // Friezes on all four faces, 3.47 × 15.86 m on the long ones, over a row of corbels.
  for (const f of [0, 1, 2, 3]) {
    const long = f % 2 === 0;
    const [wide, out] = long ? [15.86, wall] : [7.4, side];
    on(f, box(wide, 3.47, 0.4).translate(0, 0, out + 0.1), STONE, 22.4, "frieze");
    on(f, box(wide, 0.3, 0.7).translate(0, 0, out + 0.15), STONE, 22.4, "ledge");
    const n = long ? 15 : 6;
    for (let i = 0; i < n; i++) {
      // The figure in the middle of the long ones, Barcelona or the one who gives the prizes, stands highest.
      const big = long && i === 7 ? 1.28 : 0.92 + 0.08 * ((i * 5) % 4);
      const g = spin([[0.5, 0], [0.26, 1.1], [0.36, 1.75], [0.12, 2.05], [0.2, 2.3]], 3, -Math.PI / 2, Math.PI);
      on(f, g.scale(big, big, 1).rotateZ(0.1 * (((i * 3) % 5) - 2) * (long && i === 7 ? 0 : 1)).translate(((i + 0.5) / n - 0.5) * (wide - 0.8), 0, out + 0.3), STONE, 22.7, "relief");
    }
    on(f, box(wide, 0.5, 0.5).translate(0, 0, out + 0.1), RED, 21.9, "corbel");
    // Yellow tiled stars in the cornice.
    const stars = long ? 20 : 7;
    for (let i = 0; i < stars; i++) {
      const x = ((i + 0.5) / stars - 0.5) * (long ? 24 : 9);
      if (long && Math.abs(x) < 2) continue;
      for (const r of [0, 1]) on(f, new PlaneGeometry(0.4, 0.4).rotateZ((r * Math.PI) / 4).translate(x, 0.35, out + 0.72 + r * 0.02), GOLD, 25.9, "star");
    }
  }
  k.put(box(2 * side + 1.4, 0.7, 2 * wall + 1.4), RED, c, 25.9, "cornice");

  // Two pairs of giant half columns on each long face, eight cupolas with the crown of a count above them.
  for (const f of [0, 2]) for (const u of [-12.6, -9.1, 9.1, 12.6]) {
    const p = (g: BufferGeometry, key: string, h: number, part: string, v: number) => on(f, g.translate(u, 0, v), key, h, part);
    // Half round out of the wall, the outer ones round the corner.
    const corner = Math.abs(u) > 10;
    const half = (line: [number, number][]) => (corner ? spin(line, 9, Math.sign(u) * 0.25 * Math.PI - 0.8 * Math.PI, 1.6 * Math.PI) : spin(line, 7, -0.6 * Math.PI, 1.2 * Math.PI));
    p(half([[1.15, 4.6], [1.15, 19.8]]), RED, 0, "column", wall + 0.2);
    p(half([[1.15, 19.6], [1.4, 20], [1.25, 20.3], [1.6, 20.9], [1.6, 21.5], [0, 21.5]]), RED, 0, "capital", wall + 0.2);
    p(half([[0.95, 21.5], [0.95, 26.6]]), RED, 0, "shaft", wall - 0.1);
    const v = wall - 0.6;
    p(spin([[1, 0], [1, 0.6]], 10), RED, 26.6, "drum", v);
    for (let i = 0; i < 10; i++) p(spin([[1.05, 0], [0.93, 0.6], [0.6, 1.05], [0.1, 1.3]], 1, (i * Math.PI) / 5, Math.PI / 5), i % 2 ? GOLD : GREEN, 27.2, i ? "gore" : "cupola", v);
    p(spin([[0.45, 0], [0.8, 1.05], [0.65, 1.05], [0.3, 0.2]], 8), GOLD, 28.4, "crown", v);
    for (let i = 0; i < 8; i++) p(new TetrahedronGeometry(0.26).translate(0.74 * Math.cos((i * Math.PI) / 4), 0, 0.74 * Math.sin((i * Math.PI) / 4)), GOLD, 29.65, "pearl", v);
  }

  // Twelve winged Fames on the capitals beside the friezes, three at each corner, with cast iron trumpets.
  const fame = (f: number, u: number, out: number, m: number) => {
    const p = (g: BufferGeometry, key: string, part: string) => on(f, g.translate(u, 21.5, out), key, 0, part);
    p(new OctahedronGeometry(0.32).translate(0, 0.25, 0), STONE, "ball");
    p(spin([[0.52, 0.45], [0.26, 1.8], [0.4, 2.5], [0.1, 2.85]], 5), STONE, "fame");
    p(new SphereGeometry(0.27, 5, 3).translate(0, 3.05, 0), STONE, "head");
    for (const w of [-1, 1]) p(slab([[0.1, 2.6], [w * 0.95, 3.7], [w * 0.85, 1.4]], 0.08), STONE, "wing");
    p(new CylinderGeometry(0.22, 0.04, 1.4, 4, 1, true).rotateX(0.6).rotateZ(-m * 0.7).translate(m * 0.6, 3.4, 0.45), IRON, "trumpet");
  };
  for (const f of [0, 2]) for (const u of [-12.6, -9.1, 9.1, 12.6]) fame(f, u, wall + 1, Math.sign(u));
  for (const f of [1, 3]) for (const u of [-wall, wall]) fame(f, u, side + 1, Math.sign(u));
  const model = k.model();
  // Finer than on the large buildings, and the row of corbels and the reliefs of the spandrels stand out.
  const surface: Record<string, [number, number, number]> = { [RED]: [0.8, 0.3, 0.15], [STONE]: [1.2, 0.7, 0.07], [WHITE]: [1, 1, 0.03], corbel: [0.45, 0.5, 0.4], spandrel: [0.6, 0.6, 0.3] };
  for (const r of model.ranges) r.grain = [...(surface[r.part] ?? surface[r.key] ?? [0.45, 0.45, 0.2]), STEADY];
  return model;
}

export const SIGHTS: Record<string, (ring: number[], holes?: number[][]) => Model> = {
  monumental,
  "casa-batllo": batllo,
  "casa-mila": mila,
  "casa-punxes": punxes,
  xemeneies,
  colom,
  "santa-maria-del-mar": mar,
  "tres-dragons": dragons,
  "hotel-arts": arts,
  peix,
  "torre-mapfre": mapfre,
  forum,
  "torre-glories": glories,
  "arc-de-triomf": arc,
};
