import { readFileSync } from "node:fs";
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

  it("leaves no tree on a carriageway or on the course band in Barcelona", () => {
    const trees: number[] = json("public/data/barcelona-2027/trees.json");
    const line = track.xy.flat();
    const { streets, trees: kept } = fitRoads(trees, details.streets, line, 10);
    expect(kept.length / 2).toBeGreaterThan(0.9 * (trees.length / 2));
    expect(fitRoads(kept, streets, line, 10).trees).toHaveLength(kept.length);
    expect(Math.min(...streets.map((s) => s.w))).toBeGreaterThanOrEqual(2);
  });
});
