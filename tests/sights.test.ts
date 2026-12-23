import { readFileSync } from "node:fs";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { SIGHT_OSM, detailsFor, osmToDetails } from "../src/lib/details";
import { unpackScene, type OverpassElement } from "../src/lib/osm";
import { FOLLOW_DIST_M, createRig, type Pose } from "../src/lib/view3d/camera";
import { fitRoads } from "../src/lib/view3d/geometry";
import { GLANCE_TILT, glances } from "../src/lib/view3d/glance";
import { createLandmarks } from "../src/lib/view3d/landmarks";
import { SIGHTS } from "../src/lib/view3d/sights";
import { VIEW_TOKENS } from "../src/lib/view3d/view";
import { makeLocal, makeTrack } from "../src/lib/view3d/world";

const DEG = Math.PI / 180;
const json = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const scene = unpackScene(json("public/data/barcelona-2027/scene.json"));
const details = detailsFor(json("public/data/barcelona-2027/details.json"), scene.buildings)!;
const track = makeTrack(json("src/content/races/barcelona-2027.json").course, makeLocal(scene.origin));
const box = (x: number, y: number, r: number) => [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r, x - r, y - r];

/** Heights as documented in sights.ts (m). */
const TOPS: Record<string, number> = {
  monumental: 33, "casa-batllo": 32, xemeneies: 72, colom: 60, "santa-maria-del-mar": 42, "tres-dragons": 20.1,
  "hotel-arts": 154, "torre-mapfre": 154, peix: 35, forum: 25, "torre-glories": 144.4, "arc-de-triomf": 29.8,
};

describe("sights of Barcelona", () => {
  it("every OSM element has a model and stands in details.json", () => {
    expect(Object.values(SIGHT_OSM).sort()).toEqual(Object.keys(SIGHTS).sort());
    expect(new Set(details.sights.map((s) => s.key))).toEqual(new Set(Object.keys(SIGHTS)));
  });

  it("models have the documented height, stand on the ground and on their outline, and stay small", () => {
    for (const s of details.sights) {
      const { geometry, ranges } = SIGHTS[s.key](s.ring, s.holes);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(Array.from(geometry.getAttribute("position").array).every(Number.isFinite), s.key).toBe(true);
      expect(min.y, s.key).toBeGreaterThan(-0.5);
      expect(min.y, s.key).toBeLessThan(0.5);
      if (TOPS[s.key]) expect(Math.abs(max.y - TOPS[s.key]), s.key).toBeLessThan(1);
      const xs = s.ring.filter((_, i) => i % 2 === 0);
      expect(min.x, s.key).toBeGreaterThan(Math.min(...xs) - 8);
      expect(max.x, s.key).toBeLessThan(Math.max(...xs) + 8);
      expect(geometry.getAttribute("position").count / 3, s.key).toBeLessThan(10_000);
      for (const r of ranges) expect(VIEW_TOKENS as readonly string[]).toContain(r.key);
    }
  });

  it("no block stands inside a model close up", () => {
    const gone = new Set(details.replaced);
    const glories = details.sights.find((s) => s.key === "torre-glories")!.ring;
    const [x, y] = [(Math.min(...glories.filter((_, i) => !(i % 2))) + Math.max(...glories.filter((_, i) => !(i % 2)))) / 2, glories[1]];
    const tall = scene.buildings.map((b, i) => ({ b, i })).filter(({ b }) => b.h > 140 && Math.hypot(b.ring[0] - x, b.ring[1] - y) < 60);
    expect(tall.length).toBeGreaterThan(0);
    for (const { i } of tall) expect(gone.has(i)).toBe(true);
  });

  it("leaves out a sight far from the course of another race", () => {
    const [type, id] = Object.keys(SIGHT_OSM)[5].split("/");
    const geometry = [[41.3758, 2.1777], [41.3759, 2.1777], [41.3759, 2.1779], [41.3758, 2.1777]].map(([lat, lon]) => ({ lat, lon }));
    const el = { type, id: Number(id), tags: {}, geometry } as OverpassElement;
    const near = osmToDetails([el], [[41.3757, 2.1776], [41.377, 2.18]], 600, { buildings: [], parks: [] });
    const far = osmToDetails([el], [[53.55, 9.99], [53.56, 9.99]], 600, { buildings: [], parks: [] });
    expect(near.sights.map((s) => s.key)).toEqual(["colom"]);
    expect(near.green).toEqual([]);
    expect(far.sights).toEqual([]);
  });
});

