// Live telemetry on the race page (docs/tasks/048-claude-live-client.md): rows to points, the live source, loading.
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import replay from "../public/data/hamburg-2026/replay.json";
import hamburgJson from "../src/content/races/hamburg-2026.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import type { ReplaySample } from "../src/lib/replay";
import { mixedSource, type Sample } from "../src/lib/live/source";
import { LIVE_DELAY_S, createLiveSource, liveTime, rowsToPoints, showsLive, watchTelemetry, type TelemetryRow } from "../src/lib/live/telemetry";

const hamburg = hamburgJson.course as unknown as CourseData;
const START = Date.parse("2026-04-26T07:30:00Z");
const iso = (t: number) => new Date(START + t * 1000).toISOString();
const row = (t: number, over: Partial<TelemetryRow> = {}): TelemetryRow => {
  const [lat, lng] = latLngAt(hamburg, t / 300);
  return { recorded_at: iso(t), source: "livetrack", km: null, lat, lng, hr: 150, cadence: 170, altitude: 12, distance_m: null, ...over };
};
const opts = { staleS: 30, course: hamburg, targetSec: 12600 };

describe("rowsToPoints", () => {
  it("puts rows in race time, drops the ones before the start and sorts them", () => {
    const pts = rowsToPoints([row(20), row(-30), row(10)], START, hamburg);
    expect(pts.map((p) => p.t)).toEqual([10, 20]);
  });

  it("projects rows without km onto the course and keeps pulse, cadence in steps per minute and altitude", () => {
    const pts = rowsToPoints([row(300), row(600), row(900)], START, hamburg);
    expect(pts.map((p) => p.km)).toEqual([expect.closeTo(1, 1), expect.closeTo(2, 1), expect.closeTo(3, 1)]);
    expect(pts[1]).toMatchObject({ hr: 150, cad: 170, alt: 12 });
  });

  it("takes the course km of the row when every row has one, position from the course where it is missing", () => {
    const pts = rowsToPoints([row(300, { km: 1.2, lat: null, lng: null }), row(600, { km: 2.3 })], START, hamburg);
    expect(pts.map((p) => p.km)).toEqual([1.2, 2.3]);
    expect([pts[0].lat, pts[0].lng]).toEqual(latLngAt(hamburg, 1.2));
  });

  it("projects right after a 10 minute hole without backfill", () => {
    const rows = [row(300), row(600), row(1200), row(1500)];
    expect(rowsToPoints(rows, START, hamburg).map((p) => p.km)).toEqual([1, 2, 4, 5].map((k) => expect.closeTo(k, 1)));
  });

  it("projects right when the rows begin in the middle of the race", () => {
    const rows = [row(3000), row(3010), row(3300)];
    expect(rowsToPoints(rows, START, hamburg).map((p) => p.km)).toEqual([10, 10.033, 11].map((k) => expect.closeTo(k, 1)));
  });

  it("drops rows without position and km", () => {
    expect(rowsToPoints([row(10, { lat: null, lng: null }), row(20)], START, hamburg).map((p) => p.t)).toEqual([20]);
  });

  it("follows one source: the one with the newest row", () => {
    const pts = rowsToPoints([row(10, { source: "replay" }), row(20), row(30, { source: "replay" }), row(40)], START, hamburg);
    expect(pts.map((p) => p.t)).toEqual([20, 40]);
  });

  it("reads numbers that arrive as text (numeric columns)", () => {
    const pts = rowsToPoints([{ ...row(300), km: "1.5" as unknown as number, hr: "151" as unknown as number }], START, hamburg);
    expect(pts[0]).toMatchObject({ km: 1.5, hr: 151 });
  });
});

describe("liveTime", () => {
  it("runs LIVE_DELAY_S behind the clock, never below 0, and stops at the finish", () => {
    expect(liveTime(START + 100_000, START, null)).toBe(100 - LIVE_DELAY_S);
    expect(liveTime(START + 5_000, START, null)).toBe(0);
    expect(liveTime(START + 9_000_000, START, START + 8_000_000)).toBe(8000);
  });
});

