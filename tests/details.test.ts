import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { coverage, osmToDetails, packDetails, detailsFor, sceneKey, simplifyLine, streetWidth, unpackDetails, type PackedDetails } from "../src/lib/details";
import { unpackScene, type OverpassElement } from "../src/lib/osm";
import { cellMesh, streetMesh } from "../src/lib/view3d/geometry";
import { createCity } from "../src/lib/view3d/scene";
import { makeLocal, makeTrack } from "../src/lib/view3d/world";
import { beachCoast, coastOf, extendSea, seaLooks } from "../src/lib/view3d/sea";

const O: [number, number] = [41.4, 2.17];
const local = makeLocal(O);
// makeLocal is linear, so one step in each direction gives the way back from metres to degrees.
const [mx] = local.toXY(O[0], O[1] + 0.01);
const [, my] = local.toXY(O[0] + 0.01, O[1]);
const at = (x: number, y: number) => ({ lat: O[0] + (y / my) * 0.01, lon: O[1] + (x / mx) * 0.01 });
const way = (id: number, tags: Record<string, string>, pts: number[][]): OverpassElement => ({ type: "way", id, tags, geometry: pts.map(([x, y]) => at(x, y)) });
const box = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const node = (id: number, tags: Record<string, string>, x: number, y: number): OverpassElement => ({ type: "node", id, tags, ...at(x, y) });
const route: [number, number][] = [O, [at(1000, 0).lat, at(1000, 0).lon]];
const building = { ring: box(20, 20, 60, 60).flat(), h: 20 };
const make = (els: OverpassElement[], parks: number[][] = []) => osmToDetails(els, route, 600, { buildings: [building], parks });

describe("osmToDetails", () => {
  it("nimmt Fahrbahnen, aber keine Tunnel und keine Gehwege", () => {
    const d = make([
      way(1, { highway: "primary" }, [[0, 0], [100, 0]]),
      way(2, { highway: "primary", tunnel: "yes" }, [[0, 10], [100, 10]]),
      way(3, { highway: "footway" }, [[0, 20], [100, 20]]),
    ]);
    expect(d.streets).toEqual([{ w: 13, line: [0, 0, 100, 0] }]);
    expect(streetWidth({ highway: "residential", lanes: "3" })).toBe(10);
    expect(streetWidth({ highway: "residential", width: "8.2" })).toBe(8);
  });

  it("legt nur belegte Zebrastreifen quer auf ihre Straße", () => {
    const d = make([
      way(1, { highway: "tertiary" }, [[50, -50], [50, 50]]),
      node(2, { highway: "crossing", "crossing:markings": "zebra" }, 50, 10),
      node(3, { highway: "crossing", crossing: "traffic_signals" }, 50, 20),
      node(4, { highway: "crossing", crossing: "uncontrolled", "crossing:markings": "no" }, 50, 30),
    ]);
    expect(d.crossings).toEqual([50, 10, 90, 9]);
  });

  it("ersetzt ein Haus durch seine Teile, wenn sie es bedecken und verschieden hoch sind", () => {
    const halves = [way(1, { "building:part": "yes", "building:levels": "1" }, box(20, 20, 40, 60)), way(2, { "building:part": "yes", "building:levels": "6" }, box(40, 20, 60, 60))];
    const d = make(halves);
    expect(d.replaced).toEqual([0]);
    expect(d.blocks.map((b) => b.h).sort((a, b) => a - b)).toEqual([4.5, 20.5]);
  });

  it("zählt gestapelte Teile nicht doppelt: ein halb bedecktes Haus bleibt stehen", () => {
    const tower = [1, 2, 3].map((i) => way(i, { "building:part": "yes", height: String(10 * i) }, box(20, 20, 40, 60)));
    const d = make(tower);
    expect(d.replaced).toEqual([]);
    // Only the part above the roof stays, and it starts at the roof.
    expect(d.blocks).toHaveLength(1);
    expect(d.blocks[0]).toMatchObject({ h: 30, base: 20 });
    expect(coverage(building, [{ ring: box(20, 20, 40, 60).flat() }, { ring: box(20, 20, 40, 60).flat() }])).toBeCloseTo(0.5, 1);
  });

  it("lässt schwebende Teile und schon bekanntes Grün weg", () => {
    const wood = box(100, 100, 150, 150);
    const known = make([way(1, { "building:part": "yes", height: "40", min_height: "30" }, box(20, 20, 60, 60)), way(2, { natural: "wood" }, wood)], [wood.flat()]);
    expect(known.blocks).toEqual([]);
    expect(known.green).toEqual([]);
    expect(make([way(2, { natural: "wood" }, wood)]).green).toHaveLength(1);
  });

  it("übersteht Packen und Entpacken", () => {
    const d = make([
      way(1, { highway: "primary" }, [[0, 0], [50, 7], [100, 0]]),
      way(2, { natural: "beach" }, box(100, 100, 150, 150)),
      way(3, { "building:part": "yes", height: "30" }, box(20, 20, 40, 60)),
      node(4, { natural: "tree", leaf_type: "palm" }, 12, 13),
    ]);
    expect(d.palms).toEqual([12, 13]);
    expect(unpackDetails(JSON.parse(JSON.stringify(packDetails(d))))).toEqual(d);
  });

  it("vereinfacht Linien, behält aber die Enden", () => {
    expect(simplifyLine([0, 0, 50, 0.2, 100, 0], 0.75)).toEqual([0, 0, 100, 0]);
    expect(simplifyLine([0, 0, 50, 20, 100, 0], 0.75)).toEqual([0, 0, 50, 20, 100, 0]);
  });
});

