import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { unpackScene } from "../src/lib/osm";
import { Box3, BufferAttribute, Color, Vector3, type Mesh } from "three";
import { createLandmarks, paintModel, sagradaDetail, sagradaGeometry, sagradaModel, sagradaParts } from "../src/lib/view3d/landmarks";
import { VIEW_TOKENS, momentDepth } from "../src/lib/view3d/view";

// Package 042. Heights from the English Wikipedia article "Sagrada Família" (wikitext read 02.12.2026): Jesus tower
// 172.5 m, finished 2026; nave vault 45 m, central vault 60 m, apse vault 75 m; fourteen spires stand, the Glory
// facade is unfinished. The article gives only the order of the other towers: apostles, Evangelists, Mary, Jesus.
const bcn = unpackScene(JSON.parse(readFileSync("public/data/barcelona-2027/scene.json", "utf8")));
const ring = bcn.landmarks!.find((l) => l.key === "sagrada-familia")!.ring;
const parts = sagradaParts(ring);
const towers = parts.filter((p) => p.kind === "tower");

function inside(r: number[], x: number, y: number) {
  let c = false;
  for (let i = 0; i + 3 < r.length; i += 2) {
    const [x1, y1, x2, y2] = [r[i], r[i + 1], r[i + 2], r[i + 3]];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c;
  }
  return c;
}

describe("Sagrada Família model", () => {
  it("has the fourteen towers that stand in 2026, the Jesus tower 172.5 m high", () => {
    expect(towers).toHaveLength(14);
    expect(Math.max(...towers.map((t) => t.top))).toBe(172.5);
    expect(towers.filter((t) => t.top === 172.5)).toHaveLength(1);
  });

  it("orders the towers as the article does: apostles below Evangelists below Mary below Jesus", () => {
    const top = (name: string) => towers.filter((t) => t.name === name).map((t) => t.top);
    expect(top("apostle")).toHaveLength(8);
    expect(top("evangelist")).toHaveLength(4);
    expect(Math.max(...top("apostle"))).toBeLessThan(Math.min(...top("evangelist")));
    expect(Math.max(...top("evangelist"))).toBeLessThan(top("mary")[0]);
    expect(top("mary")[0]).toBeLessThan(top("jesus")[0]);
  });

  it("puts every tower on the footprint, the Jesus tower in the middle of the four Evangelists", () => {
    for (const t of towers) expect(inside(ring, t.x, t.y)).toBe(true);
    const jesus = towers.find((t) => t.name === "jesus")!;
    const ev = towers.filter((t) => t.name === "evangelist");
    const cx = ev.reduce((s, t) => s + t.x, 0) / 4;
    const cy = ev.reduce((s, t) => s + t.y, 0) / 4;
    expect(Math.hypot(jesus.x - cx, jesus.y - cy)).toBeLessThan(0.5);
  });

  it("puts the Passion towers to the south west and the Nativity towers to the north east, none on the Glory side", () => {
    const apostles = towers.filter((t) => t.name === "apostle");
    const jesus = towers.find((t) => t.name === "jesus")!;
    const sw = apostles.filter((t) => t.x < jesus.x && t.y < jesus.y);
    const ne = apostles.filter((t) => t.x > jesus.x && t.y > jesus.y);
    expect(sw).toHaveLength(4);
    expect(ne).toHaveLength(4);
    const mary = towers.find((t) => t.name === "mary")!;
    // The apse with the Mary tower is to the north west, towards Carrer de Provença.
    expect(mary.x).toBeLessThan(jesus.x);
    expect(mary.y).toBeGreaterThan(jesus.y);
  });

  it("builds one geometry from 0 to 172.5 m with the cross, at most 8,000 triangles (package 043)", () => {
    const g = sagradaGeometry(ring);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 6);
    expect(g.boundingBox!.max.y).toBeCloseTo(172.5, 6);
    const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    expect(tris).toBeLessThan(8000);
  });
});

describe("Sagrada Família colours (package 043)", () => {
  const { geometry, ranges } = sagradaModel(ring);
  const n = geometry.getAttribute("position").count;

  it("gives every vertex exactly one colour", () => {
    expect(geometry.getAttribute("color").count).toBe(n);
    const sorted = [...ranges].sort((a, b) => a.start - b.start);
    let at = 0;
    for (const r of sorted) {
      expect(r.start).toBe(at);
      at += r.count;
    }
    expect(at).toBe(n);
  });

  it("is stone, with colourful tips on the 8 apostle towers and a light cross and star", () => {
    const keys = ranges.map((r) => r.key);
    expect(new Set(keys)).toEqual(new Set(["landmark", "building", "flag-1", "flag-2", "flag-3", "flag-4"]));
    expect(ranges.filter((r) => r.key.startsWith("flag-") && r.part === "tip")).toHaveLength(8);
    expect(ranges.filter((r) => r.key === "building").map((r) => r.part).sort()).toEqual(["cross", "star"]);
  });

  it("paints from the tokens and again on a theme change", () => {
    const tokens = { landmark: "#D9C29B", building: "#FFFFFF", "flag-1": "#E2501B", "flag-2": "#E9B517", "flag-3": "#1F6FC0", "flag-4": "#1D7F55" };
    const color = geometry.getAttribute("color");
    const check = (t: Record<string, string>) => {
      paintModel(geometry, ranges, t);
      for (const r of ranges) {
        const c = new Color(t[r.key]);
        expect([color.getX(r.start), color.getY(r.start), color.getZ(r.start)]).toEqual([c.r, c.g, c.b].map((v) => expect.closeTo(v, 5)));
      }
    };
    check(tokens);
    check({ ...tokens, landmark: "#6E6252", building: "#434343" });
  });
});

