import { describe, expect, it } from "vitest";
import raceJson from "../src/content/races/hamburg-2026.json";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import replay from "../public/data/hamburg-2026/replay.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import { mixedSource, replaySource, rescaleSource } from "../src/lib/live/source";
import { LIVE_LINE_S, projectOnCourse, sampleAt, withoutStalls, type ReplaySample } from "../src/lib/replay";

const course = raceJson.course as unknown as CourseData;
const samples: ReplaySample[] = replay.t.map((t, i) => ({
  t, km: replay.km[i], lat: replay.lat[i], lng: replay.lng[i], hr: replay.hr[i], cad: replay.cad[i], alt: replay.alt[i],
}));

/** Longest time in seconds during which km does not grow. */
function longestStall(s: ReplaySample[]): number {
  let longest = 0;
  let since = 0;
  for (let i = 1; i < s.length; i++) {
    if (s[i].km > s[since].km) since = i;
    else longest = Math.max(longest, s[i].t - s[since].t);
  }
  return longest;
}

type LatLng = [number, number];
const barcelona = barcelonaJson.course as unknown as CourseData;
/** A point moved by dx metres to the east and dy to the north. */
const shift = ([lat, lng]: LatLng, dx: number, dy: number): LatLng => [lat + dy / 111320, lng + dx / (111320 * Math.cos((lat * Math.PI) / 180))];

/** A run in Barcelona at 5:20 per km, one point every 5 s. sigma: GPS noise (m) that drifts like the real one, stopAt: 10 minutes standing there, `beside` metres off the course. */
function barcelonaRun({ sigma = 0, seed = 1, from = 0, to = barcelonaJson.distanceKm, stopAt = -1, beside = 0 } = {}) {
  let s = seed * 7919;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
  const gauss = () => (rnd() + rnd() + rnd() + rnd()) * Math.sqrt(3);
  const time: number[] = [];
  const location: LatLng[] = [];
  const truth: number[] = [];
  let [ox, oy, km] = [0, 0, from];
  let stand = stopAt < 0 ? 0 : 600;
  for (let t = from * 320; km < to; t += 5) {
    ox = 0.9 * ox + Math.sqrt(0.19) * gauss() * sigma;
    oy = 0.9 * oy + Math.sqrt(0.19) * gauss() * sigma;
    const stands = stand > 0 && km >= stopAt;
    time.push(t);
    truth.push(km);
    location.push(shift(latLngAt(barcelona, km) as LatLng, ox + (stands ? beside : 0), oy));
    if (stands) stand -= 5;
    else km += 5 / 320;
  }
  return { time, location, truth };
}

/** The run without its points in the `secs` seconds from race time `from` on. */
function without({ time, location, truth }: ReturnType<typeof barcelonaRun>, from: number, secs: number) {
  const seen = (_: unknown, i: number) => time[i] < from || time[i] >= from + secs;
  return { time: time.filter(seen), location: location.filter(seen), truth: truth.filter(seen) };
}

/** How far the projected point is behind the runner and ahead of him at worst, in metres. */
function worstLag(time: number[], location: LatLng[], truth: number[]) {
  const off = projectOnCourse(barcelona, { time, location }, false, LIVE_LINE_S).map((p, i) => (p.km - truth[i]) * 1000);
  return { behind: -Math.min(...off), ahead: Math.max(...off) };
}

describe("hamburg-2026 replay", () => {
  it("covers the whole race and ends at the finish", () => {
    expect(samples[0].km).toBeLessThan(0.05);
    expect(samples.at(-1)!.km).toBeCloseTo(raceJson.distanceKm, 2);
    expect(samples.at(-1)!.t).toBeGreaterThan(6400);
  });

  it("never moves backwards and never faster than 8 m/s", () => {
    for (let i = 1; i < samples.length; i++) {
      const dkm = samples[i].km - samples[i - 1].km;
      expect(dkm).toBeGreaterThanOrEqual(0);
      expect((dkm * 1000) / (samples[i].t - samples[i - 1].t)).toBeLessThanOrEqual(8.01);
    }
  });

  it("never stands still for more than 10 s", () => {
    expect(longestStall(samples)).toBeLessThanOrEqual(10);
  });

  it("has heart rate and cadence in steps per minute", () => {
    const mid = sampleAt(samples, 3600);
    expect(mid.hr).toBeGreaterThan(120);
    expect(mid.cad).toBeGreaterThan(140);
  });
});

