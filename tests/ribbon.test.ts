import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import raceJson from "../src/content/races/hamburg-2026.json";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { openHairpins, ribbonIndices, ribbonPositions, ribbonSections, ribbonSplit, ribbonUVs, squareBends } from "../src/lib/view3d/geometry";
import { makeLocal, makeTrack } from "../src/lib/view3d/world";

const course = raceJson.course as unknown as CourseData;
const track = makeTrack(course, makeLocal(course.route[0]));
const sections = ribbonSections(track.xy, course.km);

// Straight east, a right angle to the north, then straight back south on the same line (a hairpin).
const xy: [number, number][] = [[0, 0], [100, 0], [100, 50], [100, 0]];
const simple = ribbonSections(xy, [0, 0.1, 0.15, 0.2]);

describe("ribbonSections", () => {
  it("has one section per route point with the metres along the course", () => {
    expect(sections).toHaveLength(course.route.length);
    expect(simple.map((s) => s.m)).toEqual([0, 100, 150, 200]);
    expect(simple.map((s) => s.km)).toEqual([0, 0.1, 0.15, 0.2]);
  });

  it("points left of the direction of travel and mitres a right angle", () => {
    expect([simple[0].nx, simple[0].ny]).toEqual([-0, 1]); // heading east, left is north
    expect(simple[1].miter).toBeCloseTo(Math.SQRT2, 9);
    expect(simple[1].nx).toBeCloseTo(-Math.SQRT1_2, 9);
    expect(simple[1].ny).toBeCloseTo(Math.SQRT1_2, 9);
  });

  it("caps the mitre, so a hairpin grows no spike", () => {
    expect(simple[2].miter).toBe(1);
    for (const s of sections) {
      expect(s.miter).toBeGreaterThanOrEqual(1 - 1e-9);
      expect(s.miter).toBeLessThanOrEqual(2);
      expect(Math.hypot(s.nx, s.ny)).toBeCloseTo(1, 9);
    }
  });
});

describe("openHairpins", () => {
  const W = 12;
  /** Areas of the two triangles of every stretch seen from above, negative when a triangle faces down (three.js culls it). */
  const areas = (s: ReturnType<typeof ribbonSections>) => {
    const p = ribbonPositions(s, W);
    const idx = ribbonIndices(s.length);
    const at = (i: number) => [p[3 * idx[i]], -p[3 * idx[i] + 2]];
    return Array.from({ length: idx.length / 3 }, (_, t) => {
      const [[ax, ay], [bx, by], [cx, cy]] = [at(3 * t), at(3 * t + 1), at(3 * t + 2)];
      return ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    });
  };

  it("an exact hairpin turns no triangle over, and the way back is as wide as the way in", () => {
    const s = ribbonSections(...openHairpins(xy, [0, 0.1, 0.15, 0.2]));
    const a = areas(s);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
    // The way back is the last stretch: 50 m long.
    expect(a.slice(-2)).toEqual([(50 * W) / 2, (50 * W) / 2]);
    expect(s.map((x) => x.km)).toEqual([0, 0.1, 0.15, 0.15, 0.2]);
    expect(s.map((x) => x.m)).toEqual([0, 100, 150, 150, 200]);
  });

  it("a turn too sharp for the mitre does not narrow the long stretch before it", () => {
    // 2 km out, 176° round, 20 m on: like the turn at km 33 in Barcelona.
    const r = (176 * Math.PI) / 180;
    const s = ribbonSections(...openHairpins([[0, 0], [2000, 0], [2000 + 20 * Math.cos(r), 20 * Math.sin(r)]], [0, 2, 2.02]));
    expect(s).toHaveLength(4);
    const across = (x: (typeof s)[number]) => Math.abs(x.ny) * x.miter;
    expect(across(s[0])).toBeCloseTo(1, 9);
    expect(across(s[1])).toBeCloseTo(1, 9);
    expect(areas(s).slice(-2).every((x) => Math.abs(x - (20 * W) / 2) < 0.01)).toBe(true);
  });

  it("leaves every other bend and the rest of the course as it is", () => {
    expect(openHairpins(xy.slice(0, 3), [0, 0.1, 0.15])).toEqual([xy.slice(0, 3), [0, 0.1, 0.15]]);
    const [pts, km] = openHairpins(track.xy, course.km);
    expect(pts.filter((p, i) => !i || p !== pts[i - 1])).toEqual(track.xy);
    expect(km.filter((k, i) => !i || k !== km[i - 1])).toEqual(course.km);
  });

  it("the run part ends at the turn on the side of the way in and goes on along the way back", () => {
    const s = ribbonSections(...openHairpins(xy, [0, 0.1, 0.15, 0.2]));
    const back = ribbonSplit(s, 0.17, { x: 100, y: 30 }, W, 25);
    expect(back.whole).toBe(3);
    // Heading south the left edge is east, at the turn as well as at the runner.
    expect([back.positions[0], back.positions[6]]).toEqual([106, 106]);
    expect([...back.uvs]).toEqual([0, 6, 1, 6, 0, 170 / 25, 1, 170 / 25].map(Math.fround));
  });
});

