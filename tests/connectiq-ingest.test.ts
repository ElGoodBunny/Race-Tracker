// Watch as a live source (docs/tasks/073-claude-connectiq-datenfeld.md): body of the data field, value checks, privacy
// filter shared with the phone.
import { describe, expect, it } from "vitest";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import { MIN_QUALITY, batchStats, fromWatch, toWatchRows } from "../supabase/functions/_shared/connectiq";
import { MAX_BATCH, keepPublic, type RaceTimes } from "../supabase/functions/_shared/phone";
import { ROUTES } from "../supabase/functions/phone/routes";

const barcelona = barcelonaJson.course as unknown as CourseData;
const route = ROUTES["barcelona-2027"];
const START = Date.parse("2027-03-14T08:30:00Z");
const race: RaceTimes = { planned_start: "2027-03-14T08:30:00Z", actual_start: "2027-03-14T08:31:00Z", finished_at: null };

/** fromWatch for bodies that must parse. */
const parse = (body: unknown) => {
  const r = fromWatch(body);
  if (!Array.isArray(r)) throw new Error(`no points: ${r}`);
  return r;
};
/** A point as the data field sends it (watch/source/LiveField.mc). */
const point = (tSec: number, lat: number, lng: number, over: Record<string, unknown> = {}) => ({ t: tSec, lat, lng, q: 4, hr: 150, cad: 172, alt: 12.5, ...over });

describe("fromWatch", () => {
  it("reads a point with all fields", () => {
    const [p] = parse({ points: [point(1_800_000_000, 41.38, 2.17)] });
    expect(p).toEqual({ atMs: 1_800_000_000_000, lat: 41.38, lng: 2.17, altitude: 12.5, accuracy: 0, hr: 150, cadence: 172 });
  });

  it("drops broken points one by one, not the batch", () => {
    const got = fromWatch({
      points: [point(1_800_000_000, 41.38, 2.17), { t: 1_800_000_005 }, point(1_800_000_010, 95, 2.17), null, "x", point(Number.NaN, 41.38, 2.17), point(1_800_000_015, 41.38, 2.17)],
    });
    expect(Array.isArray(got) && got.map((p) => p.atMs)).toEqual([1_800_000_000_000, 1_800_000_015_000]);
  });

  it("turns values outside the table checks into null", () => {
    const [p] = parse({ points: [point(1_800_000_000, 41.38, 2.17, { hr: 0, cad: 400, alt: 1e9 })] });
    expect([p.hr, p.cadence, p.altitude]).toEqual([null, null, null]);
    const [q] = parse({ points: [point(1_800_000_000, 41.38, 2.17, { hr: null, cad: undefined })] });
    expect([q.hr, q.cadence]).toEqual([null, null]);
  });

  it("counts a fix as accurate only from usable quality on", () => {
    const got = fromWatch({ points: [0, 1, 2, 3, 4].map((q) => point(1_800_000_000 + q, 41.38, 2.17, { q })) });
    expect(Array.isArray(got) && got.map((p) => p.accuracy != null)).toEqual([0, 1, 2, 3, 4].map((q) => q >= MIN_QUALITY));
  });

  it("treats a point without GPS quality as inaccurate, so the privacy filter drops it", () => {
    const { q: _q, ...noQuality } = point(1_800_000_000, 41.38, 2.17);
    expect(parse({ points: [noQuality] })[0].accuracy).toBeNull();
  });

  it("drops points without a positive time and keeps huge altitudes out", () => {
    expect(parse({ points: [point(0, 41.38, 2.17), point(-5, 41.38, 2.17)] })).toEqual([]);
    expect(parse({ points: [point(1_800_000_000, 41.38, 2.17, { alt: 1e5 })] })[0].altitude).toBeNull();
  });

  it("rounds heart rate and cadence and ignores numbers sent as text", () => {
    const [p] = parse({ points: [point(1_800_000_000, 41.38, 2.17, { hr: 150.6, cad: "172" })] });
    expect([p.hr, p.cadence]).toEqual([151, null]);
  });

  it("refuses bodies without points and too large batches", () => {
    expect(fromWatch(null)).toBeNull();
    expect(fromWatch({ locations: [] })).toBeNull();
    expect(fromWatch({ points: [] })).toEqual([]);
    expect(parse({ points: Array.from({ length: MAX_BATCH }, (_, i) => point(1_800_000_000 + i, 41.38, 2.17)) })).toHaveLength(MAX_BATCH);
    expect(fromWatch({ points: Array.from({ length: MAX_BATCH + 1 }, (_, i) => point(1_800_000_000 + i, 41.38, 2.17)) })).toBe("too many");
  });
});

describe("watch points through the phone's privacy filter", () => {
  const at = (km: number) => latLngAt(barcelona, km);
  const tSec = (offsetS: number) => (START + 60_000 + offsetS * 1000) / 1000;

  it("keeps a point on the course inside the window, drops one before the start and one with a poor fix", () => {
    const [lat, lng] = at(5);
    const pts = parse({ points: [point(tSec(600), lat, lng), point(tSec(-600), lat, lng), point(tSec(605), lat, lng, { q: 2 })] });
    const kept = keepPublic(pts, race, route, START + 3600_000);
    expect(kept.map((p) => p.atMs)).toEqual([START + 60_000 + 600_000]);
  });

  it("drops a training run far from any course", () => {
    const pts = parse({ points: [point(tSec(600), 60.0, 10.0)] });
    expect(keepPublic(pts, race, route, START + 3600_000)).toEqual([]);
  });
});

describe("toWatchRows and batchStats", () => {
  it("writes rows with source connectiq, UTC time, heart rate and no km", () => {
    const pts = parse({ points: [point(1_800_000_000, 41.38, 2.17)] });
    expect(toWatchRows(pts, "barcelona-2027")).toEqual([
      { race_slug: "barcelona-2027", source: "connectiq", recorded_at: "2027-01-15T08:00:00.000Z", lat: 41.38, lng: 2.17, altitude: 12.5, hr: 150, cadence: 172, km: null },
    ]);
  });

  it("logs only counts, the age of the newest point and the middle cadence", () => {
    const pts = parse({ points: [point(100, 1, 1), point(110, 1, 1, { hr: null, q: 1, cad: null }), point(105, 1, 1, { cad: 0 }), point(108, 1, 1, { cad: 176 })] });
    const s = batchStats(pts, 115_000);
    expect(s).toEqual({ n: 4, ageS: 5, hr: 3, fix: 3, cad: 172 });
    expect(JSON.stringify(s)).not.toMatch(/\d+\.\d{3,}/);
    expect(batchStats([], 0)).toMatchObject({ ageS: null, cad: null });
  });
});
