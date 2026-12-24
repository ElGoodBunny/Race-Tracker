// The city as three.js objects: ground, parks, water, buildings, fog and light (docs/decisions/2026-11-13-3d-konzept.md, step 5).
// Geometry comes from geometry.ts, colours from the CSS tokens. A theme change only sets colours, nothing is rebuilt.

import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Sphere, Vector3, type Material, type PerspectiveCamera, type Scene,
} from "three";
import type { Details } from "../details";
import type { SceneData } from "../osm";
import { metresForPixels } from "./camera";
import {
  areaMesh, cellMesh, groupTiles, openHairpins, railIndices, railPositions, rangeSphere, ribbonIndices, ribbonPositions, ribbonSections, ribbonSplit, ribbonUVs, seaStretches, squareBends,
  type Mesh as MeshData,
} from "./geometry";
import type { Frame, Layer } from "./layer";
import type { Track } from "./world";

export const CITY_TOKENS = ["bg", "ground", "park", "water", "building"] as const;
export type CityColors = Record<(typeof CITY_TOKENS)[number], string>;

/**
 * Near and far plane and fog for a camera at distance d (m) from its target.
 * At 140 m the fog runs from 900 to 1400 m, at the follow distance of 230 m from 1480 to 2300 m. It grows with the distance,
 * so the overview still shows the whole course. Nothing is drawn behind the fog.
 */
export function depthRange(d: number) {
  const fogNear = (d * 900) / 140;
  const fogFar = (d * 1400) / 140;
  return { near: d / 50, far: fogFar, fogNear, fogFar };
}

/** Up to this camera distance (m) the buildings are drawn by 200 m cells, further out by 400 m tiles (Paket 036). */
export const FINE_UNTIL_M = 400;

function toGeometry(m: MeshData): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(m.positions, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

/** Buildings: like toGeometry, plus a shade per house, so neighbouring white roofs do not melt into one area. */
function toBuildings(m: MeshData): BufferGeometry {
  const g = toGeometry(m);
  g.setAttribute("color", new BufferAttribute(m.shades!, 3, true));
  return g;
}

/** Flat layer on the ground: no depth writes, drawn in a fixed order before the buildings. */
function flatLayer(geometry: BufferGeometry, order: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ depthWrite: false }));
  mesh.renderOrder = order;
  return mesh;
}

/** Windows on the walls: one per storey (FLOOR_M in details.ts) and WINDOW_M of wall, this much darker than the wall. */
const STOREY_M = 3.2;
const WINDOW_M = 3;
const WINDOW_SHADE = 0.2;

/**
 * Draws rows of windows on the walls in the shader, without a single triangle more. A pattern, not data: OSM knows the
 * storeys of most houses here, but no windows. They fade out where they get smaller than a few pixels, so nothing flickers.
 */