describe("projectOnCourse", () => {
  it("does not jump across an out-and-back section", () => {
    // Two points on the route around km 3, a few seconds apart: must stay near km 3.
    const i = course.km.findIndex((k) => k > 3);
    const out = projectOnCourse(course, { time: [0, 4], location: [course.route[0], course.route[1]] });
    expect(out[1].km).toBeLessThan(0.1);
    const near = projectOnCourse(course, { time: [0, 900, 904], location: [course.route[0], course.route[i - 1], course.route[i]] });
    expect(near[2].km).toBeLessThan(7.3); // capped by plausible speed, not the far side of the loop
  });

  it("runs through the turn at km 17.0 with a plausible pace", () => {
    // The GPS points from the replay. Out and back lie within a metre of each other at the turn,
    // so the projection must not take the way back before the runner gets there.
    const out = projectOnCourse(course, {
      time: replay.t,
      location: replay.lat.map((lat, i) => [lat, replay.lng[i]] as [number, number]),
      heart_rate: replay.hr,
      cadence: replay.cad.map((c) => c / 2),
      altitude: replay.alt,
    });
    expect(out.at(-1)!.km).toBeCloseTo(raceJson.distanceKm, 1);
    expect(longestStall(out)).toBeLessThanOrEqual(10);
    const turn = out.filter((s) => s.km > 16.7 && s.km < 17.3);
    expect(turn.length).toBeGreaterThan(30);
    // Dima ran about 3.4 m/s here. Over every 20 s the course km may not grow faster than 5 m/s.
    for (const a of turn) {
      const b = turn.find((s) => s.t >= a.t + 20);
      if (b) expect(((b.km - a.km) * 1000) / (b.t - a.t)).toBeLessThanOrEqual(5);
    }
  });

  it("follows the Hamburg track to the finish when every GPS point lies some metres to the side", () => {
    // At the turn of km 17 the point stayed on the way there, up to 4.1 km short of the finish.
    const live = replay.lat.map((lat, i) => [lat, replay.lng[i]] as LatLng);
    for (const m of [3, 10, 20]) {
      for (let dir = 0; dir < 8; dir++) {
        const [dx, dy] = [m * Math.cos((dir * Math.PI) / 4), m * Math.sin((dir * Math.PI) / 4)];
        const out = projectOnCourse(course, { time: replay.t, location: live.map((p) => shift(p, dx, dy)) }, false, LIVE_LINE_S);
        const off = out.map((p, i) => Math.abs(p.km - replay.km[i]) * 1000);
        expect(Math.max(...off), `${m} m, direction ${dir}`).toBeLessThan(120);
      }
    }
  });

  it("follows a runner in Barcelona whose GPS is off to one side", () => {
    for (const m of [3, 10, 20, 30]) {
      for (let dir = 0; dir < 8; dir++) {
        const run = barcelonaRun();
        const [dx, dy] = [m * Math.cos((dir * Math.PI) / 4), m * Math.sin((dir * Math.PI) / 4)];
        expect(worstLag(run.time, run.location.map((p) => shift(p, dx, dy)), run.truth).behind, `${m} m, direction ${dir}`).toBeLessThan(200);
      }
    }
  });

  it("finds the runner again when the GPS noise left the point behind at a turn", () => {
    for (const sigma of [10, 25]) {
      for (let seed = 1; seed <= 40; seed++) {
        const run = barcelonaRun({ sigma, seed });
        const { behind, ahead } = worstLag(run.time, run.location, run.truth);
        expect(behind, `${sigma} m, seed ${seed}`).toBeLessThan(400);
        expect(ahead, `${sigma} m, seed ${seed}`).toBeLessThan(200);
      }
    }
  });

  it("does not jump ahead while the runner stands for 10 minutes, on the course or up to 120 m beside it", () => {
    // Every full km, among them the places where the way back lies next to the way there.
    for (let km = 2; km < 42; km++) {
      for (const [beside, sigma, limit] of [[0, 15, 250], [60, 5, 250], [-60, 5, 250], [120, 5, 500], [-120, 5, 500]]) {
        const run = barcelonaRun({ sigma, seed: km, from: km - 1, to: km + 1, stopAt: km, beside });
        expect(worstLag(run.time, run.location, run.truth).ahead, `km ${km}, ${beside} m beside`).toBeLessThan(limit);
      }
    }
  });

  it("lands on the right side of the road after a hole where the way there and back lie next to each other", () => {
    // Way there km 31.0 to 33.05 and way back km 33.25 to 35.1 are 14 m apart, km 26.1 to 27.6 and km 38.6 to 40.0 13 m.
    // With the GPS 16 m to one side the point stayed on the wrong one until the runner came by there, up to 13 km.
    for (const [from, secs] of [[30, 600], [31.5, 780], [17.2, 3000]]) {
      for (const m of [0, 8, 16]) {
        for (let dir = 0; dir < 8; dir++) {
          const [dx, dy] = [m * Math.cos((dir * Math.PI) / 4), m * Math.sin((dir * Math.PI) / 4)];
          const run = without(barcelonaRun(), from * 320, secs);
          const { behind, ahead } = worstLag(run.time, run.location.map((p) => shift(p, dx, dy)), run.truth);
          expect(Math.max(behind, ahead), `${secs} s from km ${from}, ${m} m, direction ${dir}`).toBeLessThan(300);
        }
      }
    }
  });

  it("does not take a stop without points for a hole on the run", () => {
    // Auto pause or a phone that sends nothing while it lies still: the runner goes on where he stopped.
    for (let km = 31; km < 32.8; km += 0.1) {
      for (const secs of [600, 1200]) {
        const run = barcelonaRun({ sigma: 5, seed: Math.round(km * 10), to: 36 });
        const time = run.time.map((t, i) => (run.truth[i] < km ? t : t + secs));
        const { behind, ahead } = worstLag(time, run.location, run.truth);
        expect(Math.max(behind, ahead), `${secs} s at km ${km.toFixed(1)}`).toBeLessThan(300);
      }
    }
  });

  it("expects the same way in a hole whether the button came at the mat, late or before the wave", () => {
    // Race time at the mat. Over the race time so far the average pace right after a late button would be 1 minute per km.
    for (const mat of [-600, -300, 420, 1200]) {
      for (let from = 1; from < 3; from += 0.1) {
        const { time, location, truth } = barcelonaRun({ to: 12 });
        const late = without({ time: time.map((t) => t + mat), location, truth }, from * 320 + mat, 1800);
        const i = late.time.findIndex((t) => t >= 0);
        const { behind, ahead } = worstLag(late.time.slice(i), late.location.slice(i), late.truth.slice(i));
        expect(Math.max(behind, ahead), `mat at ${mat} s, hole from km ${from.toFixed(1)}`).toBeLessThan(300);
      }
    }
  });

  it("interpolates between samples", () => {
    const a = sampleAt(samples, 1000);
    const b = sampleAt(samples, 1004);
    expect(b.km).toBeGreaterThanOrEqual(a.km);
  });
});