describe("Torre Glòries and Arc de Triomf in detail (package 083)", () => {
  const make = (key: string) => {
    const { ring, holes } = details.sights.find((s) => s.key === key)!;
    const m = SIGHTS[key](ring, holes);
    const count = (part: string) => m.ranges.filter((r) => r.part === part).length;
    return { ...m, ring, count, triangles: m.geometry.getAttribute("position").count / 3 };
  };
  const middle = (ring: number[]) => [0, 1].map((k) => {
    const vs = ring.filter((_, i) => i % 2 === k);
    return (Math.min(...vs) + Math.max(...vs)) / 2;
  });

  it("the tower has a wall, a glass dome with its frame and a ring of water, within 9,000 triangles", () => {
    const { geometry, ranges, triangles } = make("torre-glories");
    expect(new Set(ranges.map((r) => r.part))).toEqual(new Set(["wall", "dome", "cap", "water"]));
    expect(triangles).toBeLessThanOrEqual(9000);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.max.y).toBeCloseTo(144.4, 1);
  });

  it("the tower is as wide as documented: 39.4 × 35.4 m up to 76 m, about 32 × 28 m where the dome starts at 115 m", () => {
    const { geometry, ranges } = make("torre-glories");
    geometry.computeBoundingBox();
    const { x: cx, z: cz } = geometry.boundingBox!.getCenter(new Vector3());
    const pos = geometry.getAttribute("position");
    const reach = (y: number) => {
      const ds: number[] = [];
      for (const r of ranges.filter((r) => r.part === "wall")) for (let i = r.start; i < r.start + r.count; i++) {
        if (Math.abs(pos.getY(i) - y) < 0.01) ds.push(Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz));
      }
      return [2 * Math.max(...ds), 2 * Math.min(...ds)];
    };
    for (const y of [0, 76]) {
      expect(Math.abs(reach(y)[0] - 39.4), String(y)).toBeLessThan(1);
      expect(Math.abs(reach(y)[1] - 35.4), String(y)).toBeLessThan(1);
    }
    expect(Math.abs(reach(115)[0] - 32)).toBeLessThan(1.5);
    expect(Math.abs(reach(115)[1] - 28)).toBeLessThan(1.5);
  });

  it("the tower is smooth: neighbouring faces share their normals", () => {
    const { geometry, ranges } = make("torre-glories");
    const [pos, normal] = [geometry.getAttribute("position"), geometry.getAttribute("normal")];
    const seen = new Map<string, Vector3>();
    for (const r of ranges.filter((r) => r.part === "wall" || r.part === "dome")) for (let i = r.start; i < r.start + r.count; i++) {
      const at = new Vector3().fromBufferAttribute(pos, i);
      if (at.y > 144) continue;
      const key = at.toArray().map((v) => v.toFixed(2)).join();
      const n = new Vector3().fromBufferAttribute(normal, i);
      expect(n.distanceTo(seen.get(key) ?? n), key).toBeLessThan(0.05);
      seen.set(key, n);
    }
    expect(seen.size).toBeGreaterThan(500);
  });

  it("the arch has the parts of the real one, within 7,000 triangles", () => {
    const { count, triangles } = make("arc-de-triomf");
    // 24 provinces on each face around the shield of Barcelona on the keystone.
    expect(count("shield")).toBe(48);
    expect(count("keystone")).toBe(2);
    expect(count("frieze")).toBe(4);
    expect(count("column")).toBe(8);
    expect(count("fame")).toBe(12);
    expect(count("cupola")).toBe(8);
    expect(count("crown")).toBe(8);
    expect(count("crest")).toBe(2);
    expect(count("lion")).toBe(4);
    expect(count("bat")).toBe(4);
    expect(triangles).toBeLessThanOrEqual(7000);
  });

  it("the way through the arch is free, 12 m wide and up to 20 m high, and the course runs through it", () => {
    const { geometry, ring } = make("arc-de-triomf");
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    const [cx, cy] = middle(ring);
    // Along the promenade, north west to south east, and across it.
    const [along, across] = [new Vector3(1, 0, 1).normalize(), new Vector3(1, 0, -1).normalize()];
    const hits = (u: number, h: number) => new Raycaster(new Vector3(cx, h, -cy).addScaledVector(across, u).addScaledVector(along, -40), along, 0, 80).intersectObject(mesh).length;
    for (const u of [-6, -4, -2, 0, 2, 4, 6]) for (const h of [0.2, 1, 3, 6, 10, 13]) expect(hits(u, h), `${u}, ${h}`).toBe(0);
    for (const h of [15, 17, 19]) for (const u of [-1.5, 0, 1.5]) expect(hits(u, h), `${u}, ${h}`).toBe(0);
    expect(hits(0, 21)).toBeGreaterThan(0);
    expect(hits(8, 5)).toBeGreaterThan(0);
    const near = Array.from({ length: 60 }, (_, i) => track.at(42.09 + i * 0.001)).filter((p) => Math.hypot(p.x - cx, p.y - cy) < 7);
    expect(near.length).toBeGreaterThan(5);
    for (const p of near) expect(Math.abs((p.x - cx) * across.x - (p.y - cy) * across.z)).toBeLessThan(1);
  });

  it("each is one mesh, and only the tower brings a surface of its own", () => {
    const layer = createLandmarks(details.sights, SIGHTS);
    const own = details.sights.map((s, i) => {
      const grain = (layer.object!.children[i] as Mesh).geometry.getAttribute("grain");
      return { key: s.key, own: Array.from({ length: grain.count }, (_, k) => grain.getW(k)).some((w) => w > 1) };
    });
    expect(layer.object!.children).toHaveLength(details.sights.length);
    expect(own.filter((o) => o.own).map((o) => o.key)).toEqual(["torre-glories"]);
  });
});

