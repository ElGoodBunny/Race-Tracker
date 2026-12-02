// Replay into telemetry (docs/tasks/052-claude-replay-schreiber.md): rows, ticks, outage and the way back through rowsToPoints.
import { describe, expect, it } from "vitest";
import replayJson from "../public/data/hamburg-2026/replay.json";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import hamburgJson from "../src/content/races/hamburg-2026.json";
import { haversineKm, type CourseData } from "../src/lib/course";
import { LIVE_STALE_S, createLiveSource, liveTime, rowsToPoints, type TelemetryRow } from "../src/lib/live/telemetry";
import { parseOutage, parseRecording, planTicks, replayRows, type PlanOptions, type ReplayRow } from "../scripts/lib/replay-telemetry";

const rec = parseRecording(replayJson);
const barcelona = barcelonaJson.course as unknown as CourseData;
const hamburg = hamburgJson.course as unknown as CourseData;
const START = Date.parse("2027-03-14T08:30:00Z");
const base: PlanOptions = { slug: "barcelona-2027", course: barcelona, startMs: START, speed: 10, tickS: 5 };
const rowsOf = (o: PlanOptions) => planTicks(rec, o).ticks.flatMap((t) => t.rows);
/** Recording km at recording second t, linear between samples. */
const recKmAt = (t: number) => {
  const i = rec.t.findIndex((x) => x >= t);
  if (i <= 0) return rec.km[Math.max(0, i)];
  const f = (t - rec.t[i - 1]) / (rec.t[i] - rec.t[i - 1]);
  return rec.km[i - 1] + f * (rec.km[i] - rec.km[i - 1]);
};

describe("replayRows", () => {
  it("writes raw values like a poller and keeps to the checks of the table", () => {
    const rows = rowsOf(base);
    expect(rows).toHaveLength(rec.t.length);
    for (const r of rows) {
      expect(r).toMatchObject({ race_slug: "barcelona-2027", source: "replay", km: null });
      expect(r.recorded_at).toMatch(/Z$/);
      expect(r.lat).toBeGreaterThanOrEqual(-90);
      expect(r.lat).toBeLessThanOrEqual(90);
      expect(r.lng).toBeGreaterThanOrEqual(-180);
      expect(r.lng).toBeLessThanOrEqual(180);
      if (r.hr != null) expect(r.hr >= 30 && r.hr <= 240 && Number.isInteger(r.hr)).toBe(true);
      if (r.cadence != null) expect(r.cadence >= 0 && r.cadence <= 260 && Number.isInteger(r.cadence)).toBe(true);
      expect(r.distance_m).toBeGreaterThanOrEqual(0);
      expect(r.distance_m).toBeLessThan(1e7);
    }
    expect(rows.at(-1)!.distance_m).toBeCloseTo(rec.km.at(-1)! * 1000, 1);
  });

  it("keeps cadence in steps per minute and drops pulse outside the table range", () => {
    const one = { ...rec, t: [0, 4], km: [0, 0.01], lat: rec.lat.slice(0, 2), lng: rec.lng.slice(0, 2), hr: [20, 151.6], cad: [170, 300], alt: [5, null] };
    const rows = replayRows(one, base).map((x) => x.row);
    expect(rows.map((r) => [r.hr, r.cadence, r.altitude])).toEqual([[null, 170, 5], [152, null, null]]);
  });

  it("compresses time by the speed and keys rows the same on a second run with the same start", () => {
    const a = replayRows(rec, base);
    expect(a[100].dueS).toBeCloseTo(rec.t[100] / 10, 3);
    expect(Date.parse(a[100].row.recorded_at) - START).toBe(Math.round(rec.t[100] * 100));
    const keys = (rows: ReplayRow[]) => rows.map((r) => `${r.race_slug}|${r.source}|${r.recorded_at}`);
    expect(keys(rowsOf(base))).toEqual(keys(rowsOf({ ...base })));
    expect(new Set(keys(rowsOf({ ...base, speed: 60 }))).size).toBe(rec.t.length);
  });

  it("puts a recording of another race onto the target course, one of the same race stays where it was", () => {
    const onBarcelona = replayRows(rec, base)[500].row;
    const nearest = Math.min(...barcelona.route.map((p) => haversineKm(p, [onBarcelona.lat, onBarcelona.lng])));
    expect(nearest).toBeLessThan(0.3);
    const own = replayRows(rec, { ...base, slug: "hamburg-2026", course: hamburg })[500].row;
    expect([own.lat, own.lng]).toEqual([rec.lat[500], rec.lng[500]]);
  });

  it("leaves out samples behind the end of the target course", () => {
    const short: CourseData = { ...barcelona, km: barcelona.km.map((k) => k / 4) };
    const plan = planTicks(rec, { ...base, course: short });
    expect(plan.beyondCourse).toBeGreaterThan(0);
    expect(plan.ticks.flatMap((t) => t.rows)).toHaveLength(rec.t.length - plan.beyondCourse);
  });
});