describe("Geometrie der Details", () => {
  it("Straßen liegen flach, schauen nach oben und reichen über ihre Enden hinaus", () => {
    const m = streetMesh([{ w: 6, line: [0, 0, 100, 0] }, { w: 4, line: [0, 0, 0, 50, 50, 50, 50, 0, 0, 0] }]);
    expect(Math.min(...m.positions.filter((_, i) => i % 3 === 0))).toBeLessThanOrEqual(-3);
    for (const v of m.positions) expect(Number.isFinite(v)).toBe(true);
    const p = (i: number) => [m.positions[3 * i], m.positions[3 * i + 2]];
    const [a, b, c] = [p(m.indices[0]), p(m.indices[1]), p(m.indices[2])];
    expect((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])).toBeGreaterThan(0);
  });

  it("ein Aufsatz beginnt auf dem Dach", () => {
    const ys = cellMesh([{ ring: box(0, 0, 10, 10).flat(), h: 30, base: 20 }]).mesh.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBe(20);
  });

  it("die Stadt nutzt Gebäudeteile nur nah dran", () => {
    const scene = { origin: O, buildings: [building], parks: [], water: [], trees: [] };
    const d = make([way(1, { "building:part": "yes", height: "5" }, box(20, 20, 40, 60)), way(2, { "building:part": "yes", height: "25" }, box(40, 20, 60, 60))]);
    const index = (city: ReturnType<typeof createCity>) => {
      const [coarse, fine] = city.group.children.filter((c) => c.type === "Group");
      const count = (g: typeof coarse) => g.children.reduce((n, m) => n + Math.min((m as any).geometry.index.count, (m as any).geometry.drawRange.count), 0);
      return [count(coarse), count(fine)];
    };
    const [one, two] = index(createCity(scene, d));
    expect(two).toBe(2 * one);
    expect(index(createCity(scene))).toEqual([one, one]);
  });
});

