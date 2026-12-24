// Next arrival and marks in the blue tile (docs/decisions/2026-12-24-taste-engine.md).
import { describe, expect, it } from "vitest";
import { estimate } from "../src/lib/estimate";
import { nextStop, stripMarks } from "../src/lib/live/next-stop";

const START = Date.parse("2027-03-14T07:30:00Z"); // 8:30 in Barcelona
const DIST = 42.195;
const TARGET = 13500; // 5:20 /km
const est = (t: number, finishedAt: number | null = null) => estimate({ plannedStart: START, actualStart: null, finishedAt, targetSec: TARGET }, [], DIST, t);
const at = (sec: number) => START + sec * 1000;
const spot = (name: string, km: number, created_by: string | null = null) => ({ name, km, created_by });
const next = (sec: number, spots: ReturnType<typeof spot>[], me: string | null = null) => nextStop(est(at(sec)), spots, me, { now: at(sec), tz: "Europe/Madrid", distanceKm: DIST });

describe("nextStop", () => {
  const spots = [spot("Club Nord", 41), spot("Anna", 9), spot("Alejandra", 16.5, "me"), spot("Ben", 15)];
  it("the own spot wins over a closer one of somebody else", () => {
    expect(next(3600, spots, "me")).toEqual({ who: "Bei dir", where: "km 16,5", big: "in 28 min", small: "etwa 09:57 Uhr" });
  });
  it("without an own spot, or once it is passed: the next spot by name", () => {
    expect(next(3600, spots)).toMatchObject({ who: "Ben", where: "Nächster Spot, km 15,0" });
    expect(next(6000, spots, "me")).toMatchObject({ who: "Club Nord", where: "Nächster Spot, km 41,0" });
  });
  it("without a spot ahead: the finish", () => {
    expect(next(3600, [])).toEqual({ who: "Im Ziel", where: "km 42,2", big: "in 2 h 45 min", small: "etwa 12:15 Uhr" });
  });
  it("before the start the clock time by plan, and no line without a spot", () => {
    expect(next(-86400, spots, "me")).toEqual({ who: "Bei dir", where: "km 16,5", big: "09:57 Uhr", small: "nach Plan" });
    expect(next(-86400, [])).toBeNull();
  });
  it("no time without data for hours and after the finish", () => {
    expect(next(8 * 3600, spots)).toBeNull();
    expect(nextStop(est(at(13000), at(12900)), spots, "me", { now: at(13000), tz: "Europe/Madrid", distanceKm: DIST })).toBeNull();
  });
});

it("nextStop past the forecast, the finish not entered yet: no 'jetzt' for hours", () => {
  expect(next(TARGET + 30, [])).toMatchObject({ who: "Im Ziel", big: "jetzt" });
  expect(next(TARGET + 600, [])).toBeNull();
});

describe("stripMarks", () => {
  it("sorts by km, close spots become one mark, the own one stays visible in it", () => {
    expect(stripMarks(est(at(3600)), [spot("b", 20), spot("a", 15), spot("passed", 9), spot("c", 20.5, "me"), spot("d", 20.6)], "me", 40)).toEqual([
      { at: 0.375, mine: false },
      { at: 0.5125, mine: true },
    ]);
  });
  it("stays on the strip", () => {
    expect(stripMarks(est(at(3600)), [spot("a", 43)], null, 42)).toEqual([{ at: 1, mine: false }]);
  });
});
