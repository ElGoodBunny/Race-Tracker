// Live layer of the SVG map, the fallback without 3D (docs/tasks/034-claude-karte.md).
import { describe, expect, it } from "vitest";
import { doneRoute, routeBetween } from "../src/lib/live/map";
import type { CourseData } from "../src/lib/course";

const course: CourseData = {
  route: [
    [0, 0],
    [0, 1],
    [1, 1],
  ],
  km: [0, 10, 20],
  landmarks: [],
  bounds: { w: 0, e: 1, n: 1, s: 0 },
};

describe("doneRoute", () => {
  it("is empty before the start", () => {
    expect(doneRoute(course, 0)).toEqual([]);
    expect(doneRoute(course, -1)).toEqual([]);
  });
  it("runs through every passed point and ends at the runner", () => {
    expect(doneRoute(course, 5)).toEqual([
      [0, 0],
      [0, 0.5],
    ]);
    expect(doneRoute(course, 15)).toEqual([
      [0, 0],
      [0, 1],
      [0.5, 1],
    ]);
  });
  it("is the whole route at the finish and beyond", () => {
    expect(doneRoute(course, 20)).toEqual(course.route);
    expect(doneRoute(course, 25)).toEqual(course.route);
  });
});

describe("routeBetween (Paket 053)", () => {
  it("cuts between route points and keeps the points inside", () => {
    expect(routeBetween(course, 5, 15)).toEqual([
      [0, 0.5],
      [0, 1],
      [0.5, 1],
    ]);
  });
  it("clamps to the course and gives nothing for an empty range", () => {
    expect(routeBetween(course, -3, 10)).toEqual([
      [0, 0],
      [0, 1],
    ]);
    expect(routeBetween(course, 18, 99)).toEqual([
      [0.8, 1],
      [1, 1],
    ]);
    expect(routeBetween(course, 25, 30)).toEqual([]);
    expect(routeBetween(course, 7, 7)).toEqual([]);
  });
});