function drawWindows(m: MeshLambertMaterial): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec3 face = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
      if (abs(face.y) < 0.3) {
        vec2 wall = vec2(dot(vSpot.xz, normalize(vec2(-face.z, face.x))) / ${WINDOW_M.toFixed(1)}, vSpot.y / ${STOREY_M.toFixed(1)});
        vec2 px = max(fwidth(wall), 1e-4);
        vec2 off = abs(fract(wall) - 0.5);
        vec2 pane = 1.0 - smoothstep(vec2(0.2, 0.28) - px, vec2(0.2, 0.28) + px, off);
        diffuseColor.rgb *= 1.0 - ${WINDOW_SHADE.toFixed(2)} * pane.x * pane.y * (1.0 - smoothstep(0.15, 0.45, max(px.x, px.y)));
      }`,
    );
  };
}

export interface City {
  group: Group;
  /** Building triangles over all tiles. */
  triangles: number;
  tiles: number;
  setColors(c: CityColors, scene: Scene): void;
  /** Fog and depth range follow the camera distance to its target. */
  setDistance(camera: PerspectiveCamera, scene: Scene, d: number): void;
  dispose(): void;
}

/** details must belong to this scene (detailsFor). Close up, some buildings are drawn by their parts instead of one block (docs/decisions/2026-12-22-kartendetails.md). */
export function createCity(data: SceneData, details?: Details): City {
  const group = new Group();

  const ground = flatLayer(new PlaneGeometry(100_000, 100_000).rotateX(-Math.PI / 2), 0);
  const parks = flatLayer(toGeometry(areaMesh([...data.parks, ...(details?.green ?? [])].map((ring) => ({ ring })))), 1);
  const water = flatLayer(toGeometry(areaMesh(data.water)), 2);
  group.add(ground, parks, water);

  // One mesh per 400 m tile, so three.js skips tiles outside the view by itself. Close up a 400 m tile is drawn whole
  // as soon as a corner is in view, so the follow mode draws its 200 m cells instead, on the same buffers (Paket 036).
  const buildingMat = new MeshLambertMaterial({ flatShading: true, vertexColors: true });
  drawWindows(buildingMat);
  let triangles = 0;
  const tiles = groupTiles(data.buildings);
  const coarse = new Group();
  const fine = new Group();
  const cellsOf = (g: BufferGeometry, m: MeshData, cells: { start: number; count: number }[]) => {
    for (const c of cells) {
      const cg = new BufferGeometry();
      cg.setAttribute("position", g.getAttribute("position"));
      cg.setAttribute("color", g.getAttribute("color"));
      cg.setIndex(g.getIndex());
      cg.setDrawRange(c.start, c.count);
      const [x, y, z, r] = rangeSphere(m, c.start, c.count);
      cg.boundingSphere = new Sphere(new Vector3(x, y, z), r);
      const cm = new Mesh(cg, buildingMat);
      cm.renderOrder = 3;
      fine.add(cm);
    }
  };
  const replaced = new Set(details?.replaced.map((i) => data.buildings[i]));
  const partTiles = new Map(groupTiles(details?.blocks ?? []).map((t) => [`${t.ix},${t.iy}`, t.buildings]));
  for (const t of tiles) {
    const { mesh: m, cells } = cellMesh(t.buildings);
    triangles += m.indices.length / 3;
    const g = toBuildings(m);
    const mesh = new Mesh(g, buildingMat);
    mesh.renderOrder = 3;
    coarse.add(mesh);
    const key = `${t.ix},${t.iy}`;
    const extra = partTiles.get(key);
    partTiles.delete(key);
    if (!extra && !t.buildings.some((b) => replaced.has(b))) {
      cellsOf(g, m, cells);
      continue;
    }
    const near = cellMesh([...t.buildings.filter((b) => !replaced.has(b)), ...(extra ?? [])]);
    cellsOf(toBuildings(near.mesh), near.mesh, near.cells);
  }
  for (const blocks of partTiles.values()) {
    const near = cellMesh(blocks);
    cellsOf(toBuildings(near.mesh), near.mesh, near.cells);
  }
  fine.visible = false;
  group.add(coarse, fine);

  // Roofs facing up get hemi + sun ≈ π, so they show the token colour. Walls come out darker,
  // the ones facing the sun (just east of south, 50° high, as in the last hours of a race that starts in the morning)
  // lighter than the others. In the grid of Barcelona two of the four sides of a block get light, and the round towers a
  // bright edge (docs/decisions/2026-12-23-wahrzeichen-detail.md). The light from below is bright, or the walls in the
  // shade look like dark holes in the pale city.
  const hemi = new HemisphereLight(0xffffff, 0xe0e0e0, 1.6);
  const sun = new DirectionalLight(0xffffff, 2.0);
  sun.position.set(0.11, 0.77, 0.63);
  group.add(hemi, sun);

  const fog = new Fog(0xffffff, 900, 1400);

  return {
    group,
    triangles,
    tiles: tiles.length,
    setColors(c, scene) {
      const bg = new Color(c.bg);
      scene.background = bg;
      fog.color.copy(bg);
      scene.fog = fog;
      ground.material.color.set(c.ground);
      parks.material.color.set(c.park);
      water.material.color.set(c.water);
      buildingMat.color.set(c.building);
    },
    setDistance(camera, scene, d) {
      fine.visible = d <= FINE_UNTIL_M;
      coarse.visible = !fine.visible;
      const r = depthRange(d);
      camera.near = r.near;
      camera.far = r.far;
      camera.updateProjectionMatrix();
      fog.near = r.fogNear;
      fog.far = r.fogFar;
      scene.fog = fog;
    },
    dispose() {
      group.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        (o.material as Material).dispose();
      });
    },
  };
}

/* ---------- course ribbon ---------- */

/** Width on the ground in the follow mode, and the least width on screen from far away. */
export const RIBBON_M = 10;
const RIBBON_MIN_PX = 5;
/** Length of one arrow of the texture and how fast it flows along the course. */
const PATTERN_M = 24;
const FLOW_M_PER_S = 14;
/** From this camera distance on the band is drawn over the buildings. Close up it lies on the ground between them. */
const RIBBON_ON_TOP_M = 1500;

/** Band width in metres for this frame: 10 m on the ground, at least RIBBON_MIN_PX on screen. */
export function ribbonWidth(f: Frame): number {
  return Math.max(RIBBON_M, metresForPixels(RIBBON_MIN_PX, f.pose.dist, f.height));
}

/** How far the arrows on the part still to run lean from the band colour towards the arrow colour. */
const TODO_ARROW_MIX = 0.35;

function mixHex(a: string, b: string, k: number): string {
  return `#${new Color(a).lerp(new Color(b), k).getHexString()}`;
}

