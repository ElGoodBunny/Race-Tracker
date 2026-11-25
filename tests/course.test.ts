import { describe, expect, it } from "vitest";
import raceJson from "../src/content/races/hamburg-2026.json";
import { haversineKm, kmNearLines, landmarkNear, latLngAt, makeProjection, nearestKm, type CourseData, type LatLng } from "../src/lib/course";

const race = raceJson;
const c = race.course as unknown as CourseData;

describe("hamburg-2026 race data", () => {
  it("names the runner, used in status line, description and share texts", () => {
    expect(race.runner).toBe("Dima");
  });
});

describe("hamburg-2026 course data", () => {
  it("has one cumulative km value per route point, strictly increasing", () => {
    expect(c.km).toHaveLength(c.route.length);
    for (let i = 1; i < c.km.length; i++) expect(c.km[i]).toBeGreaterThanOrEqual(c.km[i - 1]);
    expect(c.km.at(-1)).toBeCloseTo(race.distanceKm, 2);
  });

  it("stays within 3 % of the measured route length", () => {
    let sum = 0;
    for (let i = 1; i < c.route.length; i++) sum += haversineKm(c.route[i - 1], c.route[i]);
    expect(Math.abs(sum - race.distanceKm) / race.distanceKm).toBeLessThan(0.03);
  });
});

describe("course helpers", () => {
  it("latLngAt returns start and finish at the ends", () => {
    expect(latLngAt(c, -1)).toEqual(c.route[0]);
    expect(latLngAt(c, 999)).toEqual(c.route.at(-1));
  });

  it("nearestKm finds the km of a route point", () => {
    const { project } = makeProjection(c.bounds);
    const pts = c.route.map(project);
    const i = c.landmarks.find((l) => l.name === "Landungsbrücken")!.idx;
    const hit = nearestKm(c, pts, pts[i][0], pts[i][1]);
    expect(hit?.km).toBeCloseTo(c.km[i], 3);
  });

  it("landmarkNear names Landungsbrücken and strips the Ziel prefix", () => {
    const lb = c.landmarks.find((l) => l.name === "Landungsbrücken")!.idx;
    expect(landmarkNear(c, c.km[lb])).toBe("Landungsbrücken");
    expect(landmarkNear(c, c.km.at(-1)!)).toBe("Messe");
  });
});

describe("kmNearLines (Strecke am Meer, Paket 035)", () => {
  // 10 km straight east along the equator, one route point per km. 0.009° of longitude is about 1 km there.
  const route: LatLng[] = Array.from({ length: 11 }, (_, i) => [0, i * 0.009]);
  const straight: CourseData = { route, km: route.map((_, i) => i), landmarks: [], bounds: { w: 0, e: 0.09, n: 0.01, s: -0.01 } };
  // A coast 200 m north of the course from about km 3 to km 5, as OSM ways come: several points, any direction.
  const coast200: LatLng[] = [[0.0018, 0.045], [0.0018, 0.036], [0.0018, 0.027]];

  it("finds the stretch within the limit, from where it comes within 300 m until it leaves", () => {
    const [r, ...rest] = kmNearLines(straight, [coast200], 300);
    expect(rest).toHaveLength(0);
    // Ends of the coast at km 3 and 5, plus about 220 m on each side where the distance diagonally is still under 300 m.
    expect(r[0]).toBeGreaterThan(2.7);
    expect(r[0]).toBeLessThan(2.9);
    expect(r[1]).toBeGreaterThan(5.1);
    expect(r[1]).toBeLessThan(5.3);
  });

  it("finds nothing when the coast stays further away than the limit", () => {
    const coast500: LatLng[] = [[0.0045, 0], [0.0045, 0.09]];
    expect(kmNearLines(straight, [coast500], 300)).toEqual([]);
  });

  it("keeps two separate stretches apart", () => {
    const other: LatLng[] = [[-0.0018, 0.072], [-0.0018, 0.081]];
    expect(kmNearLines(straight, [coast200, other], 300)).toHaveLength(2);
  });
});

describe("barcelona-2027 stretches by the sea (Paket 035)", () => {
  it("cover km 27 to 30 as the roadmap measured, and stay inside the course in order", async () => {
    const bcn = (await import("../src/content/races/barcelona-2027.json")).default as unknown as { distanceKm: number; course: { seaKm: [number, number][] } };
    const sea = bcn.course.seaKm;
    expect(sea.some(([a, b]) => a <= 27 && b >= 30)).toBe(true);
    for (let i = 0; i < sea.length; i++) {
      expect(sea[i][0]).toBeLessThan(sea[i][1]);
      expect(sea[i][1]).toBeLessThanOrEqual(bcn.distanceKm);
      if (i) expect(sea[i][0]).toBeGreaterThan(sea[i - 1][1]);
    }
  });
});