describe("showsLive", () => {
  const base = { started: true, finished: false, hasRows: false, rowsLoaded: true, anchors: false };
  it("live from the start until the finish, with or without telemetry", () => {
    expect(showsLive({ ...base, started: false })).toBe(false);
    expect(showsLive(base)).toBe(true);
  });
  it("after the finish stays on the race while rows or checkpoints carry it, never flips to the demo of another race", () => {
    expect(showsLive({ ...base, finished: true, hasRows: true })).toBe(true);
    expect(showsLive({ ...base, finished: true, anchors: true })).toBe(true);
    expect(showsLive({ ...base, finished: true, rowsLoaded: false })).toBe(true);
  });
  it("an old race without any data shows the recording again", () => {
    expect(showsLive({ ...base, finished: true })).toBe(false);
  });
});

/** Hamburg replay as live rows: each point becomes known latency seconds after it was recorded. */
const points: ReplaySample[] = replay.t.map((t, i) => ({ t, km: replay.km[i], lat: replay.lat[i], lng: replay.lng[i], hr: replay.hr[i], cad: replay.cad[i], alt: replay.alt[i] }));

/**
 * Plays wall time from a to b in steps of 1 s, hands the points known at that moment to the live source and samples it
 * at the shown time. known(wall) decides which points have arrived.
 */
function play(a: number, b: number, known: (wall: number) => ReplaySample[]): Sample[] {
  const live = createLiveSource(opts);
  const out: Sample[] = [];
  let count = -1;
  for (let wall = a; wall <= b; wall++) {
    const t = Math.max(0, wall - LIVE_DELAY_S);
    const k = known(wall);
    if (k.length !== count) {
      count = k.length;
      live.setPoints(k, t);
    }
    out.push(live.sampleAt(t));
  }
  return out;
}

/** km never goes back, and never moves faster than factor times the runner (km per s of the recording, with a floor). */
function expectSmooth(samples: Sample[]) {
  for (let i = 1; i < samples.length; i++) {
    const dkm = samples[i].km - samples[i - 1].km;
    expect(dkm, `at t=${samples[i].t}`).toBeGreaterThanOrEqual(-1e-9);
    // 1.5 times a fast 2:30 min/km is 10 m/s.
    expect(dkm / (samples[i].t - samples[i - 1].t || 1), `at t=${samples[i].t}`).toBeLessThanOrEqual(0.01);
  }
}

describe("createLiveSource", () => {
  it("steady arrival within the delay: the same as the mixed source on all points, with real pulse", () => {
    const latency = 10;
    const out = play(3000, 3600, (wall) => points.filter((p) => p.t <= wall - latency));
    const all = mixedSource(points, opts);
    for (const s of out) expect(s.km).toBeCloseTo(all.sampleAt(s.t).km, 6);
    expect(out.every((s) => s.hr != null && s.quality === "measured")).toBe(true);
  });

  it("outage, then the next point late: no step back, estimated in between", () => {
    const out = play(3000, 3600, (wall) => points.filter((p) => p.t <= wall - 10 && !(p.t > 3100 && p.t < 3250)));
    expectSmooth(out);
    expect(out.some((s) => s.quality === "estimated")).toBe(true);
  });

  it("outage, then the whole gap at once (phone back online): no step back, no jump ahead", () => {
    // Nothing arrives between wall 3100 and 3300, then every point up to wall 3290 at once.
    const out = play(3000, 3700, (wall) => points.filter((p) => (wall < 3100 + 10 || wall >= 3300 ? p.t <= wall - 10 : p.t <= 3100)));
    expectSmooth(out);
    expect(out.at(-1)!.km).toBeCloseTo(mixedSource(points, opts).sampleAt(out.at(-1)!.t).km, 3);
  });

  it("the first points after an empty start show the measured km at once, without fading in", () => {
    const live = createLiveSource(opts);
    live.setPoints([], 3600);
    live.setPoints(points.filter((p) => p.t <= 3590), 3570);
    expect(live.sampleAt(3570).km).toBeCloseTo(mixedSource(points, opts).sampleAt(3570).km, 6);
  });

  it("behind the newest point keeps its pulse, cadence and altitude while measured, not once estimated", () => {
    const live = createLiveSource(opts);
    const known = points.filter((p) => p.t <= 3600);
    const last = known.at(-1)!;
    live.setPoints(known, 3600);
    const s = live.sampleAt(last.t + 20);
    expect(s.quality).toBe("measured");
    expect(s).toMatchObject({ hr: last.hr, cad: last.cad, alt: last.alt });
    const later = live.sampleAt(last.t + 200);
    expect(later.quality).toBe("estimated");
    expect(later).toMatchObject({ hr: null, cad: null, alt: null });
  });

  it("without any telemetry runs on the estimate from the target time", () => {
    const live = createLiveSource(opts);
    live.setPoints([], 0);
    const s = live.sampleAt(1260);
    expect(s.quality).toBe("estimated");
    expect(s.km).toBeCloseTo((1260 / 12600) * hamburg.km.at(-1)!, 1);
  });
});