describe("glances", () => {
  const gone = new Set(details.replaced);
  const { tops } = createLandmarks(details.sights, SIGHTS);
  const look = glances(track, scene.buildings.filter((_, i) => !gone.has(i)), details.sights.map((s, i) => ({ ...s, top: tops[i] })));

  it("come before the Monumental, Colom, the port towers and the Torre Glòries, and not in between", () => {
    for (const km of [1.4, 23.55, 26.9, 32.9]) expect(look(km)?.weight, String(km)).toBeGreaterThan(0.9);
    for (const km of [0.2, 10, 20, 29, 38]) expect(look(km), String(km)).toBeUndefined();
  });

  it("come and go without a jump", () => {
    let prev = 0;
    for (let km = 0; km < 42; km += 0.004) {
      const w = look(km)?.weight ?? 0;
      expect(Math.abs(w - prev), km.toFixed(3)).toBeLessThan(0.09);
      prev = w;
    }
  });

  it("look flatter and higher at a tower than at a house, so more of it is in the frame", () => {
    const [low, tower] = [look(1.4)!, look(32.9)!];
    expect(low.tilt).toBeCloseTo(GLANCE_TILT, 6);
    expect(tower.tilt!).toBeLessThan(GLANCE_TILT * 0.75);
    expect(tower.lift!).toBeGreaterThan(low.lift!);
  });

  it("do not happen with a house between camera and runner", () => {
    const sight = { key: "x", ring: box(track.at(1).x, track.at(1).y, 5), top: 40 };
    const wall = { ring: box(track.at(0.7).x, track.at(0.7).y, 95), h: 300 };
    expect(glances(track, [], [sight])(0.8)?.weight).toBeGreaterThan(0.9);
    expect(glances(track, [wall], [sight])(0.8)).toBeUndefined();
  });

  it("turn the camera above the roofs, and not in 2D", () => {
    const overview: Pose = { x: 0, y: 0, dist: 9000, tilt: 50 * DEG, heading: Math.PI / 2 };
    const a = { x: 0, y: 0, heading: 0, look: { x: 100, y: 100, weight: 1, tilt: GLANCE_TILT, lift: 20 } };
    const settle = (flat: boolean) => {
      const rig = createRig(overview, { mode: "follow" });
      rig.setFlat(flat);
      let p = rig.step(1 / 60, a);
      for (let i = 0; i < 300; i++) p = rig.step(1 / 60, a);
      return p;
    };
    expect(settle(false)).toMatchObject({ dist: FOLLOW_DIST_M, lift: 20 });
    expect(settle(false).tilt).toBeCloseTo(GLANCE_TILT, 6);
    expect(settle(false).heading).toBeCloseTo(Math.PI / 4, 3);
    expect(settle(true).lift).toBeUndefined();
  });
});

