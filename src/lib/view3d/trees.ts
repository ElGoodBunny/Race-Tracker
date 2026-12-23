// Trees from OSM as one instanced mesh (docs/decisions/2026-11-13-3d-konzept.md, step 6).
// Only near the camera target and only up close: in the overview the green park areas carry the city.
// Which trees and how they vary comes from geometry.ts (nearestTrees, treeLook), so it is tested without WebGL.

import {
  BufferAttribute, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, FrontSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion,
  Vector3, BufferGeometry, type Side,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FIGURE_SCALE, FOLLOW_DIST_M, FOLLOW_MAX_M, depthOf } from "./camera";
import { TREE_MAX, TREE_RADIUS_M, nearestTrees, openHairpins, ribbonSections, seaStretches, treeGrid, treeLook, type Road } from "./geometry";
import type { Layer } from "./layer";
import { RAILS_M, RIBBON_M } from "./scene";
import { TABLE_DEEP, TABLE_LONG, waterPlaces } from "./water";
import { toThree, type Track } from "./world";

/** Trees show up to this depth of the view (m, depthOf in camera.ts). In the follow mode that is always, also where the camera
 * moves farther back than 400 m at a landmark. */
const TREES_UNTIL_M = FOLLOW_MAX_M;
/** From this camera distance on the city fills most of the triangle budget, so only the FAR_MAX nearest trees are drawn. On the
 * way there from the follow distance the farthest leave one after the other, so the camera never drops a park at once. */
const FAR_M = 300;
const FAR_MAX = 300;
/** The set of trees is looked up again when the camera target has moved this far (m). */
const REFILL_M = 30;

/**
 * One tree: a crown of 20 faces on a short trunk of 3 sides, 26 triangles, about 8 m high.
 * Crown first, then trunk, so the colour attribute can tell them apart.
 */
function treeGeometry(): { geometry: BufferGeometry; crownVertices: number } {
  const crown = new IcosahedronGeometry(3, 0).translate(0, 6, 0);
  const trunk = new CylinderGeometry(0.25, 0.35, 4, 3, 1, true).translate(0, 2, 0).toNonIndexed();
  const crownVertices = crown.getAttribute("position").count;
  const geometry = mergeGeometries([crown, trunk])!;
  crown.dispose();
  trunk.dispose();
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3));
  return { geometry, crownVertices };
}

/** A palm: seven bent leaves of 2 faces each on a tall thin trunk, 20 triangles, about 10 m high. Leaves first, like the crown. */
function palmGeometry(): { geometry: BufferGeometry; crownVertices: number } {
  const leaves = 7;
  const pos: number[] = [];
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * 2 * Math.PI;
    const at = (r: number, side: number, y: number) => [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side];
    const [root, left, right, tip] = [at(0, 0, 9), at(1.8, -0.8, 9.6), at(1.8, 0.8, 9.6), at(3.8, 0, 7.6)];
    pos.push(...root, ...left, ...right, ...left, ...tip, ...right);
  }
  const crown = new BufferGeometry();
  crown.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  crown.computeVertexNormals();
  const trunk = new CylinderGeometry(0.22, 0.4, 9, 3, 1, true).translate(0, 4.5, 0).toNonIndexed();
  trunk.deleteAttribute("uv");
  const crownVertices = pos.length / 3;
  const geometry = mergeGeometries([crown, trunk])!;
  crown.dispose();
  trunk.dispose();
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3));
  return { geometry, crownVertices };
}

