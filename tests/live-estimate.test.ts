// Status card and spots on the telemetry of the 3D view (docs/decisions/2026-12-22-live-kachel-spots.md).
import { describe, expect, it } from "vitest";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { createEstimator } from "../src/lib/live/live-estimate";
import { splitPoints, splitRows } from "../src/lib/live/splits";
import { liveRun, raceEstimate, raceInputs, spotEta, type RacePlan } from "../src/lib/live/spots";
import { statusView } from "../src/lib/live/status";
import type { CheckpointRow, RaceRow } from "../src/lib/live/supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, createLiveSource, liveSample, liveTime, rowsToPoints, type TelemetryRow } from "../src/lib/live/telemetry";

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
function viewSample(rows: TelemetryRow[], cps: CheckpointRow[], now: number, r = race()) {
  const { startMs, finishedMs } = liveRun(r, raceEstimate(r, cps, plan, now), plan)!;
  const src = createLiveSource({ staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(r, cps, plan, now), leadS: LIVE_DELAY_S } });
  const t = liveTime(now, startMs, finishedMs);
  src.setPoints(rowsToPoints(rows, startMs, course, now), t);
  return liveSample(src, t, finishedMs != null, course);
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

  it("switches from a stale watch to the phone already in memory, without a new row", () => {
    const rows = [...watch(0, 3000, 300, "connectiq"), ...watch(3005, 3070, 250, "phone")];
    const cps: CheckpointRow[] = [];
    const est = estimator();
    expect(est(race(), cps, rows, at(3075)).live).toMatchObject({ km: 10, measured: true });
    const later = est(race(), cps, rows, at(3140));
    expect(later.live).toMatchObject({ km: 12.28, measured: true });
    expect(later.km).toBeCloseTo(estimator()(race(), cps, rows, at(3140)).km, 6);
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
    expect(gap.live).toEqual({ measured: false, km: 10, at: at(3000), arrivedAt: null });
    expect((spotEta(gap, 30).at! - at(9000)) / 60_000).toBeCloseTo(0, 0);
    const split = [cp(11, 3400, "official")];
    const est = estimator()(race(), split, rows, at(3600));
    expect(est.live).toBeUndefined();
    expect(est.eta(30)).toBe(raceEstimate(race(), split, plan, at(3600)).eta(30));
  });

  it("is raceEstimate without telemetry, before the start, without a race row and when nothing came for hours", () => {
    const rows = watch(0, 3600, 300);
    const same = (r: RaceRow | null, t: TelemetryRow[], now: number) => {
      const { eta: _a, ...a } = estimator()(r, [], t, now);
      const { eta: _b, ...b } = raceEstimate(r, [], plan, now);
      expect(a).toEqual(b);
    };
    same(race(), [], at(3600));
    same(race({ actual_start: null }), rows, at(-60));
    // Without the row the 3D view shows the recording.
    same(null, rows, at(3600));
    // Stale without a pressed start: the 3D view is back at the recording too.
    expect(raceEstimate(race({ actual_start: null }), [], plan, at(8 * 3600)).phase).toBe("stale");
    same(race({ actual_start: null }), rows, at(8 * 3600));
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

  it("start pressed 3 to 10 min after the mat: the forecast is right from the first km on, not 20 to 30 minutes early", () => {
    for (const late of [180, 300, 600]) {
      // 5:20 /km from the mat on, the button comes `late` seconds after it. Real finish: 13500 s after the mat.
      const rows = watch(5, 13000, 320).map((r) => ({ ...r, km: Math.min(DIST, ((Date.parse(r.recorded_at) - START) / 1000 + late) / 320) }));
      for (const sec of [60, 600, 1500, 3600, 9000]) {
        const est = estimator()(race(), [], rows.filter((r) => Date.parse(r.recorded_at) <= at(sec)), at(sec));
        expect(Math.abs(est.finishAt - at(13500 - late)) / 60_000, `pressed ${late} s late, after ${sec} s`).toBeLessThan(1);
      }
    }
  });

  it("start not pressed, the wave starts 7 or 20 min after the planned time: the forecast counts from the first point, not from the planned start", () => {
    for (const delay of [420, 1200]) {
      for (const first of [30, 90]) {
        // 5:20 /km from the mat on, the watch writes only from `first` s after it. Real finish: 13500 s after the mat.
        const rows = watch(delay + first, 15000, 320).map((r) => ({ ...r, km: Math.min(DIST, ((Date.parse(r.recorded_at) - START) / 1000 - delay) / 320) }));
        for (const sec of [delay + 300, delay + 600, delay + 1500, delay + 3600, delay + 9000]) {
          const est = estimator()(race({ actual_start: null }), [], rows.filter((r) => Date.parse(r.recorded_at) <= at(sec)), at(sec));
          expect(Math.abs(est.finishAt - at(13500 + delay)) / 60_000, `wave ${delay} s late, first point ${first} s after the mat, at ${sec} s`).toBeLessThan(1);
        }
      }
    }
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

  it("the arrival for the finish button: the measured one, also minutes later, null before it", () => {
    const rows = watch(0, 13200, 300);
    const arrived = (known: TelemetryRow[], sec: number) => estimator()(race(), [], known, at(sec)).live!.arrivedAt;
    const finish = at(300 * DIST);
    expect(arrived(watch(0, 12600, 300), 12610)).toBeNull();
    // The view still shows him 30 s behind the clock, the button already knows.
    expect(Math.abs(arrived(rows.slice(0, 2533), 12670)! - finish) / 1000).toBeLessThan(5);
    for (const sec of [12900, 13900, 16000]) expect(Math.abs(arrived(rows, sec)! - finish) / 1000, String(sec)).toBeLessThan(5);
    // Interrupted at km 30: nothing to go by.
    expect(arrived(watch(0, 9000, 300), 13900)).toBeNull();
    // Nor at km 41: too far from the line to count on.
    expect(arrived(watch(0, 12300, 300), 13900)).toBeNull();
  });

  it("the arrival the watch has measured stays when it is stopped: neither the phone nor a sighting from behind the line moves it", () => {
    const finish = at(300 * DIST);
    const rows = watch(0, 12720, 300); // stopped a minute after the line
    const phone = [...watch(0, 6000, 300, "phone"), ...watch(13140, 13380, 300, "phone")]; // asleep from km 20 to 8 min after the line
    for (const [name, known, cps] of [["phone", [...rows, ...phone], []], ["sighting", rows, [cp(42.1, 12840, "seen")]]] as const) {
      const est = estimator()(race(), [...cps], known, at(13380));
      expect(est.phase, name).toBe("arriving");
      expect(Math.abs(est.finishAt - finish) / 1000, name).toBeLessThan(5);
      expect(Math.abs(est.live!.arrivedAt! - finish) / 1000, name).toBeLessThan(5);
    }
  });

  it("the phone wakes up minutes after the finish, at the line or beside it: the watch decides when he was there", () => {
    const finish = at(300 * DIST);
    /** Asleep since km 30, back from 13100 s on at this km. */
    const phone = (km: number) => watch(0, 13400, 300, "phone").filter((r) => r.km! < 30 || r.recorded_at >= iso(13100)).map((r) => (r.km! < 30 ? r : { ...r, km }));
    // The watch over the line and stopped, or saved 60 s before it without its last batches.
    for (const stopped of [12670, 12720, 12600]) {
      for (const km of [DIST, 42.1, 41.95, 41.2]) {
        for (const sec of [13105, 13400]) {
          const est = estimator()(race(), [], [...watch(0, stopped, 300), ...phone(km)].filter((r) => r.recorded_at <= iso(sec)), at(sec));
          expect(Math.abs(est.live!.arrivedAt! - finish) / 1000, `watch until ${stopped} s, phone at km ${km}, ${sec} s`).toBeLessThan(5);
        }
      }
    }
  });

  it("the watch dies 300 m before the line and the phone goes on: he arrives when the phone does, not when the watch would have", () => {
    const rows = watch(0, 12570, 300);
    // On foot from there, 15:00 /km: over the line after 12833 s.
    const phone = watch(0, 13200, 300, "phone").map((r, i) => ({ ...r, km: Math.min(DIST, i * 5 <= 12570 ? r.km! : 41.9 + (i * 5 - 12570) / 900) }));
    const arrived = (sec: number) => estimator()(race(), [], [...rows, ...phone.filter((r) => r.recorded_at <= iso(sec))], at(sec)).live!.arrivedAt;
    expect(arrived(12750)).toBeNull();
    expect(Math.abs(arrived(13200)! - at(12570 + 900 * (DIST - 41.9))) / 1000).toBeLessThan(60);
  });

  it("the finish line lies 100 m before the end of the course: standing behind it does not count", () => {
    const line = DIST - 0.1;
    const rows = watch(0, 13000, 300).map((r) => ({ ...r, km: Math.min(line, r.km!) }));
    const est = estimator()(race(), [], rows, at(13300));
    // The rest of the way is counted on at his pace, not the minutes he stood there.
    expect(Math.abs(est.live!.arrivedAt! - at(300 * DIST)) / 1000).toBeLessThan(10);
  });

  it("the watch was saved before its last batch went out: finish time and arrival stand still", () => {
    const rows = watch(0, 12640, 300); // km 42.13, 65 m before the line
    for (const sec of [12700, 13300, 14500]) {
      const est = estimator()(race(), [], rows, at(sec));
      expect(est.phase).toBe("arriving");
      expect(Math.abs(est.netSec - 300 * DIST), String(sec)).toBeLessThan(5);
      expect(Math.abs(est.live!.arrivedAt! - at(300 * DIST)) / 1000, String(sec)).toBeLessThan(5);
    }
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
      ["10 km", "50:00", "gemessen"],
      ["15 km", "1:20:00", "gemessen"],
      ["20 km", "1:49:57", "Prognose"], // average pace up to the shown time, 30 s behind the clock
    ]);
  });

  it("a split passed in a gap of the telemetry stays estimated, after the finish the measured ones stay measured", () => {
    const rows = [...watch(0, 2700, 300), ...watch(3300, 13000, 300)]; // nothing around km 10
    const texts = (r: RaceRow, sec: number) => splitRows(estimator()(r, [], rows.filter((x) => Date.parse(x.recorded_at) <= at(sec)), at(sec)), splitPoints(DIST), "Europe/Madrid").map((s) => s.src?.text);
    expect(texts(race(), 5000).slice(0, 4)).toEqual(["gemessen", "geschätzt", "gemessen", "Prognose"]);
    expect(texts(race({ finished_at: iso(12660) }), 13000)).toEqual(["gemessen", "geschätzt", "gemessen", "gemessen", "gemessen", "gemessen", "gemessen", "gemessen", "Ergebnis"]);
    // Before the first row nothing is measured.
    const late = splitRows(estimator()(race(), [], watch(3600, 4600, 300), at(4600)), splitPoints(DIST), "Europe/Madrid");
    expect(late.slice(0, 3).map((s) => s.src?.text)).toEqual(["geschätzt", "geschätzt", "gemessen"]);
  });

  it("a sighting during an outage carries the way on, the measured splits before it stay", () => {
    const rows = watch(0, 3100, 300); // dies at km 10.3
    const est = estimator()(race(), [cp(17, 5400, "seen")], rows, at(5500));
    expect(est.live).toBeUndefined();
    const s = splitRows(est, splitPoints(DIST), "Europe/Madrid");
    expect(s.slice(0, 4).map((r) => [r.time, r.src?.text])).toEqual([["25:00", "gemessen"], ["50:00", "gemessen"], [expect.stringMatching(/^1:18:/), "geschätzt"], [expect.any(String), "Prognose"]]);
  });

  it("new rows, a new checkpoint and a reset reach the same estimator", () => {
    const e = estimator();
    const r = race();
    const none: CheckpointRow[] = [];
    const a = watch(0, 3000, 300);
    expect(e(r, none, a, at(3010)).live?.km).toBeCloseTo(10, 5);
    expect(e(r, none, watch(0, 3600, 300), at(3610)).live?.km).toBeCloseTo(12, 5);
    expect(e(r, [cp(11, 3400, "seen")], a, at(3600)).live).toBeUndefined();
    expect(e(race({ actual_start: null, planned_start: iso(7200) }), none, a, at(3600)).live).toBeUndefined();
  });
});