describe("squareBends: arrows point along the course", () => {
  /** Metres one edge of the band runs ahead of the other at a section, seen along the stretch from a to b: the slant of the arrows. */
  const slant = (a: { x: number; y: number }, b: { x: number; y: number }, s: { nx: number; ny: number; miter: number }, width: number) =>
    Math.abs(((s.nx * (b.x - a.x) + s.ny * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y)) * s.miter * width);

  const courses = [raceJson, barcelonaJson].map((race) => {
    const c = race.course as unknown as CourseData;
    const origin = JSON.parse(readFileSync(`public/data/${race.slug}/scene.json`, "utf8")).origin;
    const open = openHairpins(makeTrack(c, makeLocal(origin)).xy, c.km);
    return { slug: race.slug, c, track: makeTrack(c, makeLocal(origin)), open, squared: squareBends(...open) };
  });

  it("a section across the course 8 m before and after a bend, on the course with its km", () => {
    const [pts, km] = squareBends([[0, 0], [100, 0], [100, 50]], [0, 0.1, 0.15]);
    expect(pts).toEqual([[0, 0], [8, 0], [92, 0], [100, 0], [100, 8], [100, 42], [100, 50]]);
    [0, 0.008, 0.092, 0.1, 0.108, 0.142, 0.15].forEach((k, i) => expect(km[i]).toBeCloseTo(k, 12));
    expect(ribbonSections(pts, km).map((s) => s.miter > 1.01)).toEqual([false, false, false, true, false, false, false]);
  });

  it("leaves a stretch under 16 m and the two points of a hairpin alone", () => {
    const short: [number, number][] = [[0, 0], [15, 0], [15, 15], [15, 15], [15, 0]];
    expect(squareBends(short, [0, 1, 2, 2, 3])).toEqual([short, [0, 1, 2, 2, 3]]);
  });

  for (const { slug, c, track: t, open, squared } of courses) {
    it(`${slug}: slanted by more than 3 m on less than 6 % of the course`, () => {
      const s = ribbonSections(...squared);
      let all = 0;
      let slanted = 0;
      for (let i = 0; i + 1 < s.length; i++) {
        const len = Math.hypot(s[i + 1].x - s[i].x, s[i + 1].y - s[i].y);
        if (len < 1e-6) continue;
        all += len;
        if (Math.max(slant(s[i], s[i + 1], s[i], 10), slant(s[i], s[i + 1], s[i + 1], 10)) > 3) slanted += len;
      }
      expect(slanted / all).toBeLessThan(0.06);
    });

    it(`${slug}: every route point stays, every new one lies on the course at its km`, () => {
      const [pts, km] = squared;
      expect(pts.filter((p) => open[0].includes(p))).toEqual(open[0]);
      expect(km.every((k, i) => !i || k >= km[i - 1])).toBe(true);
      pts.forEach((p, i) => {
        const at = t.at(km[i]);
        expect(Math.hypot(at.x - p[0], at.y - p[1])).toBeLessThan(1e-6);
      });
      expect(km.at(-1)).toBe(c.km.at(-1));
      // Two triangles per stretch: at most eight more per route point.
      expect(pts.length).toBeLessThanOrEqual(3 * open[0].length);
    });

    it(`${slug}: the band covers the same ground, close up and as wide as in the overview`, () => {
      for (const width of [10, 90]) {
        const triangles = (pts: typeof open) => {
          const s = ribbonSections(...pts);
          const p = ribbonPositions(s, width);
          const idx = ribbonIndices(s.length);
          const out: number[][] = [];
          for (let k = 0; k < idx.length; k += 3) {
            const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((j) => [p[3 * idx[k + j]], -p[3 * idx[k + j] + 2]]);
            // Facing down is not drawn.
            if ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay) > 1e-3) out.push([ax, ay, bx, by, cx, cy]);
          }
          return out;
        };
        const now = triangles(squared);
        const inside = (x: number, y: number) =>
          now.some(([ax, ay, bx, by, cx, cy]) => {
            const e = (px: number, py: number, qx: number, qy: number) => ((qx - px) * (y - py) - (qy - py) * (x - px)) / Math.hypot(qx - px, qy - py);
            return e(ax, ay, bx, by) > -0.01 && e(bx, by, cx, cy) > -0.01 && e(cx, cy, ax, ay) > -0.01;
          });
        const holes: number[][] = [];
        for (const [ax, ay, bx, by, cx, cy] of triangles(open)) {
          for (let u = 0.05; u < 1; u += 0.15) {
            for (let v = 0.05; u + v < 1; v += 0.15) {
              const [x, y] = [ax + u * (bx - ax) + v * (cx - ax), ay + u * (by - ay) + v * (cy - ay)];
              if (!inside(x, y)) holes.push([Math.round(x), Math.round(y)]);
            }
          }
        }
        expect(holes, `Breite ${width} m`).toEqual([]);
      }
    });
  }
});

