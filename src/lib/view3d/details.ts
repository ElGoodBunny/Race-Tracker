// Map details on the ground: beach, pitches, streets and zebra crossings (docs/decisions/2026-12-22-kartendetails.md).
// All flat without depth writes, drawn in a fixed order between the sea (sea.ts, 2.05) and the course ribbon (2.4 and up).

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import type { Details } from "../details";
import { areaMesh, streetMesh, type Mesh as MeshData } from "./geometry";
import type { Layer } from "./layer";
import { toThree } from "./world";

export const DETAIL_TOKENS = ["street", "crossing", "sand", "pitch"] as const;

/** Streets show up to this camera distance (m). In the overview they would be thinner than a pixel. */
const STREETS_UNTIL_M = 1500;
const STREET_TILE_M = 1200;
/** Crossings: the nearest ones around the camera target, looked up again after REFILL_M. */
const CROSSINGS_UNTIL_M = 400;
const CROSSING_RADIUS_M = 450;
const CROSSING_MAX = 400;
const REFILL_M = 40;
/** Zebra: bars of 0.5 m with 0.5 m between, 4 m long, along the street. Drawn as BARS bars over the width of the street. */
const BARS = 7;
const BAR_LENGTH_M = 4;

function flat(m: MeshData, order: number, material: MeshBasicMaterial): Mesh {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(m.positions, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  const mesh = new Mesh(g, material);
  mesh.renderOrder = order;
  return mesh;
}

/** Bars of one crossing, 1 m wide in z (scaled to the street) and BAR_LENGTH_M long in x, the direction of the street. */
function zebraGeometry(): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < BARS; i++) {
    const z0 = (i + 0.25) / BARS - 0.5;
    const z1 = (i + 0.75) / BARS - 0.5;
    const x = BAR_LENGTH_M / 2;
    idx.push(...[0, 1, 2, 0, 2, 3].map((k) => k + 4 * i));
    pos.push(-x, 0, z1, x, 0, z1, x, 0, z0, -x, 0, z0);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}

export function createDetails(d: Details): Layer {
  const group = new Group();
  const material = () => new MeshBasicMaterial({ depthWrite: false });
  const sand = material();
  const pitch = material();
  const street = material();
  const zebra = material();
  const areas = (rings: number[][], order: number, m: MeshBasicMaterial) => {
    if (rings.length) group.add(flat(areaMesh(rings.map((ring) => ({ ring }))), order, m));
  };
  areas(d.sand, 2.1, sand);
  areas(d.pitches, 2.15, pitch);

  const streets = new Group();
  const tiles = new Map<string, Details["streets"]>();
  for (const s of d.streets) {
    const i = 2 * Math.floor(s.line.length / 4);
    const key = `${Math.floor(s.line[i] / STREET_TILE_M)},${Math.floor(s.line[i + 1] / STREET_TILE_M)}`;
    const t = tiles.get(key);
    if (t) t.push(s);
    else tiles.set(key, [s]);
  }
  for (const t of tiles.values()) streets.add(flat(streetMesh(t), 2.2, street));
  group.add(streets);

  const crossings = new InstancedMesh(zebraGeometry(), zebra, CROSSING_MAX);
  crossings.instanceMatrix.setUsage(DynamicDrawUsage);
  crossings.renderOrder = 2.3;
  crossings.frustumCulled = false;
  crossings.count = 0;
  group.add(crossings);

  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let filledAt: { x: number; y: number } | null = null;
  function fill(x: number, y: number) {
    const near: [number, number][] = [];
    for (let i = 0; i < d.crossings.length; i += 4) {
      const dist = Math.hypot(d.crossings[i] - x, d.crossings[i + 1] - y);
      if (dist <= CROSSING_RADIUS_M) near.push([dist, i]);
    }
    near.sort((a, b) => a[0] - b[0]);
    crossings.count = Math.min(near.length, CROSSING_MAX);
    for (let n = 0; n < crossings.count; n++) {
      const [cx, cy, deg, w] = d.crossings.slice(near[n][1], near[n][1] + 4);
      q.setFromAxisAngle(up, (deg * Math.PI) / 180);
      crossings.setMatrixAt(n, m.compose(new Vector3(...toThree(cx, cy)), q, new Vector3(1, 1, w)));
    }
    crossings.instanceMatrix.needsUpdate = true;
    filledAt = { x, y };
  }

  return {
    object: group,
    frame(f) {
      streets.visible = f.pose.dist <= STREETS_UNTIL_M;
      crossings.visible = f.pose.dist <= CROSSINGS_UNTIL_M;
      if (crossings.visible && (!filledAt || Math.hypot(f.pose.x - filledAt.x, f.pose.y - filledAt.y) > REFILL_M)) fill(f.pose.x, f.pose.y);
    },
    setColors(t) {
      sand.color = new Color(t["sand"]);
      pitch.color = new Color(t["pitch"]);
      street.color = new Color(t["street"]);
      zebra.color = new Color(t["crossing"]);
    },
    dispose() {
      group.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
      crossings.dispose();
      for (const x of [sand, pitch, street, zebra]) x.dispose();
    },
  };
}