/**
 * Band and arrow colours from the route tokens (docs/DESIGN.md): the part already run in --route with arrows in
 * --route-ink, as in frame-04.jpg, the rest in --route-todo with arrows only a little set off.
 */
export function ribbonInk(t: Record<string, string>): { done: { band: string; arrow: string }; todo: { band: string; arrow: string } } {
  return {
    done: { band: t["route"], arrow: t["route-ink"] },
    todo: { band: t["route-todo"], arrow: mixHex(t["route-todo"], t["route-ink"], TODO_ARROW_MIX) },
  };
}

/** Double chevron pointing along the course, almost across the whole band. One tile is PATTERN_M long. */
function arrowTexture(band: string, arrow: string): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = band;
  g.fillRect(0, 0, 64, 128);
  g.strokeStyle = arrow;
  g.lineWidth = 9;
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const top of [40, 64]) {
    g.beginPath();
    g.moveTo(10, top + 18);
    g.lineTo(32, top);
    g.lineTo(54, top + 18);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The course as a flat band on the ground (step 7): the part already run in the route colour, the rest paler.
 * One geometry with two draw ranges plus a small tip that ends exactly under the runner. Drawn after the water
 * and before the buildings, without depth writes, like the other flat layers.
 */
export function createRibbon(track: Track, km: readonly number[]): Layer {
  const sections = ribbonSections(...squareBends(...openHairpins(track.xy, km)));
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(ribbonPositions(sections, RIBBON_M), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new BufferAttribute(ribbonUVs(sections, PATTERN_M), 2));
  geometry.setIndex(new BufferAttribute(ribbonIndices(sections.length), 1));
  geometry.computeBoundingSphere();
  const total = (sections.length - 1) * 6;

  // The colours sit in the textures, built by setColors. The materials stay white so they do not tint them.
  const done = new MeshBasicMaterial({ depthWrite: false });
  const todo = new MeshBasicMaterial({ depthWrite: false });
  const band = new Mesh(geometry, [done, todo]);
  band.renderOrder = 2.5;

  const tipGeometry = new BufferGeometry();
  const tipPosition = new BufferAttribute(new Float32Array(12), 3).setUsage(DynamicDrawUsage);
  const tipUv = new BufferAttribute(new Float32Array(8), 2).setUsage(DynamicDrawUsage);
  tipGeometry.setAttribute("position", tipPosition);
  tipGeometry.setAttribute("uv", tipUv);
  tipGeometry.setIndex([0, 1, 3, 0, 3, 2]);
  const tip = new Mesh(tipGeometry, done);
  tip.renderOrder = 2.6;
  tip.frustumCulled = false;

  const group = new Group();
  group.add(band, tip);
  let width = RIBBON_M;
  let whole = -1;
  let onTop = false;
  const range = (n: number) => {
    geometry.clearGroups();
    geometry.addGroup(0, n * 6, 0);
    geometry.addGroup(n * 6, total - n * 6, 1);
  };
  range(0);

  return {
    object: group,
    frame(f) {
      // Far away a 10 m band would be a hairline, so it keeps a least width on screen.
      const w = ribbonWidth(f);
      if (Math.abs(w - width) > 0.04 * width) {
        width = w;
        ribbonPositions(sections, width, position.array as Float32Array);
        position.needsUpdate = true;
        geometry.computeBoundingSphere();
      }
      // From far away the houses would hide the course in every street, so there it goes on top like a line on a map.
      if (f.pose.dist > RIBBON_ON_TOP_M !== onTop) {
        onTop = !onTop;
        done.depthTest = todo.depthTest = !onTop;
        band.renderOrder = onTop ? 4.5 : 2.5;
        tip.renderOrder = onTop ? 4.6 : 2.6;
      }
      if (f.animate) {
        const y = -((f.now / 1000) * FLOW_M_PER_S) / PATTERN_M % 1;
        for (const m of [done.map, todo.map]) if (m) m.offset.y = y;
      }
      if (!f.sample || !f.runner) {
        tip.visible = false;
        return;
      }
      const split = ribbonSplit(sections, f.sample.km, f.runner, width, PATTERN_M);
      if (split.whole !== whole) range((whole = split.whole));
      tipPosition.set(split.positions);
      tipUv.set(split.uvs);
      tipPosition.needsUpdate = tipUv.needsUpdate = true;
      tip.visible = true;
    },
    setColors(t) {
      const ink = ribbonInk(t);
      for (const [m, c] of [[done, ink.done], [todo, ink.todo]] as const) {
        m.map?.dispose();
        m.map = arrowTexture(c.band, c.arrow);
        m.needsUpdate = true;
      }
    },
    dispose() {
      geometry.dispose();
      tipGeometry.dispose();
      for (const m of [done, todo]) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}

/* ---------- stretches at the sea (Paket 053) ---------- */

/** Gap between band and rail and width of a rail, as a share of the band width and as a least size on screen. */
const RAIL_GAP = 0.2;
const RAIL_GAP_MIN_PX = 2;
const RAIL_W = 0.2;
const RAIL_MIN_PX = 2;
/** Outer edge to outer edge of the rails up close, in metres. */
export const RAILS_M = RIBBON_M * (1 + 2 * (RAIL_GAP + RAIL_W));

/**
 * Distance from the centre line of the band to the outer edge of the sea rails in metres, for this frame. Things that
 * stand beside the band (water stations, Paket 064) stand outside it, also where there are no rails.
 */
export function railsOuter(f: Frame): number {
  const w = ribbonWidth(f);
  return w / 2 + Math.max(RAIL_GAP * w, metresForPixels(RAIL_GAP_MIN_PX, f.pose.dist, f.height)) + Math.max(RAIL_W * w, metresForPixels(RAIL_MIN_PX, f.pose.dist, f.height));
}

/**
 * The stretches at the sea (seaKm of the race) as two thin rails in --sea on both sides of the band, with ground between.
 * They mark the place by form, so the band keeps its two colours for run and still to run. Like the band they keep a
 * least width on screen and go over the houses from far away. Without seaKm the layer has no geometry.
 */
export function createSeaRails(track: Track, km: readonly number[], seaKm: readonly (readonly [number, number])[]): Layer {
  const stretches = seaStretches(ribbonSections(...openHairpins(track.xy, km)), seaKm);
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(stretches.reduce((a, s) => a + s.length, 0) * 12), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setIndex(new BufferAttribute(railIndices(stretches), 1));
  const material = new MeshBasicMaterial({ depthWrite: false });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 2.4;
  mesh.visible = stretches.length > 0;
  let width = -1;
  let onTop = false;

  return {
    object: mesh,
    frame(f) {
      if (!mesh.visible) return;
      const w = ribbonWidth(f);
      if (Math.abs(w - width) > 0.04 * width) {
        width = w;
        const inner = w / 2 + Math.max(RAIL_GAP * w, metresForPixels(RAIL_GAP_MIN_PX, f.pose.dist, f.height));
        railPositions(stretches, inner, inner + Math.max(RAIL_W * w, metresForPixels(RAIL_MIN_PX, f.pose.dist, f.height)), position.array as Float32Array);
        position.needsUpdate = true;
        geometry.computeBoundingSphere();
      }
      if (f.pose.dist > RIBBON_ON_TOP_M !== onTop) {
        onTop = !onTop;
        material.depthTest = !onTop;
        mesh.renderOrder = onTop ? 4.4 : 2.4;
      }
    },
    setColors(t) {
      material.color.set(t["sea"]);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
