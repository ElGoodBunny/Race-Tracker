import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { unpackScene } from "../src/lib/osm";
import { sagradaGeometry, sagradaParts } from "../src/lib/view3d/landmarks";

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

  it("builds one geometry from 0 to 172.5 m, small enough for the budget", () => {
    const g = sagradaGeometry(ring);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 6);
    expect(g.boundingBox!.max.y).toBeCloseTo(172.5, 6);
    const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    expect(tris).toBeLessThan(2000);
  });
});