describe("withoutStalls", () => {
  const at = (t: number, m: number): ReplaySample => ({ t, km: m / 1000, lat: 0, lng: 0, hr: null, cad: null, alt: null });

  it("leaves out points that got ahead slower than 1 m/s since the last kept one, never the first or the last", () => {
    const run = [at(0, 0), at(5, 15), at(10, 16), at(15, 16), at(20, 60), at(25, 75), at(30, 76)];
    expect(withoutStalls(run).map((p) => p.t)).toEqual([0, 5, 20, 25, 30]);
    expect(withoutStalls(run.slice(0, 1))).toEqual(run.slice(0, 1));
    expect(withoutStalls([])).toEqual([]);
  });

  it("drops only the two stuck points at the turn, the slow stretches at km 17.26 and 19.3 stay", () => {
    const kept = new Set(withoutStalls(samples));
    expect(samples.filter((s) => !kept.has(s)).map((s) => s.t)).toEqual([5121, 5125]);
  });

  it("keeps a real stop, only a short hang is left out", () => {
    // Hamburg with a stop at t = 3000: 4 s between the points, the rest of the race comes later.
    const i = samples.findIndex((s) => s.t >= 3000);
    for (const stop of [20, 45, 180]) {
      const hold = samples[i];
      const waiting = Array.from({ length: stop / 4 }, (_, k) => ({ ...hold, t: hold.t + (k + 1) * 4 })).filter((p) => p.t < hold.t + stop);
      const run = [...samples.slice(0, i + 1), ...waiting, ...samples.slice(i + 1).map((s) => ({ ...s, t: s.t + stop }))];
      const kept = new Set(withoutStalls(run));
      expect(run.filter((s) => !kept.has(s)).map((s) => s.t - stop), `${stop} s`).toEqual([5121, 5125]);
    }
  });

  for (const race of [raceJson, barcelonaJson]) {
    it(`${race.slug}: the runner keeps moving through the turn, measured all the way`, () => {
      const to = race.course as unknown as CourseData;
      const recorded = replaySource(replay);
      const demo = race === raceJson ? recorded : rescaleSource(recorded, replay.km.at(-1)!, to);
      const stretch = demo.duration / recorded.duration;
      const points = replay.t.map((t) => demo.sampleAt(t * stretch));
      const source = mixedSource(withoutStalls(points, stretch), { staleS: 30, course: to, targetSec: race.targetSec });
      for (let t = 5095 * stretch; t < 5165 * stretch; t += 0.5) {
        const [a, b] = [source.sampleAt(t), source.sampleAt(t + 0.5)];
        expect((b.km - a.km) * 2000, `t=${t}`).toBeGreaterThan(2);
        expect(a.quality).toBe("measured");
        // 4:40 to 7:10 per km. With the stuck points it jumped from 12:30 to 3:52.
        expect(a.pace).toBeGreaterThan(280);
        expect(a.pace).toBeLessThan(430);
      }
    });
  }
});
