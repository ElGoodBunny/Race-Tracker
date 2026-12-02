// Water stations beside the band in 3D (Paket 064): where the tables stand.
import { describe, expect, it } from "vitest";
import { pinPosition } from "../src/lib/view3d/actors";
import { GAP_M, TABLE_DEEP, waterPlaces } from "../src/lib/view3d/water";
import { headingOf, makeLocal, makeTrack } from "../src/lib/view3d/world";

// 2 km straight east, then 2 km straight north. 1 km east is 0.009 deg of longitude near the equator.
const local = makeLocal([0, 0]);
const route: [number, number][] = [[0, 0], [0, 0.018], [0.018, 0.018]];
const pts = route.map(([lat, lng]) => local.toXY(lat, lng));
const km = [0, Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 1000];
km.push(km[1] + Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]) / 1000);
const track = makeTrack({ route, km }, local);

describe("waterPlaces", () => {
  it("puts a table on the left of the direction of travel, outside band and rails", () => {
    const edge = 9;
    const scale = 0.55;
    const [east, north] = waterPlaces(track, [1, 3], () => edge, scale);
    const a = track.at(1);
    // Running east: left is north.
    expect(east.y - a.y).toBeGreaterThan(0);
    expect(Math.abs(east.x - a.x)).toBeLessThan(1e-6);
    expect(east.y - a.y - (TABLE_DEEP / 2) * scale).toBeCloseTo(edge + GAP_M);
    // Running north: left is west.
    const b = track.at(3);
    expect(north.x - b.x).toBeLessThan(-edge);
  });

  it("stands on the other side than the pins", () => {
    const [p] = waterPlaces(track, [1], () => 9, 0.55);
    const pin = pinPosition(track, 1, 0.55, 0.55);
    const a = track.at(1);
    expect(Math.sign(p.y - a.y)).toBe(-Math.sign(pin.y - a.y));
  });

  it("turns the long side along the course and moves out with the figure scale", () => {
    const [near] = waterPlaces(track, [1], () => 9, 0.55);
    const [far] = waterPlaces(track, [1], () => 9, 2);
    expect(near.yaw).toBeCloseTo(headingOf(track.at(1)));
    expect(far.y).toBeGreaterThan(near.y);
  });

  it("takes the edge per station, wider at the sea rails", () => {
    const [band, sea] = waterPlaces(track, [0.5, 1.5], (k) => (k > 1 ? 9 : 5), 0.55);
    expect(sea.y - track.at(1.5).y - (band.y - track.at(0.5).y)).toBeCloseTo(4);
  });

  it("has nothing to place without water stations", () => {
    expect(waterPlaces(track, [], () => 9, 1)).toEqual([]);
  });
});
