// Status card and spots on the telemetry of the 3D view (docs/decisions/2026-12-22-live-kachel-spots.md).
import { describe, expect, it } from "vitest";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { createEstimator } from "../src/lib/live/live-estimate";
import { splitPoints, splitRows } from "../src/lib/live/splits";
import { raceEstimate, raceInputs, spotEta, type RacePlan } from "../src/lib/live/spots";
import { statusView } from "../src/lib/live/status";
import type { CheckpointRow, RaceRow } from "../src/lib/live/supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, createLiveSource, liveTime, rowsToPoints, type TelemetryRow } from "../src/lib/live/telemetry";

const course = barcelonaJson.course as unknown as CourseData;
const START = Date.parse("2027-03-14T07:30:00Z");
const DIST = barcelonaJson.distanceKm;
const at = (sec: number) => START + sec * 1000;
const iso = (sec: number) => new Date(at(sec)).toISOString();
const plan: RacePlan = { plannedStart: iso(0), targetSec: 13500, distanceKm: DIST }; // 5:20 /km
const race = (r: Partial<RaceRow> = {}): RaceRow => ({ slug: "barcelona-2027", runner_name: "Dima", planned_start: iso(0), actual_start: iso(0), finished_at: null, target_sec: 13500, bib: null, start_block: null, distance_km: DIST, updated_at: iso(0), ...r });
const cp = (km: number, sec: number, src: "official" | "seen"): CheckpointRow => ({ id: `${src}${km}`, race_slug: "barcelona-2027", km, src, net_sec: src === "official" ? sec : null, seen_at: src === "seen" ? iso(sec) : null, author_name: "Anna", created_by: null, created_at: iso(sec) });
/** A watch at `pace` s per km with a row every 5 s. */
const watch = (from: number, to: number, pace: number, source = "connectiq"): TelemetryRow[] =>
  Array.from({ length: Math.floor((to - from) / 5) + 1 }, (_, i) => from + i * 5).map((t) => ({ recorded_at: iso(t), source, km: Math.min(DIST, t / pace), lat: null, lng: null, hr: 150, cadence: 170, altitude: null, distance_m: null }));

const estimator = () => createEstimator(course, plan);
/** What the 3D view shows at the same moment, built like live-stage.ts. */
function viewSample(rows: TelemetryRow[], cps: CheckpointRow[], now: number) {
  const src = createLiveSource({ staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(race(), cps, plan, now), leadS: LIVE_DELAY_S } });
  const t = liveTime(now, START, null);
  src.setPoints(rowsToPoints(rows, START, course, now), t);
  return src.sampleAt(t);
}