describe("planTicks", () => {
  it("writes every row once, in the first tick at or after it is due", () => {
    const { ticks, dropped } = planTicks(rec, base);
    expect(dropped).toBe(0);
    let n = 0;
    for (const tick of ticks) {
      expect(tick.atS % 5).toBe(0);
      for (const r of tick.rows) {
        const due = (Date.parse(r.recorded_at) - START) / 1000;
        expect(due).toBeLessThanOrEqual(tick.atS);
        expect(due).toBeGreaterThan(tick.atS - 5);
        n++;
      }
    }
    expect(n).toBe(rec.t.length);
  });

  it("writes nothing during an outage and drops those rows without backfill", () => {
    const outage = parseOutage("300-360", false);
    const { ticks, dropped } = planTicks(rec, { ...base, outage });
    expect(ticks.some((t) => t.atS >= 300 && t.atS < 360)).toBe(false);
    const rows = ticks.flatMap((t) => t.rows);
    const late = rows.filter((r) => (Date.parse(r.recorded_at) - START) / 1000 > 295 && (Date.parse(r.recorded_at) - START) / 1000 <= 355);
    expect(late).toHaveLength(0);
    expect(dropped).toBeGreaterThan(0);
    expect(rows.length + dropped).toBe(rec.t.length);
  });

  it("brings the held rows together in the first tick after the outage with backfill", () => {
    const { ticks, dropped } = planTicks(rec, { ...base, outage: parseOutage("300-360", true) });
    expect(dropped).toBe(0);
    expect(ticks.flatMap((t) => t.rows)).toHaveLength(rec.t.length);
    const after = ticks.find((t) => t.atS >= 360)!;
    expect(after.atS).toBe(360);
    expect(after.rows.length).toBeGreaterThan(130);
  });

  it("delivers held rows even when the outage lasts past the end of the recording", () => {
    const end = Math.ceil(rec.t.at(-1)! / 10);
    const { ticks } = planTicks(rec, { ...base, outage: { fromS: end - 20, toS: end + 100, backfill: true } });
    expect(ticks.flatMap((t) => t.rows)).toHaveLength(rec.t.length);
    expect(ticks.at(-1)!.atS).toBeGreaterThanOrEqual(end + 100);
  });
});