/* ---------- loading ---------- */

function fakeClient(rows: TelemetryRow[], failFirst = 0) {
  let failures = failFirst;
  const ranges: [number, number][] = [];
  const handlers: { event: string; filter?: string; fn: (p: unknown) => void }[] = [];
  let status: ((s: string) => void) | undefined;
  let removed = false;
  const client = {
    from() {
      let range: [number, number] = [0, 999];
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        range(a: number, b: number) {
          range = [a, b];
          ranges.push(range);
          return chain;
        },
        then(resolve: (r: { data: unknown; error: unknown }) => void) {
          if (failures > 0) {
            failures--;
            return resolve({ data: null, error: { message: "timeout" } });
          }
          resolve({ data: rows.slice(range[0], range[1] + 1), error: null });
        },
      };
      return chain;
    },
    channel() {
      const ch = {
        on(_t: string, o: { event: string; filter?: string }, fn: (p: unknown) => void) {
          handlers.push({ event: o.event, filter: o.filter, fn });
          return ch;
        },
        subscribe(cb: (s: string) => void) {
          status = cb;
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      removed = true;
      return Promise.resolve("ok");
    },
  };
  return { client: client as unknown as SupabaseClient, ranges, handlers, status: (s: string) => status!(s), removed: () => removed };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("watchTelemetry", () => {
  it("loads all rows in pages of 1000 once subscribed, then adds inserts without doubles", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => row(i * 5));
    const fake = fakeClient(rows);
    const seen: TelemetryRow[][] = [];
    const stop = watchTelemetry(fake.client, "hamburg-2026", (r) => seen.push(r));
    expect(fake.handlers).toEqual([{ event: "INSERT", filter: "race_slug=eq.hamburg-2026", fn: expect.any(Function) }]);
    fake.status("SUBSCRIBED");
    await flush();
    expect(fake.ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
    expect(seen.at(-1)).toHaveLength(2500);
    fake.handlers[0].fn({ new: row(12500) });
    fake.handlers[0].fn({ new: row(12500) });
    expect(seen.at(-1)).toHaveLength(2501);
    stop();
    expect(fake.removed()).toBe(true);
  });

  it("loads the history again after a failed page instead of living on inserts only", async () => {
    vi.useFakeTimers();
    try {
      const fake = fakeClient(Array.from({ length: 1500 }, (_, i) => row(i * 5)), 2);
      const seen: TelemetryRow[][] = [];
      const stop = watchTelemetry(fake.client, "hamburg-2026", (r) => seen.push(r));
      fake.status("SUBSCRIBED");
      await vi.advanceTimersByTimeAsync(0);
      expect(seen).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(seen.at(-1)).toHaveLength(1500);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