describe("live estimate", () => {
  it("runner faster than the plan: the spot at km 30 gets the measured arrival, the old estimate was 10 minutes late", () => {
    const now = at(3600);
    const rows = watch(0, 3600, 300); // 5:00 /km instead of 5:20
    const est = estimator()(race(), [], rows, now);
    expect((spotEta(est, 30).at! - at(9000)) / 1000).toBeCloseTo(0, 0);
    expect((spotEta(raceEstimate(race(), [], plan, now), 30).at! - at(9000)) / 60_000).toBeCloseTo(10, 0);
    expect(est.live).toMatchObject({ measured: true, at: now });
    expect(est.netSec).toBeCloseTo(300 * DIST, 0);
  });

  it("shows the km of the 3D view: fresh, in a gap, with older and newer checkpoints, before the first row", () => {
    const cases: [string, TelemetryRow[], CheckpointRow[], number][] = [
      ["fresh", watch(0, 3600, 300), [], 3600],
      ["sighting that says something else", watch(0, 3600, 300), [cp(9, 3590, "seen")], 3600],
      ["gap", watch(0, 3000, 300), [], 3600],
      ["gap, older split", watch(0, 3000, 300), [cp(5, 1510, "official")], 3600],
      ["gap, newer sighting", watch(0, 3000, 300), [cp(11, 3400, "seen")], 3600],
      ["watch started just now", watch(3580, 3600, 300), [cp(10, 3100, "seen")], 3600],
      ["phone takes over", [...watch(0, 2000, 300), ...watch(2100, 3600, 300, "phone")], [], 3600],
    ];
    for (const [name, rows, cps, sec] of cases) {
      const est = estimator()(race(), cps, rows, at(sec));
      expect(est.km, name).toBeCloseTo(viewSample(rows, cps, at(sec)).km, 6);
      if (est.live) expect(est.live.measured, name).toBe(viewSample(rows, cps, at(sec)).quality === "measured");
    }
  });

  it("in a gap: keeps the measured pace until a checkpoint is newer, then follows it", () => {
    const rows = watch(0, 3000, 300);
    const gap = estimator()(race(), [], rows, at(3600));
    expect(gap.live).toEqual({ measured: false, km: 10, at: at(3000) });
    expect((spotEta(gap, 30).at! - at(9000)) / 60_000).toBeCloseTo(0, 0);
    const split = [cp(11, 3400, "official")];
    const est = estimator()(race(), split, rows, at(3600));
    expect(est.live).toBeUndefined();
    expect(est.eta(30)).toBe(raceEstimate(race(), split, plan, at(3600)).eta(30));
  });

  it("is raceEstimate without telemetry, before the start and without a pressed start", () => {
    const rows = watch(0, 3600, 300);
    const same = (r: RaceRow, t: TelemetryRow[], now: number) => {
      const { eta: _a, ...a } = estimator()(r, [], t, now);
      const { eta: _b, ...b } = raceEstimate(r, [], plan, now);
      expect(a).toEqual(b);
    };
    same(race(), [], at(3600));
    same(race({ actual_start: null }), rows, at(3600));
    same(race({ actual_start: null }), rows, at(-60));
  });

  it("a slow first km in the crowd does not move the far arrivals by many minutes", () => {
    // Start pressed 60 s before the mat, first km 30 s slower, then 5:00 /km. Real arrival at km 30: 60 + 30 + 9000 s.
    const rows = watch(0, 6000, 300).map((r) => {
      const t = (Date.parse(r.recorded_at) - START) / 1000 - 60;
      return { ...r, km: t <= 0 ? 0 : t <= 330 ? t / 330 : 1 + (t - 330) / 300 };
    });
    const late = (sec: number) => (estimator()(race({ target_sec: 300 * DIST }), [], rows.filter((r) => Date.parse(r.recorded_at) <= at(sec)), at(sec)).eta(30)! - at(9090)) / 60_000;
    // The plain average would be 40 minutes late at km 1.1.
    for (const sec of [300, 450, 600, 900, 1200, 1500, 2000, 3000]) expect(Math.abs(late(sec)), `${sec} s`).toBeLessThan(4);
    expect(Math.abs(late(6000))).toBeLessThan(0.6);
  });

  it("after a hole the measured km counts at once, while the view still fades", () => {
    const est = estimator()(race(), [], watch(3600, 3700, 300), at(3700)); // the watch starts mid-race
    expect(est.live?.measured).toBe(true);
    expect(est.km).toBeCloseTo(3670 / 300, 5);
    expect(Math.abs(est.eta(30)! - at(9000)) / 60_000).toBeLessThan(0.1);
  });

  it("one wrong row at the finish km does not count as the arrival", () => {
    const rows = watch(0, 3600, 300);
    rows[100] = { ...rows[100], km: 42.19 };
    const est = estimator()(race(), [], rows, at(3600));
    expect(est).toMatchObject({ phase: "run" });
    expect(Math.abs(est.eta(30)! - at(9000)) / 60_000).toBeLessThan(0.1);
  });

  it("first minutes: the target pace, not the pace of the crowd at the start", () => {
    const est = estimator()(race(), [], watch(0, 270, 540), at(270)); // 9:00 /km, km 0.4
    expect(est.pace).toBeCloseTo(13500 / DIST, 5);
  });

  it("at the finish the arrival stays while the watch runs on, and the pressed finish counts", () => {
    const rows = watch(0, 13200, 300); // at the finish line after 12658 s
    for (const now of [at(12900), at(13200), at(13900)]) {
      const est = estimator()(race(), [], rows, now);
      expect(est.phase).toBe("arriving");
      expect(Math.abs(est.netSec - 300 * DIST), String(now)).toBeLessThan(20);
    }
    const done = estimator()(race({ finished_at: iso(12660) }), [], rows, at(13200));
    expect(done).toMatchObject({ phase: "done", netSec: 12660 });
    expect(done.live).toBeUndefined();
  });

  it("passed splits come from the measured way, an official split wins", () => {
    // 5:00 /km to km 10, then 6:00 /km.
    const rows = watch(0, 6600, 300).map((r) => {
      const t = (Date.parse(r.recorded_at) - START) / 1000;
      return { ...r, km: t <= 3000 ? t / 300 : 10 + (t - 3000) / 360 };
    });
    const est = estimator()(race(), [cp(5, 1503, "official")], rows, at(6600));
    const s = splitRows(est, splitPoints(DIST), "Europe/Madrid");
    expect(s.slice(0, 4).map((r) => [r.name, r.time, r.src?.text])).toEqual([
      ["5 km", "25:03", "offiziell"],
      ["10 km", "50:00", "geschätzt"],
      ["15 km", "1:20:00", "geschätzt"],
      ["20 km", "1:49:57", "Prognose"], // average pace up to the shown time, 30 s behind the clock
    ]);
  });

  it("new rows, a new checkpoint and a reset reach the same estimator", () => {
    const e = estimator();
    const r = race();
    const none: CheckpointRow[] = [];
    const a = watch(0, 3000, 300);
    expect(e(r, none, a, at(3010)).live?.km).toBeCloseTo(10, 5);
    expect(e(r, none, watch(0, 3600, 300), at(3610)).live?.km).toBeCloseTo(12, 5);
    expect(e(r, [cp(11, 3400, "seen")], a, at(3600)).live).toBeUndefined();
    expect(e(race({ actual_start: null }), none, a, at(3600)).live).toBeUndefined();
  });
});

describe("status card with telemetry", () => {
  const view = (rows: TelemetryRow[], sec: number) =>
    statusView(estimator()(race(), [], rows, at(sec)), { now: at(sec), tz: "Europe/Madrid", targetSec: 13500, distanceKm: DIST, runner: "Dima" });
  const text = (v: ReturnType<typeof statusView>) => v.basis.map((b) => b.text).join("");

  it("fresh: measured, age of the newest row, forecast", () => {
    const v = view(watch(0, 3600, 300), 3600);
    expect(v).toMatchObject({ tone: "live", phaseText: "Live · gemessen", big: "11,9", unit: "km", chip: { kind: "live", text: "Live-Daten" } });
    expect(v.stats).toEqual([["Laufzeit", "1:00:00"], ["Ø Pace", "5:00 /km"], ["Ziel ca.", "12:00"]]);
    expect(text(v)).toBe("Letzte Messung gerade eben. Prognose 3:30:59.");
  });
  it("interrupted: says estimated, and where the last measurement was", () => {
    const v = view(watch(0, 3000, 300), 3600);
    expect(v).toMatchObject({ phaseText: "Live · geschätzt", chip: { kind: "live", text: "Live-Daten unterbrochen" } });
    expect(text(v)).toMatch(/^Zuletzt gemessen bei km 10,0, vor 10 min\. Prognose /);
  });
});