/** What is drawn beside the band where no tree may stand (fitRoads): the rails at the sea and the tables of the water stations. */
export function besideBand(track: Track, { km, seaKm = [], waterKm = [] }: { km: readonly number[]; seaKm?: readonly (readonly [number, number])[]; waterKm?: readonly number[] }): Road[] {
  const rails = seaStretches(ribbonSections(...openHairpins(track.xy, km)), seaKm).map((s) => ({ w: RAILS_M, line: s.flatMap((p) => [p.x, p.y]) }));
  const edge = (k: number) => (seaKm.some(([a, b]) => k >= a && k <= b) ? RAILS_M : RIBBON_M) / 2;
  const tables = waterPlaces(track, waterKm, edge, FIGURE_SCALE).map(({ x, y, yaw }) => {
    const [dx, dy] = [Math.cos(yaw), Math.sin(yaw)].map((v) => (v * TABLE_LONG * FIGURE_SCALE) / 2);
    return { w: TABLE_DEEP * FIGURE_SCALE, line: [x - dx, y - dy, x + dx, y + dy] };
  });
  return [...rails, ...tables];
}

/** All trees as one layer: the ones in `palms` (details.json, same points as in trees) as palms, the others with a round crown. */
export function createTrees(trees: readonly number[], palms: readonly number[] = []): Layer {
  if (!palms.length) return createKind(trees, treeGeometry(), FrontSide);
  const isPalm = new Set<string>();
  for (let i = 0; i < palms.length; i += 2) isPalm.add(`${palms[i]},${palms[i + 1]}`);
  const rest: number[] = [];
  for (let i = 0; i < trees.length; i += 2) if (!isPalm.has(`${trees[i]},${trees[i + 1]}`)) rest.push(trees[i], trees[i + 1]);
  const kinds = [createKind(rest, treeGeometry(), FrontSide), createKind(palms, palmGeometry(), DoubleSide)];
  const group = new Group();
  group.add(...kinds.map((k) => k.object!));
  return {
    object: group,
    frame: (f) => kinds.forEach((k) => k.frame!(f)),
    setColors: (t, dark) => kinds.forEach((k) => k.setColors!(t, dark)),
    dispose: () => kinds.forEach((k) => k.dispose()),
  };
}

function createKind(trees: readonly number[], { geometry, crownVertices }: ReturnType<typeof treeGeometry>, side: Side): Layer {
  const grid = treeGrid(trees);
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side });
  const mesh = new InstancedMesh(geometry, material, TREE_MAX);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  mesh.renderOrder = 3;
  // All instances lie around the camera target, so testing them against the view would save nothing.
  mesh.frustumCulled = false;
  mesh.visible = false;

  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const pos = new Vector3();
  const size = new Vector3();
  const shade = new Color();
  let filled = 0;
  let filledAt: { x: number; y: number } | null = null;

  function fill(x: number, y: number) {
    const near = nearestTrees(grid, x, y, TREE_RADIUS_M, TREE_MAX);
    for (let i = 0; i < near.length / 2; i++) {
      const [tx, ty] = [near[2 * i], near[2 * i + 1]];
      const look = treeLook(tx, ty);
      pos.set(...toThree(tx, ty));
      q.setFromAxisAngle(up, look.turn);
      size.setScalar(look.scale);
      mesh.setMatrixAt(i, m.compose(pos, q, size));
      mesh.setColorAt(i, shade.setScalar(look.shade));
    }
    filled = near.length / 2;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    filledAt = { x, y };
  }

  return {
    object: mesh,
    frame(f) {
      mesh.visible = depthOf(f.pose) <= TREES_UNTIL_M && trees.length > 0;
      if (!mesh.visible) return;
      if (!filledAt || Math.hypot(f.pose.x - filledAt.x, f.pose.y - filledAt.y) > REFILL_M) fill(f.pose.x, f.pose.y);
      // Sorted by distance, so a lower count leaves out the farthest.
      const far = Math.max(0, Math.min(1, (f.pose.dist - FOLLOW_DIST_M) / (FAR_M - FOLLOW_DIST_M)));
      mesh.count = Math.round(filled - Math.max(0, filled - FAR_MAX) * far);
    },
    setColors(t) {
      const colors = geometry.getAttribute("color") as BufferAttribute;
      const crown = new Color(t["tree"]);
      const trunk = new Color(t["trunk"]);
      for (let i = 0; i < colors.count; i++) {
        const c = i < crownVertices ? crown : trunk;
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
