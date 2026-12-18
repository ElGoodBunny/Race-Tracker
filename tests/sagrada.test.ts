import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { unpackScene } from "../src/lib/osm";
import { Color } from "three";
import { paintModel, sagradaGeometry, sagradaModel, sagradaParts } from "../src/lib/view3d/landmarks";
import { VIEW_TOKENS } from "../src/lib/view3d/view";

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
