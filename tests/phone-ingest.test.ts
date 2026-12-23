// Phone as a live source (docs/tasks/072-claude-handy-quelle.md): Overland body, privacy filter, thinning, course copy.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import barcelonaJson from "../src/content/races/barcelona-2027.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import {
  MAX_BATCH,
  MAX_RACE_MS,
  distanceToRoute,
  fromOverland,
  keepPublic,
  parseTimestamp,
  raceWindow,
  thin,
  toRows,
  type PhonePoint,
  type RaceTimes,
} from "../supabase/functions/_shared/phone";
import { ROUTES } from "../supabase/functions/phone/routes";

const barcelona = barcelonaJson.course as unknown as CourseData;
const route = ROUTES["barcelona-2027"];

/** A feature as Overland sends it, fields as in the example on overland.p3k.app/api ("Request"). */
const feature = (lng: number, lat: number, timestamp: string, over: Record<string, unknown> = {}) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: {
    timestamp,
    altitude: 0,
    speed: 4,
    horizontal_accuracy: 30,
    vertical_accuracy: -1,
    motion: ["driving", "stationary"],
    pauses: false,
    activity: "other_navigation",
    desired_accuracy: 100,
    deferred: 1000,
    significant_change: "disabled",
    locations_in_payload: 1,
    battery_state: "charging",
    battery_level: 0.89,
    device_id: "",
    wifi: "",
    ...over,
  },
});

describe("parseTimestamp", () => {
  it("reads the offset without a colon as Overland writes it", () => {
    expect(parseTimestamp("2015-10-01T08:00:00-0700")).toBe(Date.parse("2015-10-01T15:00:00Z"));
    expect(parseTimestamp("2027-03-14T08:30:05+0100")).toBe(Date.parse("2027-03-14T07:30:05Z"));
  });

  it("reads offsets with a colon, Z and fractions of a second", () => {
    expect(parseTimestamp("2027-03-14T08:30:05+01:00")).toBe(Date.parse("2027-03-14T07:30:05Z"));
    expect(parseTimestamp("2027-03-14T07:30:05.250Z")).toBe(Date.parse("2027-03-14T07:30:05.250Z"));
  });

  it("without an offset or with a wrong date the time is unknown", () => {
    for (const s of ["2027-03-14T08:30:05", "2027-02-30T08:00:00Z", "2027-03-14T25:00:00Z", "gestern", 1700000000, null]) expect(parseTimestamp(s)).toBeNull();
  });
});

describe("fromOverland", () => {
  it("reads the example of the documentation: [lng, lat], time in UTC, altitude and accuracy", () => {
    const pts = fromOverland({ locations: [feature(-122.030581, 37.3318, "2015-10-01T08:00:00-0700")] });
    expect(pts).toEqual([{ atMs: Date.parse("2015-10-01T15:00:00Z"), lat: 37.3318, lng: -122.030581, altitude: 0, accuracy: 30 }]);
  });

  it("leaves out broken features one by one, not the batch", () => {
    const pts = fromOverland({
      locations: [
        feature(2.17, 41.39, "2027-03-14T08:30:00+0100"),
        { type: "Feature" },
        feature(2.17, 141.39, "2027-03-14T08:30:05+0100"),
        feature(Number.NaN, 41.39, "2027-03-14T08:30:10+0100"),
        feature(2.17, 41.39, "2027-03-14T08:30:15"),
        null,
        feature(2.18, 41.4, "2027-03-14T08:30:20+0100", { altitude: "hoch", horizontal_accuracy: null }),
      ],
    }) as PhonePoint[];
    expect(pts.map((p) => p.lng)).toEqual([2.17, 2.18]);
    expect(pts[1]).toMatchObject({ altitude: null, accuracy: null });
  });

  it("adds current only when its time is not in the batch", () => {
    const a = feature(2.17, 41.39, "2027-03-14T08:30:00+0100");
    expect(fromOverland({ locations: [a], current: a })).toHaveLength(1);
    expect(fromOverland({ locations: [a], current: feature(2.18, 41.4, "2027-03-14T08:40:00+0100") })).toHaveLength(2);
  });

  it("answers too many above MAX_BATCH and null without locations", () => {
    const a = feature(2.17, 41.39, "2027-03-14T08:30:00+0100");
    expect(fromOverland({ locations: Array(MAX_BATCH).fill(a) })).toHaveLength(MAX_BATCH);
    expect(fromOverland({ locations: Array(MAX_BATCH + 1).fill(a) })).toBe("too many");
    expect(fromOverland({})).toBeNull();
    expect(fromOverland(null)).toBeNull();
  });
});

