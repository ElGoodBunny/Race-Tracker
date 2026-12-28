// Start mat from the positions of watch or phone (docs/decisions/2026-12-28-start-ziel-gemessen.md).
import { describe, expect, it } from "vitest";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import hamburgJson from "../src/content/races/hamburg-2026.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import { newestMilestone, racePoints, type MilestoneRace } from "../supabase/functions/_shared/milestones";
import { START_SLACK_MS } from "../supabase/functions/_shared/phone";
import { startPass, type PositionRow } from "../supabase/functions/_shared/start";

const barcelona = barcelonaJson.course as unknown as CourseData;
const hamburg = hamburgJson.course as unknown as CourseData;
/** First gun. The wave of the runner comes later, that is the point of it. */
const PLANNED = Date.parse("2027-03-14T07:30:00Z");
const FROM = PLANNED - START_SLACK_MS;
const MAT = PLANNED + 50 * 60_000;
const PACE = 318;
const iso = (ms: number) => new Date(ms).toISOString();

/** Same noise in every run, up to 8 m to each side. */
function noise(seed = 7) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 1.5e-4;
}
/** Position km along the course. Below 0 in the start block, straight on behind the line. */
function place(c: CourseData, km: number): [number, number] {
  if (km >= 0) return latLngAt(c, km);
  const [a, b] = [latLngAt(c, 0), latLngAt(c, 0.05)];
  return [a[0] + ((b[0] - a[0]) / 0.05) * km, a[1] + ((b[1] - a[1]) / 0.05) * km];
}
/** GPS rows every 5 s: kmAt gives the course km for a wall time. */
function gps(fromMs: number, toMs: number, kmAt: (ms: number) => number, source = "connectiq", c = barcelona): PositionRow[] {
  const n = noise();
  return Array.from({ length: Math.floor((toMs - fromMs) / 5000) + 1 }, (_, i) => fromMs + i * 5000).map((ms) => {
    const [lat, lng] = place(c, kmAt(ms));
    return { recorded_at: iso(ms), source, km: null, lat: lat + n(), lng: lng + n() };
  });
}
const running = (ms: number) => (ms - MAT) / 1000 / PACE;
const at = (km: number) => MAT + km * PACE * 1000;
const off = (ms: number | null) => Math.abs(ms! - MAT) / 1000;