describe("fitRoads: trees and streets fit together", () => {
  const street = { w: 12, line: [0, 0, 100, 0] };
  const course = [0, 50, 100, 50];
  const fit = (trees: number[]) => fitRoads(trees, [street], course, 10);

  it("draws a street as narrow as the trees at its kerb say", () => {
    const { streets, trees } = fit([20, 4.5, 60, -5]);
    expect(trees).toEqual([20, 4.5, 60, -5]);
    expect(streets[0].w).toBe(8);
  });

  it("leaves out a tree in the middle of a street or on the course, and keeps the width", () => {
    const { streets, trees } = fit([20, 1, 40, 53, 60, 20]);
    expect(trees).toEqual([60, 20]);
    expect(streets[0]).toBe(street);
  });

  it("keeps a tree beside the street and beside the course", () => {
    expect(fit([20, 7, 40, 56]).trees).toEqual([20, 7, 40, 56]);
  });

  it("leaves out a tree on a further strip without trees, and does not narrow a street for it", () => {
    const { streets, trees } = fitRoads([20, 57, 60, 20, 80, 5], [street], course, 10, { clear: [{ w: 18, line: [0, 50, 50, 50] }, { w: 3, line: [75, 5, 85, 5] }] });
    expect(trees).toEqual([60, 20]);
    expect(streets[0]).toBe(street);
  });

  it("a crossing is no wider than the narrowed street it lies on", () => {
    const streets = [{ w: 12, line: [0, 0, 100, 0] }, { w: 7, line: [50, 0, 50, 80] }, { w: 9, line: [100, 0, 200, 0] }];
    // One tree each at the kerb of the first two: 8 m and 4 m are left.
    const trees = [20, 4.5, 52.5, 40];
    // On the first street, at the corner with the side street, at the end where the third one goes on, and on the side street.
    const crossings = [20, 0.5, 0, 12, 50, 0, 180, 12, 100, 0, 0, 9, 50, 30, 90, 7, 150, 0, 0, 9];
    expect(fitRoads(trees, streets, course, 10, { crossings }).crossings).toEqual([20, 0.5, 0, 8, 50, 0, 180, 8, 100, 0, 0, 8, 50, 30, 90, 4, 150, 0, 0, 9]);
  });

  it("no crossing in Barcelona is wider than the street it lies on", () => {
    const trees: number[] = json("public/data/barcelona-2027/trees.json");
    const { streets, crossings } = fitRoads(trees, details.streets, track.xy.flat(), 10, { crossings: details.crossings });
    expect(crossings).toHaveLength(details.crossings.length);
    const distance = (line: number[], x: number, y: number) => {
      let best = Infinity;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [dx, dy] = [line[i + 2] - line[i], line[i + 3] - line[i + 1]];
        const t = Math.max(0, Math.min(1, ((x - line[i]) * dx + (y - line[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - line[i] - t * dx, y - line[i + 1] - t * dy));
      }
      return best;
    };
    let narrower = 0;
    for (let i = 0; i < crossings.length; i += 4) {
      const [x, y, , w] = crossings.slice(i, i + 4);
      const d = streets.map((s) => distance(s.line, x, y));
      expect(w, `${x}, ${y}`).toBeLessThanOrEqual(streets[d.indexOf(Math.min(...d))].w);
      if (w < details.crossings[i + 3]) narrower++;
    }
    expect(narrower).toBeGreaterThan(50);
  });

  it("leaves no tree on a carriageway or on the course band in Barcelona", () => {
    const trees: number[] = json("public/data/barcelona-2027/trees.json");
    const line = track.xy.flat();
    const { streets, trees: kept } = fitRoads(trees, details.streets, line, 10);
    expect(kept.length / 2).toBeGreaterThan(0.9 * (trees.length / 2));
    expect(fitRoads(kept, streets, line, 10).trees).toHaveLength(kept.length);
    expect(Math.min(...streets.map((s) => s.w))).toBeGreaterThanOrEqual(2);
  });
});
