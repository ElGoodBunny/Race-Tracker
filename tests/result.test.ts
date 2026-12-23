import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import replayJson from "../public/data/hamburg-2026/replay.json";
import { fmtDur } from "../src/lib/format";
import { replaySource, type ReplayFile } from "../src/lib/live/source";
import { createStats } from "../src/lib/live/stats";
import type { ReplaySample } from "../src/lib/replay";
import { RESULT_STEPS, replaySamples, resultLegend, resultSegments, resultSummary, splitTimes, stepBounds, stepOf, timeAtKm } from "../src/lib/result";

const HM = 21.0975;
const replay = replayJson as ReplayFile;
const points = replaySamples(replay);
const nums = (s: string) => s.split(" ").map(Number);

const PACE = nums("304 303 304 296 297 288 298 308 307 302 295 297 297 300 307 310 315 308 318 327 318");
const HR = nums("106 167 170 173 172 169 171 168 172 172 175 173 175 174 173 174 176 175 175 174 181");

describe("Hamburg, measured", () => {
  const segs = resultSegments(points, HM);

  it("has 21 segments, the last one from 20 km to the finish", () => {
    expect(segs).toHaveLength(21);
    expect(segs[0]).toMatchObject({ fromKm: 0, toKm: 1 });
    expect(segs[20]).toMatchObject({ fromKm: 20, toKm: HM });
  });

  it("gives pace and pulse per segment", () => {
    expect(segs.map((s) => s.pace)).toEqual(PACE);
    expect(segs.map((s) => s.hr)).toEqual(HR);
  });

  it("matches the splits of createStats for full km, only the last one runs to the finish", () => {
    const splits = createStats(points).splits(Infinity).map(Math.round);
    expect(segs.slice(0, 20).map((s) => s.pace)).toEqual(splits.slice(0, 20));
    expect(splits[20]).toBe(322);
    expect(segs[20].pace).toBe(318);
  });

  it("splits the values into five steps, the higher step is more pulse or faster", () => {
    expect(RESULT_STEPS).toBe(5);
    expect(stepBounds(HR)).toEqual([170, 172, 174, 175]);
    expect(stepBounds(PACE)).toEqual([297, 302, 307, 310]);
    expect(HR.map((v) => stepOf(v, stepBounds(HR), "hr"))).toEqual(nums("0 0 1 2 2 0 1 0 2 2 4 2 4 3 2 3 4 4 4 3 4"));
  });

  it("counts a faster pace as the higher step", () => {
    expect(PACE.map((v) => stepOf(v, stepBounds(PACE), "pace"))).toEqual(nums("2 2 2 4 3 4 3 1 1 2 4 3 3 3 1 0 0 1 0 0 0"));
  });

  it("names the steps with the bounds, in ascending order", () => {
    expect(resultLegend(HR, "hr")).toEqual([
      { step: 0, label: "unter 170" },
      { step: 1, label: "170 bis 171" },
      { step: 2, label: "172 bis 173" },
      { step: 3, label: "174" },
      { step: 4, label: "ab 175" },
    ]);
    expect(resultLegend(PACE, "pace")).toEqual([
      { step: 0, label: "ab 5:10" },
      { step: 1, label: "5:07 bis 5:09" },
      { step: 2, label: "5:02 bis 5:06" },
      { step: 3, label: "4:57 bis 5:01" },
      { step: 4, label: "unter 4:57" },
    ]);
  });

  it("sums up in one sentence with real numbers", () => {
    expect(resultSummary(points, segs, "hr")).toBe("Im Schnitt 170 bpm. Am höchsten lag der Puls auf km 21, dort im Mittel bei 181 bpm.");
    expect(resultSummary(points, segs, "pace")).toBe("Am schnellsten war km 6 mit 4:48 /km, am langsamsten km 20 mit 5:27 /km.");
    expect(Math.round(createStats(points).hr(Infinity)!.avg)).toBe(170);
  });

  it("has 42 segments of 500 m", () => {
    const half = resultSegments(points, HM, 0.5);
    expect(half).toHaveLength(42);
    expect(half[41]).toMatchObject({ fromKm: 20.5, toKm: HM });
  });
});

