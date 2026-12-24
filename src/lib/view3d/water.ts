// Water stations of the race (waterKm) as small tables with cups beside the band (Paket 064,
// docs/decisions/2026-12-02-wasserstellen-anzeige.md). One instanced mesh for all of them, only up close like the trees:
// in the overview they would be specks. They stand on the left in running direction, the pins of the spots on the right,
// close to the band: in the narrow streets of the Eixample a table further out stands inside the houses.
// Where they stand is waterPlaces, a pure function, so it is tested without WebGL.

import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FOLLOW_MAX_M } from "./camera";
import type { Layer } from "./layer";
import { railsOuter, ribbonWidth } from "./scene";
import { toThree, type Track } from "./world";

/** Table in figure units (the runner is 38 tall): long along the course, about table height of a figure. */
export const TABLE_LONG = 24;
export const TABLE_DEEP = 6;
const TABLE_HIGH = 10;
/** Space between the band (or the sea rails) and the table, in metres. */
export const GAP_M = 0.5;
/** Shown up to this camera distance (m): as far as the follow mode zooms out. */
const WATER_UNTIL_M = FOLLOW_MAX_M;

export interface WaterPlace {
  /** Centre of the table on the ground in scene metres. */
  x: number;
  y: number;
  /** Rotation about three.js y: the long side runs along the course. */
  yaw: number;
}

/**
 * Where the tables stand: left of the direction of travel, (-dy, dx), with the inner edge GAP_M outside `edgeM(km)`, the
 * edge of the band or, at the sea, of the rails. `scale` is the figure scale of the frame, so the table grows with the
 * figures when the camera zooms out.
 */
export function waterPlaces(track: Track, waterKm: readonly number[], edgeM: (km: number) => number, scale: number): WaterPlace[] {
  return waterKm.map((k) => {
    const off = edgeM(k) + GAP_M + (TABLE_DEEP / 2) * scale;
    const at = track.at(k);
    return { x: at.x - at.dy * off, y: at.y + at.dx * off, yaw: Math.atan2(at.dy, at.dx) };
  });
}

/** Table and three cups on it, 84 triangles. Table first, then cups, so the colour attribute can tell them apart. */
function stationGeometry() {
  const table = new BoxGeometry(TABLE_LONG, TABLE_HIGH, TABLE_DEEP).translate(0, TABLE_HIGH / 2, 0);
  const cups = [-7, 0, 7].map((x) => new CylinderGeometry(2, 1.6, 4.5, 6).translate(x, TABLE_HIGH + 2.25, 0));
  const tableVertices = table.getAttribute("position").count;
  const geometry = mergeGeometries([table, ...cups])!;
  for (const g of [table, ...cups]) g.dispose();
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3));
  return { geometry, tableVertices };
}

export function createWater(track: Track, waterKm: readonly number[], seaKm: readonly (readonly [number, number])[]): Layer {
  const atSea = (k: number) => seaKm.some(([a, b]) => k >= a && k <= b);
  const { geometry, tableVertices } = stationGeometry();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new InstancedMesh(geometry, material, Math.max(1, waterKm.length));
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = waterKm.length;
  mesh.renderOrder = 3;
  // Spread over the whole course, but few: testing them against the view would save nothing worth the bounds.
  mesh.frustumCulled = false;
  mesh.visible = false;

  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const pos = new Vector3();
  const size = new Vector3();
  let placedFor = { band: -1, scale: -1 };

  return {
    object: mesh,
    frame(f) {
      mesh.visible = waterKm.length > 0 && f.pose.dist <= WATER_UNTIL_M;
      if (!mesh.visible) return;
      const band = ribbonWidth(f);
      const scale = f.figureScale;
      if (Math.abs(band - placedFor.band) <= 0.02 * band && Math.abs(scale - placedFor.scale) <= 0.02 * scale) return;
      placedFor = { band, scale };
      const rails = railsOuter(f);
      waterPlaces(track, waterKm, (k) => (atSea(k) ? rails : band / 2), scale).forEach((p, i) => {
        pos.set(...toThree(p.x, p.y));
        q.setFromAxisAngle(up, p.yaw);
        size.setScalar(scale);
        mesh.setMatrixAt(i, m.compose(pos, q, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    setColors(t) {
      // Table in the colour of the course still to run, cups in the course colour: water, quietly, in both themes.
      const colors = geometry.getAttribute("color") as BufferAttribute;
      const table = new Color(t["route-todo"]);
      const cup = new Color(t["route"]);
      for (let i = 0; i < colors.count; i++) {
        const c = i < tableVertices ? table : cup;
        colors.setXYZ(i, c.r, c.g, c.b);
      }
      colors.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
