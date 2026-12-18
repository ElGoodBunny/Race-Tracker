import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { unpackScene } from "../src/lib/osm";
import { ELPHI_WAVE, elphiModel, paintModel } from "../src/lib/view3d/landmarks";
import { VIEW_TOKENS } from "../src/lib/view3d/view";
import { makeLocal } from "../src/lib/view3d/world";

// Package 067. Form from legacy/hamburg-2026.html (buildLandmarks): brick warehouse 37 m high, wavy glass top up to
// 108 m. The footprint is the OSM outline of way 24981342 (Overpass cache of 13.11.2026).
const scene = unpackScene(JSON.parse(readFileSync("public/data/hamburg-2026/scene.json", "utf8")));
const [ex, ey] = makeLocal(scene.origin).toXY(53.5413, 9.9841);

function inside(r: number[], x: number, y: number) {
  let c = false;
  for (let i = 0; i + 3 < r.length; i += 2) {
    const [x1, y1, x2, y2] = [r[i], r[i + 1], r[i + 2], r[i + 3]];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c;
  }
  return c;
}

describe("Elbphilharmonie in the Hamburg scene", () => {
  it("is no OSM block any more, only the one way 24981342 is gone", () => {
    expect(scene.buildings.filter((b) => inside(b.ring, ex, ey))).toEqual([]);
    expect(scene.buildings).toHaveLength(12680 - 1);
  });

  it("keeps the OSM outline as the footprint of the model", () => {
    expect(scene.landmarks?.map((l) => l.key)).toEqual(["elbphilharmonie"]);
    expect(inside(scene.landmarks![0].ring, ex, ey)).toBe(true);
  });
});

describe("Elbphilharmonie model", () => {
  const ring = scene.landmarks!.find((l) => l.key === "elbphilharmonie")!.ring;
  const { geometry, ranges } = elphiModel(ring);
  const pos = geometry.getAttribute("position");
  const n = pos.count;
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, i);
  let cx = 0;
  let cy = 0;
  const pts = (ring.length - 2) / 2;
  for (let i = 0; i < ring.length - 2; i += 2) [cx, cy] = [cx + ring[i] / pts, cy + ring[i + 1] / pts];

  it("stands from 0 to the 108 m of the legacy wave, on the footprint, under 2,000 triangles", () => {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 6);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(108, 6);
    expect(Math.max(...ELPHI_WAVE.map(([, h]) => h))).toBe(108);
    for (let i = 0; i < n; i++) {
      const p = v(i);
      // Corners lie on the outline, so test a point moved 1 cm towards the middle.
      const [x, y] = [p.x, -p.z];
      const d = Math.hypot(cx - x, cy - y) || 1;
      expect(inside(ring, x + ((cx - x) / d) * 0.01, y + ((cy - y) / d) * 0.01)).toBe(true);
    }
    expect(n / 3).toBeLessThan(2000);
  });

  it("is brick up to 37 m and glass above, the peak east of the middle as in the legacy", () => {
    expect(new Set(ranges.map((r) => r.key))).toEqual(new Set(["landmark-brick", "landmark-glass"]));
    for (const r of ranges) {
      for (let i = r.start; i < r.start + r.count; i++) {
        const y = v(i).y;
        if (r.key === "landmark-brick") expect(y).toBeLessThanOrEqual(37 + 1e-6);
        else expect(y).toBeGreaterThanOrEqual(37 - 1e-6);
      }
    }
    let top = v(0);
    for (let i = 1; i < n; i++) if (v(i).y > top.y) top = v(i);
    // Legacy profile: peak at 14 of -58 to 58, east of the middle of the footprint.
    const xs = ring.filter((_, i) => i % 2 === 0);
    expect(top.x).toBeGreaterThan((Math.min(...xs) + Math.max(...xs)) / 2);
  });

  it("turns every face outwards or up, so nothing is hidden by back face culling", () => {
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [v(i), v(i + 1), v(i + 2)];
      const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
      if (normal.length() < 1e-9) continue;
      normal.normalize();
      const mid = a.clone().add(b).add(c).divideScalar(3);
      const out = new Vector3(mid.x - cx, 0, mid.z + cy).normalize();
      expect(normal.y > 0.2 || normal.dot(out) > 0).toBe(true);
    }
  });

  it("paints from the tokens and again on a theme change", () => {
    const color = geometry.getAttribute("color");
    expect(color.count).toBe(n);
    paintModel(geometry, ranges, { "landmark-brick": "#ff0000", "landmark-glass": "#0000ff" });
    const glass = ranges.find((r) => r.key === "landmark-glass")!;
    expect([color.getX(glass.start), color.getY(glass.start), color.getZ(glass.start)]).toEqual([0, 0, 1]);
  });
});

describe("Elbphilharmonie tokens", () => {
  it("are read by the race page", () => {
    for (const key of ["landmark-brick", "landmark-glass"]) expect(VIEW_TOKENS as readonly string[]).toContain(key);
  });

  it("are set in the light theme and in both dark blocks of tokens.css", () => {
    const css = readFileSync("src/styles/tokens.css", "utf8");
    for (const key of ["landmark-brick", "landmark-glass"]) expect(css.match(new RegExp(`--${key}:#[0-9A-Fa-f]{6}`, "g"))).toHaveLength(3);
  });
});