describe("ribbon arrays", () => {
  it("gives two vertices per section on the ground, `width` apart on a straight", () => {
    const pos = ribbonPositions(simple, 12);
    expect(pos).toHaveLength(simple.length * 6);
    // First section: x east, y up, north is -z. Left edge 6 m north, right edge 6 m south.
    expect([...pos.slice(0, 6)]).toEqual([0, 0, -6, 0, 0, 6]);
    for (let i = 1; i < pos.length; i += 3) expect(pos[i]).toBe(0);
  });

  it("has two triangles per stretch, in course order", () => {
    const idx = ribbonIndices(simple.length);
    expect(idx).toHaveLength(18);
    expect([...idx.slice(0, 6)]).toEqual([0, 1, 3, 0, 3, 2]);
    expect(Math.max(...idx)).toBe(simple.length * 2 - 1);
    expect(ribbonIndices(sections.length)).toHaveLength((course.route.length - 1) * 6);
  });

  it("runs the texture along the course, one unit per pattern length", () => {
    const uv = ribbonUVs(simple, 25);
    expect([...uv]).toEqual([0, 0, 1, 0, 0, 4, 1, 4, 0, 6, 1, 6, 0, 8, 1, 8]);
  });
});

describe("ribbonSplit", () => {
  it("at km 12 the run part ends under the runner (checkpoint of step 7)", () => {
    const p = track.at(12);
    const split = ribbonSplit(sections, 12, p, 12, 25);
    // All whole stretches lie behind km 12, the next section is ahead.
    expect(sections[split.whole].km).toBeLessThanOrEqual(12);
    expect(sections[split.whole + 1].km).toBeGreaterThan(12);
    // The tip ends exactly at the runner: the middle of its last two vertices is his position.
    const [lx, , lz, rx, , rz] = split.positions.slice(6);
    expect((lx + rx) / 2).toBeCloseTo(p.x, 3);
    expect(-(lz + rz) / 2).toBeCloseTo(p.y, 3);
    expect(Math.hypot(lx - rx, lz - rz)).toBeCloseTo(12, 3);
    // And it starts at the last section behind him, with the same vertices as the ribbon there.
    expect([...split.positions.slice(0, 6)]).toEqual([...ribbonPositions(sections, 12).slice(split.whole * 6, split.whole * 6 + 6)]);
  });

  it("continues the texture from the last section to the runner", () => {
    const split = ribbonSplit(simple, 0.05, { x: 50, y: 0 }, 12, 25);
    expect(split.whole).toBe(0);
    expect([...split.uvs]).toEqual([0, 0, 1, 0, 0, 2, 1, 2]);
  });

  it("covers nothing at the start and everything at the finish", () => {
    expect(ribbonSplit(simple, 0, { x: 0, y: 0 }, 12, 25).whole).toBe(0);
    const end = ribbonSplit(simple, 0.2, { x: 100, y: 0 }, 12, 25);
    expect(end.whole).toBe(simple.length - 1);
  });
});
