// Live telemetry on the race page (docs/tasks/048-claude-live-client.md): rows to points, the live source, loading.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import replay from "../public/data/hamburg-2026/replay.json";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import hamburgJson from "../src/content/races/hamburg-2026.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import type { ReplaySample } from "../src/lib/replay";
import { mixedSource, type Sample } from "../src/lib/live/source";
import { createStats } from "../src/lib/live/stats";
import { LIVE_DELAY_S, LIVE_STALE_S, createLiveSource, liveTime, pickNewest, rowsToPoints, showsLive, statsPoints, type TelemetryRow } from "../src/lib/live/telemetry";
import { snapshotFromRows, telemetryStatus } from "../src/lib/live/telemetry-status";
import { watchTelemetry } from "../src/lib/live/watch";
import { fakePage } from "./fixtures/page";

const hamburg = hamburgJson.course as unknown as CourseData;
const START = Date.parse("2026-04-26T07:30:00Z");
const iso = (t: number) => new Date(START + t * 1000).toISOString();
const row = (t: number, over: Partial<TelemetryRow> = {}): TelemetryRow => {
  const [lat, lng] = latLngAt(hamburg, t / 300);
  return { recorded_at: iso(t), source: "livetrack", km: null, lat, lng, hr: 150, cadence: 170, altitude: 12, distance_m: null, ...over };
};
const opts = { staleS: 30, course: hamburg, targetSec: 12600 };