describe("Sagrada Família tokens on the race page (package 043)", () => {
  it("are read by the race page, so the model is painted there and on a theme change", () => {
    const { ranges } = sagradaModel(ring);
    for (const key of new Set(ranges.map((r) => r.key))) expect(VIEW_TOKENS as readonly string[]).toContain(key);
  });
});

// Package 082: a second model for close up. Heights from sagradafamilia.org (booklets 5, 7 and 10, see landmarks.ts).
describe("Sagrada Família close up (package 082)", () => {
  const { geometry, ranges } = sagradaDetail(ring);
  const position = geometry.getAttribute("position");
  const jesus = towers.find((t) => t.name === "jesus")!;
  /** Box of all pieces of a part, in scene metres (x east, y up, z south). */
  const box = (part: string, key?: string) => {
    const b = new Box3();
    const v = new Vector3();
    for (const r of ranges) if (r.part === part && (!key || r.key === key)) for (let i = r.start; i < r.start + r.count; i++) b.expandByPoint(v.fromBufferAttribute(position, i));
    return b;
  };
  const middle = (part: string) => box(part).getCenter(new Vector3());

  it("has the parts one knows the church by", () => {
    const parts = new Set(ranges.map((r) => r.part));
    for (const part of [
      "apostle", "pinnacle", "evangelist", "ox", "lion", "eagle", "angel", "mary", "crown", "star", "jesus", "cross",
      "nativity", "portal", "cypress", "passion", "column", "gallery", "nave", "aisle", "pediment", "fruit", "roof",
      "apse", "chapel", "sacristy", "cloister", "glory",
    ]) expect(parts, part).toContain(part);
  });

  it("stands on the ground and ends with the cross at 172.5 m, at most 30,000 triangles in one geometry", () => {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 3);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(172.5, 3);
    expect(box("cross").max.y).toBeCloseTo(172.5, 3);
    expect(position.count / 3).toBeLessThanOrEqual(30_000);
    expect(geometry.index).toBeNull();
    for (const v of position.array as Float32Array) if (!Number.isFinite(v)) throw new Error("a corner without a place");
  });

  it("has the measured heights: cross 17 × 13.5 m, star 138 m, Evangelists 135 m, sacristy 43 m, apse pinnacles below 50 m", () => {
    const cross = box("cross");
    expect(cross.max.y - cross.min.y).toBeCloseTo(17, 1);
    // Turned with the church by about 45°, so the box is the diagonal of the four arms.
    expect(Math.hypot(cross.max.x - cross.min.x, cross.max.z - cross.min.z)).toBeGreaterThan(13.5);
    expect(box("star").max.y).toBeCloseTo(138, 1);
    for (const f of ["ox", "lion", "eagle", "angel"]) expect(box(f).max.y).toBeLessThanOrEqual(135.01);
    expect(Math.max(...["ox", "lion", "eagle", "angel", "wings"].map((f) => box(f).max.y))).toBeCloseTo(135, 1);
    expect(box("sacristy").max.y).toBeCloseTo(43, 1);
    expect(box("chapel").max.y).toBeLessThanOrEqual(50);
    expect(box("chapel").max.y).toBeGreaterThan(47);
    expect(box("pinnacle").max.y).toBeLessThanOrEqual(120);
    expect(box("pinnacle").max.y).toBeGreaterThan(98.5);
  });

  it("counts the pieces of the sources: 18 columns above 6 on the Passion facade, 7 chapels, 3 portals, 4 figures", () => {
    const n = (part: string) => ranges.filter((r) => r.part === part).length;
    expect(n("column")).toBe(6);
    expect(n("bone")).toBe(18);
    expect(n("window-apse")).toBe(7);
    expect(n("portal")).toBe(3);
    expect(n("apostle")).toBe(8);
    expect(n("evangelist")).toBe(4);
    expect(n("pediment-aisle")).toBe(12);
    expect(n("fruit")).toBe(12);
  });

  it("turns the facades the right way: Nativity north east, Passion south west, sacristy north west, Glory south east", () => {
    // Scene x is east, z is south.
    const nativity = middle("nativity");
    expect(nativity.x).toBeGreaterThan(jesus.x + 15);
    expect(-nativity.z).toBeGreaterThan(jesus.y + 15);
    const passion = middle("gallery");
    expect(passion.x).toBeLessThan(jesus.x - 15);
    expect(-passion.z).toBeLessThan(jesus.y - 15);
    const sacristy = middle("sacristy");
    expect(sacristy.x).toBeLessThan(jesus.x - 40);
    const glory = middle("glory");
    expect(glory.x).toBeGreaterThan(jesus.x + 15);
    expect(-glory.z).toBeLessThan(jesus.y - 15);
  });

  it("gives every vertex exactly one colour from a token of the view", () => {
    let at = 0;
    for (const r of ranges) {
      expect(r.start).toBe(at);
      at += r.count;
      expect(VIEW_TOKENS as readonly string[]).toContain(r.key);
    }
    expect(at).toBe(position.count);
    expect(geometry.getAttribute("color").count).toBe(at);
  });

  it("has the sound openings of the bell towers as a pattern of the shader, not as triangles", () => {
    const carve = geometry.getAttribute("carve") as BufferAttribute;
    expect(carve.count).toBe(position.count);
    for (const r of ranges.filter((r) => r.part === "apostle")) {
      const kinds = new Set<number>();
      for (let i = r.start; i < r.start + r.count; i++) kinds.add(carve.getZ(i));
      expect(kinds.has(1)).toBe(true);
    }
  });

  it("leaves the model for the overview as it was", () => {
    const far = sagradaModel(ring);
    const cm = Int32Array.from(far.geometry.getAttribute("position").array as Float32Array, (v) => Math.round(v * 100));
    expect(cm.length / 9).toBe(6224);
    expect(createHash("sha256").update(cm).digest("hex")).toBe("99ca7492a5574840a47d9417da2cfcf9812d66fff7ad093464aa3b686b806270");
    expect(createHash("sha256").update(JSON.stringify(far.ranges)).digest("hex")).toBe("00138d0360c7246eade8923044dec1e1c570ca0fd065c0153b4f20304b8e5b09");
  });
});