describe("Puls ist echt (docs/VISION.md)", () => {
  it("has the single measurement of the recording at 1:00:00", () => {
    const s = replaySource(replay).sampleAt(3600);
    expect(s.hr).toBe(174);
    expect(s.km).toBeCloseTo(12.005, 9);
  });

  it("has the mean of km 13 in the segment around it", () => {
    const segs = resultSegments(points, HM);
    const i = segs.findIndex((s) => s.fromKm <= 12.005 && 12.005 < s.toKm);
    expect(i).toBe(12);
    expect(segs[i]).toEqual({ fromKm: 12, toKm: 13, pace: 297, hr: 175 });
    expect(stepOf(segs[i].hr, stepBounds(segs.map((s) => s.hr)), "hr")).toBe(4);
  });
});

/** Steady 300 s per km, a point every 10 s, pulse 150 unless hr says otherwise. */
function steady(toKm: number, hr: (km: number) => number | null = () => 150): ReplaySample[] {
  const out: ReplaySample[] = [];
  for (let t = 0; t / 300 <= toKm + 1e-9; t += 10) out.push({ t, km: t / 300, lat: 0, lng: 0, hr: hr(t / 300), cad: null, alt: null });
  return out;
}

describe("timeAtKm", () => {
  it("is 0 at the start, interpolates and knows nothing behind the last point", () => {
    const pts = [{ t: 100, km: 0.4 }, { t: 400, km: 1.4 }];
    expect(timeAtKm(pts, 0)).toBe(0);
    expect(timeAtKm(pts, -1)).toBe(0);
    expect(timeAtKm(pts, 0.2)).toBeCloseTo(50, 9);
    expect(timeAtKm(pts, 1)).toBeCloseTo(280, 9);
    expect(timeAtKm(pts, 1.4)).toBe(400);
    expect(timeAtKm(pts, 1.5)).toBeNull();
    expect(timeAtKm([], 1)).toBeNull();
  });

  it("sorts by time and skips a point that goes back", () => {
    const pts = [{ t: 360, km: 1.2 }, { t: 310, km: 0.9 }, { t: 300, km: 1 }];
    expect(timeAtKm(pts, 1.1)).toBeCloseTo(330, 9);
  });
});