describe("start button forgotten or late (docs/decisions/2026-12-23-start-ohne-knopf.md)", () => {
  const unpressed = (r: Partial<RaceRow> = {}) => race({ actual_start: null, ...r });
  const run = (r: RaceRow | null, cps: CheckpointRow[], sec: number, p = plan) => liveRun(r, raceEstimate(r, cps, p, at(sec)), p);

  it("live from the pressed start, else from the planned one while the race runs", () => {
    expect(run(race({ actual_start: iso(240) }), [], 3600)).toEqual({ startMs: at(240), finishedMs: null, pressed: true });
    expect(run(race({ actual_start: iso(240), finished_at: iso(12000) }), [], 13000)).toEqual({ startMs: at(240), finishedMs: at(12000), pressed: true });
    expect(run(unpressed(), [], -1)).toBeNull();
    expect(run(unpressed(), [], 0)).toEqual({ startMs: at(0), finishedMs: null, pressed: false });
    expect(run(unpressed({ planned_start: null }), [], 600)).toEqual({ startMs: at(0), finishedMs: null, pressed: false });
    expect(raceEstimate(unpressed(), [], plan, at(14000)).phase).toBe("arriving");
    expect(run(unpressed(), [], 14000)).toEqual({ startMs: at(0), finishedMs: null, pressed: false });
    expect(run(unpressed(), [], 8 * 3600)).toBeNull();
    expect(run(null, [], 600)).toBeNull();
  });

  it("an official finish without a pressed start keeps the view at the finish, a result in the race file brings the recording", () => {
    const finish = [cp(DIST, 12660, "official")];
    expect(run(unpressed(), finish, 13000)).toEqual({ startMs: at(0), finishedMs: at(12660), pressed: false });
    expect(viewSample([], finish, at(13000), unpressed()).km).toBeCloseTo(DIST, 5);
    const over = { ...plan, netSec: 12660 };
    expect(run(unpressed(), finish, 13000, over)).toBeNull();
    // Hamburg: a late sighting or rows of a test must not start it again.
    expect(run(unpressed(), [cp(41, 12000, "seen")], 13000, over)).toBeNull();
    const est = createEstimator(course, over)(unpressed(), [], watch(0, 12700, 300), at(13000));
    expect(est).toMatchObject({ phase: "done", netSec: 12660, kept: [] });
  });

  it("official finish time: the view stands at the finish with the time of the card, with and without a pressed start", () => {
    // Over the mat 7 min after the planned start. Counted from the planned one, the net time ends while he is still at km 40.
    const rows = watch(0, 13500, 300).map((r) => ({ ...r, km: Math.max(0, Math.min(DIST, ((Date.parse(r.recorded_at) - START) / 1000 - 420) / 300)) }));
    const finish = [cp(DIST, 12660, "official")];
    for (const [name, r] of [["not pressed", unpressed()], ["pressed", race()]] as const) {
      expect(run(r, finish, 13600), name).toMatchObject({ startMs: at(0), finishedMs: at(12660) });
      const s = viewSample(rows, finish, at(13600), r);
      expect(s, name).toMatchObject({ km: course.km.at(-1), t: 12660 });
      expect([s.lat, s.lng], name).toEqual(course.route.at(-1));
      expect(estimator()(r, finish, rows, at(13600)), name).toMatchObject({ phase: "done", netSec: 12660 });
    }
  });

  it("a sighting at the finish ends neither card nor view", () => {
    const seen = [cp(42.19, 600, "seen")];
    for (const r of [unpressed(), race()]) {
      expect(estimator()(r, seen, watch(0, 720, 300), at(720))).toMatchObject({ phase: "run" });
      expect(run(r, seen, 720)?.finishedMs).toBeNull();
    }
  });

  it("without a pressed start the telemetry counts from the planned one, card and view show the same km", () => {
    const rows = watch(0, 3600, 300);
    const est = estimator()(unpressed(), [], rows, at(3600));
    expect(est.live).toMatchObject({ measured: true });
    expect(est.km).toBeCloseTo(3570 / 300, 5);
    for (const [name, r, sec] of [["measured", rows, 3600], ["estimated", [], 600], ["interrupted", watch(0, 1200, 300), 3600]] as const) {
      expect(estimator()(unpressed(), [], [...r], at(sec)).km, name).toBeCloseTo(viewSample([...r], [], at(sec), unpressed()).km, 6);
    }
  });

  it("start pressed 4 min late: card and view jump to it together, the way counts from there", () => {
    // Over the mat after 240 s, pressed there. The watch had been running since the planned start.
    const rows = watch(0, 300, 300).map((r) => ({ ...r, km: Math.max(0, (Date.parse(r.recorded_at) - at(240)) / 300_000) }));
    const e = estimator();
    const before = e(unpressed(), [], rows.slice(0, 48), at(239));
    expect(before).toMatchObject({ t0: at(0), km: 0 });
    const pressed = race({ actual_start: iso(240) });
    const after = e(pressed, [], rows, at(300));
    expect(after).toMatchObject({ t0: at(240), elapsedSec: 60 });
    expect(after.km).toBeCloseTo(0.1, 5);
    expect(after.km).toBeCloseTo(viewSample(rows, [], at(300), pressed).km, 6);
    // Without telemetry both start again at 0.
    expect(e(unpressed(), [], [], at(240)).km).toBeCloseTo(240 / plan.targetSec * DIST, 5);
    expect(e(pressed, [], [], at(241)).km).toBeLessThan(0.01);
    // In the first LIVE_DELAY_S the view stands at race time 0 with the km of the card at their end.
    expect(viewSample([], [], at(241), pressed).km).toBeLessThan(0.1);
    expect(viewSample([], [], at(270), pressed).km).toBeCloseTo(e(pressed, [], [], at(270)).km, 6);
  });
});