describe("startPass", () => {
  it("finds the mat of a wave 50 minutes after the first gun, once he has run the way asked for", () => {
    const rows = (toKm: number) => gps(MAT, at(toKm), running);
    expect(startPass(rows(0.9), barcelona, FROM, 1)).toBeNull();
    expect(off(startPass(rows(1.2), barcelona, FROM, 1))).toBeLessThan(10);
    expect(off(startPass(rows(0.25), barcelona, FROM, 0.1))).toBeLessThan(15);
  });

  it("gives the same time in every later run, over the whole race: it is part of the key of the messages", () => {
    for (const c of [barcelona, hamburg]) {
      const all = gps(MAT, at(c.km.at(-1)! - 0.01), running, "connectiq", c);
      const first = startPass(all.slice(0, 80), c, FROM, 1);
      expect(off(first)).toBeLessThan(10);
      for (const n of [100, 200, 270, 400, 800, 1500, all.length]) expect(startPass(all.slice(0, n), c, FROM, 1)).toBe(first);
    }
  });

  it("waiting in the block and at the line does not count, neither does walking up to it", () => {
    const wait = (ms: number) => (ms < MAT - 120_000 ? -0.25 : ms < MAT ? -0.25 + ((ms - MAT + 120_000) / 120_000) * 0.25 : running(ms));
    expect(startPass(gps(PLANNED, MAT, wait), barcelona, FROM, 0.1)).toBeNull();
    expect(off(startPass(gps(PLANNED, at(1.5), wait), barcelona, FROM, 1))).toBeLessThan(15);
    // Three minutes standing right at the line.
    expect(off(startPass(gps(MAT - 180_000, at(1.5), (ms) => Math.max(0, running(ms))), barcelona, FROM, 1))).toBeLessThan(15);
  });

  it("a warm-up over the line before it does not count once he has started", () => {
    const warm = PLANNED;
    // 1.2 km out at 6:00, back to the line at 6:00, then the race.
    const km = (ms: number) => (ms < warm + 432_000 ? (ms - warm) / 360_000 : ms < warm + 864_000 ? 2.4 - (ms - warm) / 360_000 : Math.max(0, running(ms)));
    expect(off(startPass(gps(warm, at(1.5), km), barcelona, FROM, 1))).toBeLessThan(15);
  });

  it("a warm-up and back does not count at the line either: the tap on the mat stays the start, and the race still gives the mat", () => {
    for (const far of [0.2, 0.4, 1.2, 2.7]) {
      const turn = PLANNED + far * 390_000;
      // Out at 6:30, back at 6:30, then 100 m behind the line until the wave goes.
      const km = (ms: number) => (ms < turn ? (ms - PLANNED) / 390_000 : ms < MAT - 60_000 ? Math.max(-0.1, far - (ms - turn) / 390_000) : ms < MAT ? -0.1 + (ms - MAT + 60_000) / 600_000 : running(ms));
      const rows = gps(PLANNED, at(1.5), km);
      const known = (ms: number) => rows.filter((r) => Date.parse(r.recorded_at) <= ms);
      for (const ms of [MAT - 300_000, MAT, MAT + 5000]) expect(startPass(known(ms), barcelona, FROM, 0.1), `${far} km out`).toBeNull();
      expect(off(startPass(known(at(0.5)), barcelona, FROM, 0.1)), `${far} km out`).toBeLessThan(15);
      expect(off(startPass(rows, barcelona, FROM, 1)), `${far} km out`).toBeLessThan(15);
    }
  });

  it("back into the block on a street beside the course: the warm-up does not count either", () => {
    // 500 m out at 6:30, back 80 m beside it to 200 m behind the line. The phone sends every 100 s, the last batch is 60 s old.
    const turn = PLANNED + 0.5 * 390_000;
    const km = (ms: number) => (ms < turn ? (ms - PLANNED) / 390_000 : Math.max(-0.2, 0.5 - (ms - turn) / 390_000));
    const [a, b] = [latLngAt(barcelona, 0), latLngAt(barcelona, 0.05)];
    const cos = Math.cos((a[0] * Math.PI) / 180);
    const len = Math.hypot(b[0] - a[0], (b[1] - a[1]) * cos);
    /** 80 m to the left of the start. */
    const side = [((b[1] - a[1]) * cos * 80) / len / 111_195, (-(b[0] - a[0]) * 80) / len / 111_195 / cos];
    const rows = gps(PLANNED, MAT - 60_000, km, "phone").map((r) => (Date.parse(r.recorded_at) < turn ? r : { ...r, lat: r.lat! + side[0], lng: r.lng! + side[1] }));
    expect(startPass(rows, barcelona, FROM, 0.1)).toBeNull();
    expect(off(startPass([...rows, ...gps(MAT - 60_000, at(0.5), running, "phone")], barcelona, FROM, 0.1))).toBeLessThan(15);
  });

  it("watch started after the mat: extrapolated within the first km, nothing after that", () => {
    expect(off(startPass(gps(at(0.6), at(2), running), barcelona, FROM, 1))).toBeLessThan(15);
    expect(startPass(gps(at(1.2), at(12), running), barcelona, FROM, 1)).toBeNull();
    expect(startPass(gps(at(5), at(42), running), barcelona, FROM, 0.1)).toBeNull();
  });

  it("a walk along the course is no start", () => {
    expect(startPass(gps(PLANNED, PLANNED + 3600_000, (ms) => (ms - PLANNED) / 1000 / 720), barcelona, FROM, 0.1)).toBeNull();
  });

  it("the watch first, then the phone, never a test replay or anything from before the window", () => {
    const watch = gps(MAT, at(1.5), running);
    const phone = gps(MAT, at(1.5), running, "phone");
    expect(startPass(gps(MAT, at(1.5), running, "replay"), barcelona, FROM, 1)).toBeNull();
    expect(startPass(watch, barcelona, at(3), 1)).toBeNull();
    expect(off(startPass(phone, barcelona, FROM, 1))).toBeLessThan(10);
    // Watch without a fix so far.
    expect(off(startPass([...watch.slice(0, 5), ...phone], barcelona, FROM, 1))).toBeLessThan(10);
    expect(startPass([...phone, ...watch], barcelona, FROM, 1)).toBe(startPass(watch, barcelona, FROM, 1));
  });

  it("uses the course km of a row where it has one", () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ recorded_at: iso(MAT + i * 5000), source: "connectiq", km: (i * 5) / PACE, lat: null, lng: null }));
    expect(off(startPass(rows, barcelona, FROM, 1))).toBeLessThan(2);
  });
});

describe("messages without a pressed start", () => {
  it("every milestone comes once and with the time from the mat, though nobody has pressed", () => {
    const course = { route: barcelona.route as [number, number][], km: barcelona.km as number[] };
    const all = gps(MAT - 60_000, at(42.195), (ms) => Math.max(0, Math.min(42.195, running(ms))));
    let start: number | null = null;
    const seen: { id: string; t: number }[] = [];
    // Like the function: every minute.
    for (let now = MAT; now <= at(42.195) + 180_000; now += 60_000) {
      const rows = all.filter((r) => Date.parse(r.recorded_at) <= now - 15_000);
      start ??= startPass(rows, course, FROM, 1);
      if (start == null) continue;
      const race: MilestoneRace = { slug: "barcelona-2027", runner_name: "Dima", actual_start: iso(start), finished_at: null, target_sec: 13500, distance_km: 42.195 };
      const m = newestMilestone(race, racePoints(rows, start, course, now), [], now);
      if (m && seen.at(-1)?.id !== m.id) seen.push({ id: m.id, t: m.t });
    }
    expect(seen.map((m) => m.id)).toEqual(["start", "km5", "km10", "km15", "half", "km25", "km30", "km35", "km40", "finish"]);
    expect(Math.abs(seen[1].t - 5 * PACE)).toBeLessThan(20);
    expect(Math.abs(seen.at(-1)!.t - 42.195 * PACE)).toBeLessThan(30);
  });
});