describe("splitTimes", () => {
  it("Hamburg: measured times, fitted to the official net time", () => {
    const kms = [5, 10, 15, 17, 20, HM];
    const times = splitTimes(points, kms, HM, 6425);
    expect(times.map((t) => fmtDur(t!))).toEqual(["25:03", "50:05", "1:14:59", "1:25:24", "1:41:16", "1:47:05"]);
    // The watch ran 4 s longer. No time moves by more, and the last stretch has the pace of km 21 on the map.
    kms.forEach((km, i) => expect(Math.abs(times[i]! - timeAtKm(points, km)!)).toBeLessThan(4));
    expect(Math.round((times[5]! - times[4]!) / (HM - 20))).toBe(resultSegments(points, HM)[20].pace);
  });

  it("takes the last point as the finish up to 50 m before it", () => {
    const pts = steady(42.195);
    expect(splitTimes(pts, [21], 42.195, 12650)[0]).toBeCloseTo(6300, 6);
  });

  it("has no time inside a gap, and none at all when the recording ends early", () => {
    const gap = steady(10).filter((p) => !(p.t > 1200 && p.t < 2400));
    expect(splitTimes(gap, [3, 5, 9], 10, 3000)).toEqual([900, null, 2700]);
    expect(splitTimes(steady(8), [5], 10, 3000)).toEqual([null]);
    expect(splitTimes([], [5], 10, 3000)).toEqual([null]);
  });

  // More than that is no longer a watch pressed a bit early or late. Then decide again how the times are fitted
  // (docs/decisions/2026-12-18-ergebnisseite.md).
  it("every finished race with its own recording: the watch is within 10 s of the official time", () => {
    const races = readdirSync("src/content/races").map((f) => JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")));
    const own = races.filter((r) => r.result && existsSync(`public/data/${r.slug}/replay.json`));
    expect(own.map((r) => r.slug)).toContain("hamburg-2026");
    for (const r of own) {
      const file = JSON.parse(readFileSync(`public/data/${r.slug}/replay.json`, "utf8")) as ReplayFile;
      expect(Math.abs(file.t.at(-1)! - r.result.netSec), r.slug).toBeLessThanOrEqual(10);
    }
  });
});

describe("resultSegments", () => {
  const paces = (n: number, value = 300) => Array.from({ length: n }, () => value);

  it("puts the 195 m of a marathon into km 42 and measures only up to the last point", () => {
    const pts = steady(42.195);
    expect(pts.at(-1)).toMatchObject({ t: 12650 });
    expect(pts.at(-1)!.km).toBeCloseTo(42.167, 3);
    const segs = resultSegments(pts, 42.195);
    expect(segs).toHaveLength(42);
    expect(segs[41]).toMatchObject({ fromKm: 41, toKm: 42.195 });
    expect(segs.map((s) => s.pace)).toEqual(paces(42));
  });

  it("keeps a rest of at least half a step as its own segment", () => {
    const segs = resultSegments(steady(10.6), 10.6);
    expect(segs).toHaveLength(11);
    expect(segs[10]).toMatchObject({ fromKm: 10, toKm: 10.6, pace: 300 });
  });

  it("has a pace but no pulse where no pulse was measured", () => {
    const segs = resultSegments(steady(5, (km) => (km >= 2 && km < 3 ? null : 150)), 5);
    expect(segs[2]).toMatchObject({ pace: 300, hr: null });
    expect(segs.map((s) => s.hr)).toEqual([150, 150, null, 150, 150]);
  });

  it("invents nothing across a gap", () => {
    const segs = resultSegments(steady(10).filter((p) => !(p.t > 1500 && p.t < 2400)), 10);
    expect(segs.map((s) => s.pace)).toEqual([300, 300, 300, 300, 300, null, null, null, 300, 300]);
    expect(segs.slice(5, 8).map((s) => s.hr)).toEqual([null, null, null]);
  });

  it("counts the point at the boundary to the segment that starts there", () => {
    const segs = resultSegments(steady(3, (km) => (km === 1 ? 200 : 150)), 3);
    expect(segs[0].hr).toBe(150);
    expect(segs[1].hr).toBe(152);
  });

  it("takes the last point as the finish up to 50 m before it, not further away", () => {
    const upTo = (km: number) => [...steady(20), { t: km * 300, km, lat: 0, lng: 0, hr: 150, cad: null, alt: null }];
    expect(resultSegments(upTo(21.06), HM)[20]).toMatchObject({ pace: 300, hr: 150 });
    expect(resultSegments(upTo(20.5), HM)[20]).toMatchObject({ pace: null, hr: null });
  });
});

describe("steps, legend and summary", () => {
  it("spreads three values over the steps by rank", () => {
    const v = [150, 160, 170];
    expect(v.map((x) => stepOf(x, stepBounds(v), "hr"))).toEqual([1, 3, 4]);
  });

  it("gives one middle step when all values are equal", () => {
    const segs = resultSegments(steady(3), 3);
    const hr = segs.map((s) => s.hr);
    expect(stepBounds(hr)).toEqual([]);
    expect(hr.map((v) => stepOf(v, [], "hr"))).toEqual([2, 2, 2]);
    expect(resultLegend(hr, "hr")).toEqual([{ step: 2, label: "150" }]);
    expect(resultLegend(segs.map((s) => s.pace), "pace")).toEqual([{ step: 2, label: "5:00" }]);
    expect(resultSummary(steady(3), segs, "hr")).toBe("Im Schnitt 150 bpm. Am höchsten lag der Puls auf km 1, dort im Mittel bei 150 bpm.");
  });

  it("has nothing to say without values", () => {
    const pts = steady(3, () => null);
    const segs = resultSegments(pts, 3);
    const hr = segs.map((s) => s.hr);
    expect(hr).toEqual([null, null, null]);
    expect(stepBounds(hr)).toEqual([]);
    expect(stepOf(null, [], "hr")).toBeNull();
    expect(stepOf(null, [1, 2, 3, 4], "pace")).toBeNull();
    expect(resultLegend(hr, "hr")).toEqual([]);
    expect(resultSummary(pts, segs, "hr")).toBeNull();
  });

  it("says nothing about a single measured segment", () => {
    const pts = steady(1);
    expect(resultSummary(pts, resultSegments(pts, 5), "hr")).toBeNull();
    expect(resultSummary(pts, resultSegments(pts, 5), "pace")).toBeNull();
  });
});
