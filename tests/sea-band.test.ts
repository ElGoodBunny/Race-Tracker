// Paket 053: the stretches at the sea, cut out of the ribbon exactly at the seaKm bounds, and the two rails along them.
import { describe, expect, it } from "vitest";
import { railIndices, railPositions, ribbonSections, seaStretches } from "../src/lib/view3d/geometry";

// Straight east, a point every 100 m, then a right angle north: 0 to 1 km east, 1 to 1.5 km north.
const xy: [number, number][] = [];
const km: number[] = [];
for (let i = 0; i <= 10; i++) (xy.push([i * 100, 0]), km.push(i / 10));
for (let i = 1; i <= 5; i++) (xy.push([1000, i * 100]), km.push(1 + i / 10));
const sections = ribbonSections(xy, km);

describe("seaStretches", () => {
  it("cuts at the bounds between route points", () => {
    const [s] = seaStretches(sections, [[0.234, 0.567]]);
    expect(s[0].km).toBeCloseTo(0.234, 9);
    expect(s[0].x).toBeCloseTo(234, 6);
    expect(s[s.length - 1].km).toBeCloseTo(0.567, 9);
    expect(s[s.length - 1].x).toBeCloseTo(567, 6);
    expect(s.map((p) => p.km)).toEqual([...s.map((p) => p.km)].sort((a, b) => a - b));
    // Route points inside the range stay as they are, with their mitre.
    expect(s.slice(1, -1).map((p) => p.x)).toEqual([300, 400, 500]);
  });

  it("keeps the length of the range and follows a bend", () => {
    const [s] = seaStretches(sections, [[0.95, 1.25]]);
    let len = 0;
    for (let i = 1; i < s.length; i++) len += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
    expect(len).toBeCloseTo(300, 6);
    expect(s[s.length - 1].y).toBeCloseTo(250, 6);
    // Metres along the band carry on from the ribbon, for the same texture offset.
    expect(s[0].m).toBeCloseTo(950, 6);
  });

  it("clamps to the course and drops what lies outside or is empty", () => {
    const out = seaStretches(sections, [[-1, 0.05], [1.4, 9], [3, 4], [0.5, 0.5], [0.7, 0.6]]);
    expect(out).toHaveLength(2);
    expect(out[0][0].km).toBe(0);
    expect(out[0][out[0].length - 1].km).toBeCloseTo(0.05, 9);
    expect(out[1][out[1].length - 1].km).toBe(1.5);
  });

  it("gives nothing without seaKm (Hamburg)", () => {
    expect(seaStretches(sections, [])).toEqual([]);
    expect(railIndices([])).toHaveLength(0);
    expect(railPositions([], 6, 8)).toHaveLength(0);
  });
});

describe("rails", () => {
  it("lie on both sides of the band, between inner and outer distance", () => {
    const st = seaStretches(sections, [[0.2, 0.4]]);
    const p = railPositions(st, 6, 8);
    const n = st[0].length;
    // 2 rails × n sections × 2 vertices × xyz. Course runs east, so the left is north (three.js z = -y).
    expect(p).toHaveLength(2 * n * 2 * 3);
    const zs = new Set(Array.from({ length: p.length / 3 }, (_, i) => Math.round(p[i * 3 + 2] * 1000) / 1000));
    expect([...zs].sort((a, b) => a - b)).toEqual([-8, -6, 6, 8]);
    for (let i = 0; i < p.length; i += 3) expect(p[i + 1]).toBe(0);
  });

  it("indexes two triangles per stretch and rail, facing up", () => {
    const st = seaStretches(sections, [[0.2, 0.4], [1.1, 1.3]]);
    const idx = railIndices(st);
    const stretches = st.reduce((a, s) => a + 2 * (s.length - 1), 0);
    expect(idx).toHaveLength(stretches * 6);
    const p = railPositions(st, 6, 8);
    expect(Math.max(...idx)).toBe(p.length / 3 - 1);
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [p[i * 3], p[i * 3 + 2]]);
      // Normal y of the triangle in three.js axes, up is positive.
      const ny = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
      expect(ny).toBeGreaterThan(0);
    }
  });

  it("Barcelona: three stretches with the bounds from the config", async () => {
    const bcn = (await import("../src/content/races/barcelona-2027.json")).default as unknown as { course: { route: [number, number][]; km: number[]; seaKm: [number, number][] } };
    const c = bcn.course;
    const s = seaStretches(ribbonSections(c.route.map(([la, ln]) => [ln * 1e5, la * 1e5]), c.km), c.seaKm);
    expect(s.map((x) => [x[0].km, x[x.length - 1].km])).toEqual(c.seaKm);
  });
});