describe("keepPublic", () => {
  const START = Date.parse("2027-03-14T07:31:12Z");
  const PLANNED = "2027-03-14T07:30:00Z";
  const race: RaceTimes = { planned_start: PLANNED, actual_start: new Date(START).toISOString(), finished_at: null };
  const at = (km: number, t: number, over: Partial<PhonePoint> = {}): PhonePoint => {
    const [lat, lng] = latLngAt(barcelona, km);
    return { atMs: START + t * 1000, lat, lng, altitude: 12, accuracy: 8, ...over };
  };
  const now = START + 3600_000;
  const keeps = (p: PhonePoint, r: RaceTimes = race, n = now) => keepPublic([p], r, route, n).length === 1;

  it("keeps a point on the course inside the window", () => {
    expect(keeps(at(10, 2400))).toBe(true);
  });

  it("drops points before the pressed start and after the finish", () => {
    expect(keeps(at(0, -1))).toBe(false);
    expect(keeps(at(0, 0))).toBe(true);
    const done = { ...race, finished_at: new Date(START + 3 * 3600_000).toISOString() };
    expect(keeps(at(42, 3 * 3600), done, START + 4 * 3600_000)).toBe(true);
    expect(keeps(at(42, 3 * 3600 + 1), done, START + 4 * 3600_000)).toBe(false);
  });

  it("with a pressed start but no finish closes MAX_RACE_MS after the start", () => {
    const later = START + 9 * 3600_000;
    expect(MAX_RACE_MS).toBe(7 * 3600_000);
    expect(keeps(at(42, 7 * 3600), race, later)).toBe(true);
    expect(keeps(at(42, 8 * 3600), race, later)).toBe(false);
  });

  it("without a pressed start from 10 min before the planned start to MAX_RACE_MS after it", () => {
    const planned = { ...race, actual_start: null };
    const p = Date.parse(PLANNED);
    const near = (min: number, r: RaceTimes = planned) => keeps({ ...at(0, 0), atMs: p + min * 60_000 }, r, p + 48 * 3600_000);
    expect([near(-11), near(-10), near(0), near(11), near(120), near(7 * 60)]).toEqual([false, true, true, true, true, true]);
    expect([near(7 * 60 + 1), near(24 * 60), near(-24 * 60)]).toEqual([false, false, false]);
    // A finish closes it earlier, also without a start.
    const done = { ...planned, finished_at: new Date(p + 200 * 60_000).toISOString() };
    expect([near(200, done), near(201, done)]).toEqual([true, false]);
  });

  it("without any start or without a course nothing stays", () => {
    expect(keeps(at(10, 2400), { planned_start: null, actual_start: null, finished_at: null })).toBe(false);
    expect(keepPublic([at(10, 2400)], race, null, now)).toEqual([]);
    expect(raceWindow({ planned_start: null, actual_start: null, finished_at: null })).toBeNull();
  });

  it("drops points more than 300 m off the course", () => {
    // A straight east-west course of about 830 m, a point beside its middle.
    const line = [[41.39, 2.17], [41.39, 2.18]] as const;
    const beside = (m: number): PhonePoint => ({ ...at(10, 2400), lat: 41.39 + m / 111_195, lng: 2.175 });
    expect(distanceToRoute(41.39 + 299 / 111_195, 2.175, line)).toBeCloseTo(299, 0);
    expect(keepPublic([beside(299)], race, line, now)).toHaveLength(1);
    expect(keepPublic([beside(301)], race, line, now)).toHaveLength(0);
    // Past the end of the course counts the distance to its end.
    expect(distanceToRoute(41.39, 2.18 + 0.001, line)).toBeCloseTo(83.5, 0);
    // Dima's home, far from the Barcelona course.
    expect(keeps({ ...at(10, 2400), lat: 53.55, lng: 9.99 })).toBe(false);
  });

  it("drops points more than 60 s in the future", () => {
    expect(keeps(at(10, 3660), race, now)).toBe(true);
    expect(keeps(at(10, 3661), race, now)).toBe(false);
  });

  it("drops points less accurate than 100 m and points without accuracy", () => {
    expect(keeps(at(10, 2400, { accuracy: 100 }))).toBe(true);
    expect(keeps(at(10, 2400, { accuracy: 101 }))).toBe(false);
    expect(keeps(at(10, 2400, { accuracy: null }))).toBe(false);
  });

  it("drops invalid fixes: iOS marks them with a negative accuracy", () => {
    expect(keeps(at(10, 2400, { accuracy: 0 }))).toBe(true);
    expect(keeps(at(10, 2400, { accuracy: -1 }))).toBe(false);
  });
});

describe("thin and toRows", () => {
  const p = (s: number): PhonePoint => ({ atMs: 1_000_000 + s * 1000, lat: 41.39, lng: 2.17, altitude: null, accuracy: 5 });

  it("keeps at most one point per 3 s, sorted, also against stored points and resends", () => {
    expect(thin([p(4), p(0), p(1), p(3), p(5), p(9)], []).map((x) => (x.atMs - 1_000_000) / 1000)).toEqual([0, 3, 9]);
    expect(thin([p(0), p(3), p(6)], [p(1).atMs]).map((x) => (x.atMs - 1_000_000) / 1000)).toEqual([6]);
    expect(thin([p(0)], [p(0).atMs])).toEqual([]);
  });

  it("rows for telemetry: source phone, UTC, no km", () => {
    expect(toRows([{ ...p(0), altitude: 12 }], "barcelona-2027")).toEqual([
      { race_slug: "barcelona-2027", source: "phone", recorded_at: new Date(1_000_000).toISOString(), lat: 41.39, lng: 2.17, altitude: 12, km: null },
    ]);
  });
});

describe("course copy in the function", () => {
  it("has the route of every race file, unchanged", () => {
    const files = readdirSync("src/content/races").filter((f) => f.endsWith(".json"));
    const races = files.map((f) => JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")) as { slug: string; course: { route: unknown } });
    expect(Object.keys(ROUTES).sort()).toEqual(races.map((r) => r.slug).sort());
    for (const r of races) expect(ROUTES[r.slug], r.slug).toEqual(r.course.route);
  });
});