describe("wave 50 min after the planned start, nothing pressed (docs/decisions/2026-12-28-start-ziel-gemessen.md)", () => {
  const WAVE = 3000;
  const open = race({ actual_start: null });
  /** 5:20 /km from the mat on, batches of 15 s that are 15 s old. */
  const known = (sec: number) => watch(WAVE, sec - 15, 320).map((r) => ({ ...r, km: (Date.parse(r.recorded_at) - at(WAVE)) / 320_000 }));

  it("the view shows the measured km from the first row on, not the guess from the planned start for an hour", () => {
    const src = createLiveSource({ staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(open, [], plan, at(WAVE)), leadS: LIVE_DELAY_S } });
    for (let sec = WAVE - 120; sec <= WAVE + 6600; sec += 15) {
      const t = liveTime(at(sec), at(0), null);
      src.setPoints(rowsToPoints(known(sec), at(0), course, at(sec)), t);
      if (t > WAVE) expect(Math.abs(src.sampleAt(t).km - (t - WAVE) / 320), `${sec} s`).toBeLessThan(0.02);
    }
  });

  it("the phone already sends in the block when the watch starts: the view goes on from the line, never back behind it", () => {
    /** Phone from ten minutes before the mat, waiting at the line. */
    const phone = (sec: number) => watch(WAVE - 600, sec - 15, 320, "phone").map((r) => ({ ...r, km: Math.max(0, (Date.parse(r.recorded_at) - at(WAVE)) / 320_000) }));
    // Watch started on the mat, or five minutes before it.
    for (const from of [WAVE, WAVE - 300]) {
      const src = createLiveSource({ staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(open, [], plan, at(WAVE)), leadS: LIVE_DELAY_S } });
      for (let sec = WAVE - 500; sec <= WAVE + 600; sec += 15) {
        const own = watch(from, sec - 15, 320).map((r) => ({ ...r, km: Math.max(0, (Date.parse(r.recorded_at) - at(WAVE)) / 320_000) }));
        src.setPoints(rowsToPoints([...phone(sec), ...own], at(0), course, at(sec)), liveTime(at(sec), at(0), null));
        for (let s = sec; s < sec + 15; s += 5) {
          const t = liveTime(at(s), at(0), null);
          expect(Math.abs(src.sampleAt(t).km - Math.max(0, (t - WAVE) / 320)), `watch from ${from} s, at ${s} s`).toBeLessThan(0.02);
        }
      }
    }
  });

  it("with a pressed start the view still fades over to a late first measurement", () => {
    // 5:40 /km, the first row after five minutes.
    const rows = watch(300, 1200, 340);
    const src = createLiveSource({ staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(race(), [], plan, at(300)), leadS: LIVE_DELAY_S } });
    src.setPoints(rowsToPoints(rows, at(0), course, at(1200)), 290);
    for (let t = 290; t < 900; t++) expect(src.sampleAt(t + 1).km - src.sampleAt(t).km, `${t} s`).toBeGreaterThanOrEqual(-1e-9);
  });

  it("card and view agree after opening the page in the middle", () => {
    for (const sec of [WAVE + 120, WAVE + 1800, WAVE + 6000]) {
      expect(estimator()(open, [], known(sec), at(sec)).km, String(sec)).toBeCloseTo(viewSample(known(sec), [], at(sec), open).km, 6);
    }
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