describe("Meer", () => {
  // Shore from south west to north east, sea in the south east, cut at x = 2000 and y = -1000 like in scene.json.
  const shore: [number, number][] = [[0, -1000], [300, -500], [900, 0], [2000, 900]];
  const ring = [...shore, [2000, -1000], [0, -1000]].flat();

  it("findet die Küste und verlängert das Meer nur zur offenen Seite", () => {
    expect(coastOf(ring)).toEqual(shore);
    const big = extendSea(ring);
    const xs = big.filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs)).toBeGreaterThan(30_000);
    const inside = (x: number, y: number) => {
      let hit = false;
      for (let i = 0, j = big.length - 2; i < big.length; j = i, i += 2) if (big[i + 1] > y !== big[j + 1] > y && x < ((big[j] - big[i]) * (y - big[i + 1])) / (big[j + 1] - big[i + 1]) + big[i]) hit = !hit;
      return hit;
    };
    expect(inside(10_000, -5000)).toBe(true);
    expect(inside(-5000, 5000)).toBe(false);
    expect(inside(300, 500)).toBe(false);
  });

  it("hält ein eckiges Becken nicht für die Küste", () => {
    expect(coastOf(box(0, 0, 50, 25).flat())).toBeNull();
  });

  it("Brandung nur am Strand", () => {
    const coast: [number, number][] = Array.from({ length: 11 }, (_, i) => [i * 100, 0]);
    expect(beachCoast(coast, [box(290, 5, 610, 50).flat()])).toEqual([coast.slice(3, 7)]);
    expect(beachCoast(coast, [])).toEqual([]);
  });

  for (const slug of ["barcelona-2027", "hamburg-2026"]) {
    const scene = unpackScene(JSON.parse(readFileSync(`public/data/${slug}/scene.json`, "utf8")));
    const course = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8")).course;
    if (slug === "hamburg-2026") {
      it("Hamburg hat kein Meer", () => expect(scene.water.some((w) => coastOf(w.ring))).toBe(false));
      continue;
    }
    it("Barcelona: die Kamera schaut nach Südosten aufs Meer, weich ein und aus", () => {
      expect(scene.water.filter((w) => coastOf(w.ring))).toHaveLength(1);
      const look = seaLooks(makeTrack(course, makeLocal(scene.origin)), scene, course.seaKm);
      expect(look(20)).toBeUndefined();
      for (const [a, b] of course.seaKm) {
        expect(Math.cos(look((a + b) / 2)!.bearing + Math.PI / 4)).toBeGreaterThan(0.7);
        expect(look(a + 0.001)!.weight).toBeLessThan(0.01);
        expect(look(b - 0.001)!.weight).toBeLessThan(0.01);
        // No jump: over 10 m the weight changes by at most a tenth.
        for (let km = a + 0.01; km + 0.01 < b; km += 0.01) expect(Math.abs(look(km + 0.01)!.weight - look(km)!.weight)).toBeLessThan(0.1);
      }
      expect(look(27.6)!.weight).toBe(1);
      // Tower blocks stand between the swung camera and the course here.
      expect(look(38.8)!.weight).toBe(0);
    });
  }
});

describe("details.json", () => {
  it("defekt oder zu einer anderen Szene: die Stadt kommt ohne Details", () => {
    const scene = unpackScene(JSON.parse(readFileSync("public/data/hamburg-2026/scene.json", "utf8")));
    const good = JSON.parse(readFileSync("public/data/hamburg-2026/details.json", "utf8")) as PackedDetails;
    expect(detailsFor(good, scene.buildings)?.streets.length).toBeGreaterThan(0);
    for (const bad of [null, {}, [], "x", { error: "x" }, { ...good, format: 2 }, { ...good, streets: undefined }]) {
      expect(detailsFor(bad as unknown as PackedDetails, scene.buildings)).toBeNull();
    }
    expect(detailsFor(good, scene.buildings.slice(1))).toBeNull();
  });

  for (const slug of ["barcelona-2027", "hamburg-2026"]) {
    const file = `public/data/${slug}/details.json`;
    it(`${slug}: gehört zur scene.json und bleibt unter 260 kB gzip`, () => {
      expect(existsSync(file)).toBe(true);
      const raw = readFileSync(file);
      const d = JSON.parse(raw.toString()) as PackedDetails;
      expect(d.scene).toBe(sceneKey(unpackScene(JSON.parse(readFileSync(`public/data/${slug}/scene.json`, "utf8"))).buildings));
      expect(gzipSync(raw).byteLength).toBeLessThanOrEqual(260 * 1024);
    });
  }
});