describe("the way back through rowsToPoints", () => {
  const asTelemetry = (rows: ReplayRow[]): TelemetryRow[] => rows.map(({ race_slug: _, ...r }) => r);

  it("projects raw rows at 1x", () => {
    const pts = rowsToPoints(asTelemetry(rowsOf({ ...base, speed: 1 })), START, barcelona);
    expect(pts).toHaveLength(rec.t.length);
    for (const p of pts) expect(Math.abs(p.km - recKmAt(p.t))).toBeLessThan(0.05);
  });

  it("loses the runner when raw rows run faster than 8 m/s, the reason for withKm", () => {
    const pts = rowsToPoints(asTelemetry(rowsOf({ ...base, speed: 10 })), START, barcelona);
    expect(recKmAt(pts.at(-1)!.t * 10) - pts.at(-1)!.km).toBeGreaterThan(10);
  });

  it.each([1, 10, 60])("finds the recording km on the Barcelona course at %ix with withKm", (speed) => {
    const pts = rowsToPoints(asTelemetry(rowsOf({ ...base, speed, withKm: true })), START, barcelona);
    expect(pts).toHaveLength(rec.t.length);
    for (let i = 1; i < pts.length; i++) expect(pts[i].km).toBeGreaterThanOrEqual(pts[i - 1].km - 0.005);
    for (const p of pts) expect(Math.abs(p.km - recKmAt(p.t * speed))).toBeLessThan(0.05);
  });

  it("still finds the km after an outage without backfill", () => {
    const rows = rowsOf({ ...base, speed: 1, outage: parseOutage("2000-3200", false) });
    const pts = rowsToPoints(asTelemetry(rows), START, barcelona);
    expect(pts.length).toBeLessThan(rec.t.length);
    for (const p of pts) expect(Math.abs(p.km - recKmAt(p.t))).toBeLessThan(0.05);
  });
});

describe("rehearsal on the race page at 10x", () => {
  const asTelemetry = (rows: ReplayRow[]): TelemetryRow[] => rows.map(({ race_slug: _, ...r }) => r);
  /** Walks the wall clock second by second like the page: rows arrive with their tick, the view runs with the live delay. */
  const rehearse = (outage: string) => {
    const { ticks } = planTicks(rec, { ...base, withKm: true, outage: parseOutage(outage, true) });
    const src = createLiveSource({ staleS: LIVE_STALE_S, course: barcelona, targetSec: barcelonaJson.targetSec });
    const seen: { w: number; km: number; quality: string }[] = [];
    let known: ReplayRow[] = [];
    for (let w = 0, k = 0; w <= ticks.at(-1)!.atS; w++) {
      const t = liveTime(START + w * 1000, START, null);
      if (k < ticks.length && ticks[k].atS <= w) {
        known = [...known, ...ticks[k++].rows];
        src.setPoints(rowsToPoints(asTelemetry(known), START, barcelona), t);
      }
      const s = src.sampleAt(t);
      seen.push({ w, km: s.km, quality: s.quality });
    }
    return seen;
  };

  it("never shows estimated for a 60 s outage and never steps back after the backfill", () => {
    const seen = rehearse("300-360");
    expect(seen.filter((s) => s.w >= 30 && s.quality !== "measured")).toEqual([]);
    for (let i = 1; i < seen.length; i++) expect(seen[i].km).toBeGreaterThanOrEqual(seen[i - 1].km - 1e-9);
    // The last tick before the outage is at 295 s, from 325 s the view is past the newest point and carries on at the target pace, ten times slower than this
    // runner. After the backfill at 360 s it catches up by fading, not by a jump.
    const off = (s: { w: number; km: number }) => Math.abs(s.km - recKmAt((s.w - 30) * 10));
    for (const s of seen.filter((x) => x.w >= 30 && (x.w < 325 || x.w >= 420))) expect(off(s)).toBeLessThan(0.1);
    expect(off(seen[359])).toBeGreaterThan(0.5);
  });

  it("shows estimated from about 390 s in a 300 to 480 s outage and measured again after it", () => {
    const seen = rehearse("300-480");
    const at = (w: number) => seen[w].quality;
    expect([at(380), at(400), at(479), at(480)]).toEqual(["measured", "estimated", "estimated", "measured"]);
    const first = seen.find((s) => s.quality === "estimated" && s.w > 30)!.w;
    expect(first).toBeGreaterThanOrEqual(385);
    expect(first).toBeLessThanOrEqual(395);
    for (let i = 1; i < seen.length; i++) expect(seen[i].km).toBeGreaterThanOrEqual(seen[i - 1].km - 1e-9);
  });
});

describe("parseOutage", () => {
  it("reads a-b in seconds and refuses anything else", () => {
    expect(parseOutage("300-360", true)).toEqual({ fromS: 300, toS: 360, backfill: true });
    expect(() => parseOutage("360-300", false)).toThrow();
    expect(() => parseOutage("300", false)).toThrow();
  });
});