const barcelona = barcelonaJson.course as unknown as CourseData;
/** A position from the phone, without a course km. */
const phoneAt = (t: number, [lat, lng]: readonly [number, number]) => row(t, { source: "phone", lat, lng, hr: null, cadence: null });
/** This many metres behind the start line, on the line of the first stretch. */
function behindStart(back: number): [number, number] {
  const [[lat, lng], [lat1, lng1]] = barcelona.route;
  const kx = Math.cos((lat * Math.PI) / 180);
  const f = back / 111320 / Math.hypot((lng1 - lng) * kx, lat1 - lat);
  return [lat - (lat1 - lat) * f, lng - (lng1 - lng) * f];
}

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

  it("waiting in the start block behind the line is km 0, not km 19 where the course comes past again", () => {
    for (const back of [150, 250, 300]) {
      const rows = [...[5, 10, 400].map((t) => phoneAt(t, behindStart(back))), ...[600, 605].map((t) => phoneAt(t, latLngAt(barcelona, (t - 590) / 320)))];
      const km = rowsToPoints(rows, START, barcelona).map((p) => p.km);
      expect(km.slice(0, 3), `${back} m`).toEqual([0, 0, 0]);
      expect(km.slice(3), `${back} m`).toEqual([10 / 320, 15 / 320].map((k) => expect.closeTo(k, 2)));
      expect(statsPoints(rows, START, barcelona).map((p) => p.km), `${back} m`).toEqual(km);
    }
  });

  it("start pressed minutes after the mat: the first point is where the runner is, not at the line", () => {
    for (const late of [180, 300, 600]) {
      const rows = [5, 10, 15].map((t) => phoneAt(t, latLngAt(barcelona, (t + late) / 320)));
      expect(rowsToPoints(rows, START, barcelona).map((p) => p.km), `${late} s`).toEqual([5, 10, 15].map((t) => expect.closeTo((t + late) / 320, 2)));
    }
  });

  it("the phone sends for the first time in the middle of the race", () => {
    for (const t of [600, 3000, 9000]) {
      const rows = [t, t + 5].map((x) => phoneAt(x, latLngAt(barcelona, x / 320)));
      expect(rowsToPoints(rows, START, barcelona).map((p) => p.km), `${t} s`).toEqual([t, t + 5].map((x) => expect.closeTo(x / 320, 2)));
    }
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
  /** One per channel. */
  const statuses: ((s: string) => void)[] = [];
  let removed = false;
  let channels = 0;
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
      channels++;
      const ch = {
        on(_t: string, o: { event: string; filter?: string }, fn: (p: unknown) => void) {
          handlers.push({ event: o.event, filter: o.filter, fn });
          return ch;
        },
        subscribe(cb: (s: string) => void) {
          statuses.push(cb);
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
  return { client: client as unknown as SupabaseClient, ranges, handlers, statuses, status: (s: string) => statuses.at(-1)!(s), removed: () => removed, channels: () => channels };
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

describe("watchTelemetry: closed channel, tab and network back", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const open = (rows: TelemetryRow[], failFirst = 0) => {
    const fake = fakeClient(rows, failFirst);
    const seen: TelemetryRow[][] = [];
    return { fake, seen, stop: watchTelemetry(fake.client, "hamburg-2026", (r) => seen.push(r)) };
  };

  it("opens a new channel after the server closed the old one, and loads what was missed", async () => {
    const rows = [row(0), row(5)];
    const { fake, seen, stop } = open(rows);
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CLOSED");
    rows.push(row(10));
    await wait(9999);
    expect(fake.channels()).toBe(1);
    await wait(1);
    expect(fake.channels()).toBe(2);
    fake.status("SUBSCRIBED");
    await wait(0);
    expect(seen.at(-1)).toHaveLength(3);
    // Closed again and stopped while waiting: no third channel.
    fake.status("CLOSED");
    stop();
    await wait(60_000);
    expect(fake.channels()).toBe(2);
  });

  it("keeps the channel after CHANNEL_ERROR and TIMED_OUT, supabase-js joins it again by itself", async () => {
    const { fake } = open([row(0)]);
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CHANNEL_ERROR");
    fake.status("TIMED_OUT");
    await wait(60_000);
    expect(fake.channels()).toBe(1);
  });

  it("a closed channel has nothing more to say: its late TIMED_OUT stops neither the next channel nor its loading", async () => {
    const page = fakePage();
    const rows = [row(0)];
    const { fake, seen } = open(rows);
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.statuses[0]("CLOSED");
    fake.statuses[0]("TIMED_OUT");
    await wait(10_000);
    expect(fake.channels()).toBe(2);
    fake.statuses[1]("SUBSCRIBED");
    await wait(0);
    fake.statuses[0]("TIMED_OUT");
    rows.push(row(5));
    page.show();
    await wait(0);
    expect(seen.at(-1)).toHaveLength(2);
  });

  it("a failed load waits for the channel when that is gone too", async () => {
    const { fake, seen } = open([row(0)], 1);
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CHANNEL_ERROR");
    await wait(60_000);
    expect(fake.ranges).toHaveLength(1);
    fake.status("SUBSCRIBED");
    await wait(0);
    expect(seen.at(-1)).toHaveLength(1);
  });

  it("loads once when the tab is visible again and the device online again, not without a channel and not after stop", async () => {
    const page = fakePage();
    const rows = [row(0)];
    const { fake, seen, stop } = open(rows);
    page.show();
    await wait(0);
    expect(fake.ranges).toHaveLength(0);
    fake.status("SUBSCRIBED");
    await wait(60_000);
    expect(fake.ranges).toHaveLength(1);
    rows.push(row(5));
    page.show();
    page.online();
    await wait(0);
    expect(fake.ranges).toHaveLength(2);
    expect(seen.at(-1)).toHaveLength(2);
    // The next SUBSCRIBED loads anyway.
    fake.status("CHANNEL_ERROR");
    await wait(60_000);
    page.online();
    await wait(0);
    expect(fake.ranges).toHaveLength(2);
    stop();
    await wait(60_000);
    page.show();
    await wait(0);
    expect(fake.ranges).toHaveLength(2);
  });
});

/* ---------- several sources (docs/tasks/072-claude-handy-quelle.md) ---------- */

describe("choice of the source", () => {
  const FRESH_S = LIVE_DELAY_S + LIVE_STALE_S;
  const NOW = START + 3600_000;
  const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
  const r = (source: string, s: number) => ({ recorded_at: ago(s), source });

  it("livetrack before connectiq before phone before replay while they are fresh", () => {
    expect(pickNewest([r("replay", 1), r("phone", 2), r("connectiq", 3), r("livetrack", 20)], NOW)).toEqual(r("livetrack", 20));
    expect(pickNewest([r("replay", 1), r("phone", 2), r("connectiq", 30)], NOW)?.source).toBe("connectiq");
    expect(pickNewest([r("replay", 1), r("phone", 50)], NOW)?.source).toBe("phone");
  });

  it("a source counts while its newest row is at most LIVE_DELAY_S + LIVE_STALE_S old, then the next fresh one", () => {
    expect(pickNewest([r("livetrack", FRESH_S), r("phone", 2)], NOW)?.source).toBe("livetrack");
    expect(pickNewest([r("livetrack", FRESH_S + 1), r("phone", 2)], NOW)?.source).toBe("phone");
  });

  it("nothing fresh: the newest row as before", () => {
    expect(pickNewest([r("livetrack", 600), r("phone", 300), r("replay", 900)], NOW)).toEqual(r("phone", 300));
    expect(pickNewest([], NOW)).toBeNull();
  });

  it("rowsToPoints follows the chosen source, not the newest row", () => {
    const rows = [row(3570), row(3580, { source: "phone" }), row(3560), row(3590, { source: "phone" })];
    expect(rowsToPoints(rows, START, hamburg, START + 3600_000).map((p) => p.t)).toEqual([3560, 3570]);
    expect(rowsToPoints(rows, START, hamburg, START + 3700_000).map((p) => p.t)).toEqual([3580, 3590]);
  });

  it("the status in the settings names the same source as the view", () => {
    const rows = [r("livetrack", 20), r("phone", 2)];
    const s = telemetryStatus(snapshotFromRows(rows, NOW), NOW);
    expect(s).toMatchObject({ state: "arriving", source: "livetrack", ageS: 20 });
    expect(telemetryStatus(snapshotFromRows([r("livetrack", FRESH_S + 1), r("phone", 2)], NOW), NOW)).toMatchObject({ source: "phone", ageS: 2 });
  });

  it("LiveTrack and phone, LiveTrack gone for a while, then back: phone in between, LiveTrack again, never a step back", () => {
    // The phone runs 40 m ahead of the watch, switching without fading would step back by that much.
    const lt = (t: number) => row(t);
    const ph = (t: number) => {
      const [lat, lng] = latLngAt(hamburg, t / 300 + 0.04);
      return row(t, { source: "phone", lat, lng });
    };
    const rows: TelemetryRow[] = [];
    for (let t = 2700; t <= 3900; t += 5) {
      if (t % 10 === 0 && (t < 3100 || t > 3300)) rows.push(lt(t));
      rows.push(ph(t));
    }
    const latency = 10;
    const live = createLiveSource({ ...opts, staleS: LIVE_STALE_S });
    const out: Sample[] = [];
    const chosen = new Map<number, string>();
    let count = -1;
    for (let wall = 3000; wall <= 3700; wall++) {
      const known = rows.filter((x) => (Date.parse(x.recorded_at) - START) / 1000 <= wall - latency);
      const now = START + wall * 1000;
      const t = liveTime(now, START, null);
      if (known.length !== count) {
        count = known.length;
        live.setPoints(rowsToPoints(known, START, hamburg, now), t);
      }
      chosen.set(wall, pickNewest(known, now)!.source);
      out.push(live.sampleAt(t));
    }
    expect([chosen.get(3050), chosen.get(3250), chosen.get(3600)]).toEqual(["livetrack", "phone", "livetrack"]);
    expectSmooth(out);
  });
});

describe("statsPoints: the statistics keep the whole race when the source changes (074)", () => {
  const every = (from: number, to: number, step: number, over: Partial<TelemetryRow> = {}) => {
    const out: TelemetryRow[] = [];
    for (let t = from; t <= to; t += step) out.push(row(t, over));
    return out;
  };
  const watch = (from: number, to: number, hr = 150) => every(from, to, 10, { source: "connectiq", hr });
  const phone = (from: number, to: number) => every(from, to, 10, { source: "phone", hr: null, cadence: null });
  const points = (rows: TelemetryRow[], now: number) => statsPoints(rows, START, hamburg, START + now * 1000);

  it("page loaded an hour after the finish: the phone ran on, the pulse of the watch is still there", () => {
    const rows = [...watch(0, 3600), ...phone(5, 3705)];
    expect(pickNewest(rows, START + 7200_000)?.source).toBe("phone");
    expect(createStats(points(rows, 7200)).hr(3700)).toEqual({ avg: 150, max: 150 });
  });

  it("watch gone in the middle of the race: pulse before the gap stays, the phone fills the km", () => {
    const rows = [...watch(0, 1500, 160), ...phone(5, 2995)];
    const stats = createStats(points(rows, 3000));
    expect(stats.hr(2900)).toEqual({ avg: 160, max: 160 });
    expect(stats.splits(2900)).toHaveLength(9);
    for (const s of stats.splits(2900)) expect(Math.abs(s - 300)).toBeLessThan(15);
  });

  it("phone first, watch from km 5 on: the splits before come from the phone", () => {
    // 4 km at 3:45, then one km in 10 min. Without the phone every km before the watch would count 5:00.
    const uneven = phone(5, 1495).map((r, i) => {
      const t = 5 + i * 10;
      const [lat, lng] = latLngAt(hamburg, t <= 900 ? t / 225 : 4 + (t - 900) / 600);
      return { ...r, lat, lng };
    });
    const splits = createStats(points([...uneven, ...phone(1505, 2995), ...watch(1500, 2990)], 3000)).splits(2900);
    expect(splits).toHaveLength(9);
    for (const [i, want] of [225, 225, 225, 225, 600, 300, 300, 300, 300].entries()) expect(Math.abs(splits[i] - want), `km ${i + 1}`).toBeLessThan(20);
  });

  it("the weaker source counts only in gaps longer than LIVE_DELAY_S + LIVE_STALE_S", () => {
    const gap = LIVE_DELAY_S + LIVE_STALE_S;
    const source = (to: number) => points([...watch(0, 1000), ...watch(to, to + 500), ...phone(5, to + 495)], to + 510).filter((p) => p.hr == null).length;
    expect(source(1000 + gap)).toBe(0);
    expect(source(1000 + gap + 10)).toBe(10);
  });

  it("live, the newest watch row is only a little old: the phone does not fill up to now", () => {
    const rows = [...watch(0, 1000), ...phone(5, 1085)];
    expect(points(rows, 1090).every((p) => p.hr === 150)).toBe(true);
    expect(points(rows, 1091).filter((p) => p.hr == null).map((p) => p.t)).toEqual([1005, 1015, 1025, 1035, 1045, 1055, 1065, 1075, 1085]);
  });

  it("one source: the same points as the view", () => {
    const rows = watch(0, 600);
    expect(points(rows, 610)).toEqual(rowsToPoints(rows, START, hamburg, START + 610_000));
  });

  it("a test replay never mixes with the race, neither as a filler nor as the chosen source", () => {
    const replayRows = every(5, 2995, 10, { source: "replay", hr: 99 });
    expect(points([...watch(0, 1500), ...replayRows.filter((r) => Date.parse(r.recorded_at) < START + 1400_000)], 3000).every((p) => p.hr === 150)).toBe(true);
    expect(points([...watch(0, 1500), ...replayRows], 3000).every((p) => p.hr === 99)).toBe(true);
  });

  it("no rows: no points", () => {
    expect(points([], 100)).toEqual([]);
  });
});

describe("phone rows without km on the Barcelona course", () => {
  it("give rising km close to the real ones, also where the course comes close to itself", async () => {
    const { default: bcn } = await import("../src/content/races/barcelona-2027.json");
    const course = bcn.course as unknown as CourseData;
    const total = course.km.at(-1)!;
    const pace = 255; // s per km, 4:15 min/km
    const rows: TelemetryRow[] = [];
    for (let t = 0; t / pace <= total; t += 5) {
      const [lat, lng] = latLngAt(course, t / pace);
      // A few metres of GPS noise, the same every run.
      const j = Math.sin(t * 12.9898) * 0.00006;
      rows.push({ recorded_at: iso(t), source: "phone", km: null, lat: lat + j, lng: lng - j, hr: null, cadence: null, altitude: null, distance_m: null });
    }
    const pts = rowsToPoints(rows, START, course, START);
    expect(pts.length).toBe(rows.length);
    let worst = 0;
    for (const p of pts) worst = Math.max(worst, Math.abs(p.km - p.t / pace));
    for (let i = 1; i < pts.length; i++) expect(pts[i].km).toBeGreaterThanOrEqual(pts[i - 1].km);
    expect(worst).toBeLessThan(0.1);
  });
});