describe("Sagrada Família, one model at a time (package 082)", () => {
  const tokens = (hex: string) => Object.fromEntries(VIEW_TOKENS.map((k) => [k, hex]));
  const meshes = (l: ReturnType<typeof createLandmarks>) => l.object!.children as Mesh[];
  const tris = (m: Mesh) => m.geometry.getAttribute("position").count / 3;

  it("shows either the plain or the detailed model, never both, never none", () => {
    const layer = createLandmarks(bcn.landmarks!);
    expect(meshes(layer)).toHaveLength(2);
    const seen = () => meshes(layer).filter((m) => m.visible).map(tris);
    expect(seen()).toEqual([6224]);
    layer.setNear(true);
    expect(seen()).toHaveLength(1);
    expect(seen()[0]).toBeGreaterThan(6224);
    layer.setNear(false);
    expect(seen()).toEqual([6224]);
  });

  it("keeps a landmark without a second model visible at any distance", () => {
    const hh = unpackScene(JSON.parse(readFileSync("public/data/hamburg-2026/scene.json", "utf8")));
    const layer = createLandmarks(hh.landmarks!);
    layer.setNear(true);
    expect(meshes(layer).map((m) => m.visible)).toEqual([true]);
  });

  it("paints both models again on a theme change", () => {
    const layer = createLandmarks(bcn.landmarks!);
    for (const hex of ["#D9C29B", "#6E6252"]) {
      layer.setColors!(tokens(hex), false);
      const want = new Color(hex);
      for (const m of meshes(layer)) {
        const c = m.geometry.getAttribute("color");
        for (const i of [0, Math.floor(c.count / 2), c.count - 1]) expect(c.getX(i)).toBeCloseTo(want.r, 5);
      }
    }
  });
});

describe("how far one sees in the moment (package 082)", () => {
  it("ends behind the landmark, never further than before and never closer than the city around the runner", () => {
    // Fog starts at 900/140 of this depth (depthRange in scene.ts).
    const clear = (d: number) => (momentDepth(d) * 900) / 140;
    for (const d of [300, 500, 680, 800]) expect(clear(d)).toBeGreaterThan(d);
    expect(momentDepth(2000)).toBe(145);
    expect(momentDepth(0)).toBeGreaterThanOrEqual(80);
    expect(momentDepth(500)).toBeLessThanOrEqual(momentDepth(700));
    // Zoomed out the follow camera sees further, so the fog stays further away.
    expect(momentDepth(400, 400)).toBeGreaterThan(momentDepth(400, 230));
  });
});
