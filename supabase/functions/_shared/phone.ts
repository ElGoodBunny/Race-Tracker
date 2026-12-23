// Phone as a live source (docs/tasks/072-claude-handy-quelle.md). The Overland app on Dima's iPhone posts batches of
// positions to supabase/functions/phone, which keeps only what may be public and writes it to public.telemetry.
// Lives here so the Edge Function bundles it, tests/phone-ingest.test.ts tests it.
// No imports in this file on purpose: the Edge Function (Deno) imports it as it is.

/** A position from the phone. */
export interface PhonePoint {
  /** Unix ms, UTC */
  atMs: number;
  lat: number;
  lng: number;
  altitude: number | null;
  /** Metres, null when the app sent none. Negative: iOS marks the position as invalid. */
  accuracy: number | null;
}

/** One row of public.telemetry written by the phone. The client projects it onto the course (km stays empty). */
export interface PhoneRow {
  race_slug: string;
  source: "phone";
  recorded_at: string;
  lat: number;
  lng: number;
  altitude: number | null;
  km: null;
}

export interface RaceTimes {
  planned_start: string | null;
  actual_start: string | null;
  finished_at: string | null;
}

/** More features in one request: 413, the app then sends smaller batches ("Locations per Batch"). */
export const MAX_BATCH = 500;
/** Without a pressed start, points count from this long before the planned one. */
export const START_SLACK_MS = 10 * 60_000;
/**
 * Without a finish the window closes this long after the start, the pressed or the planned one. Without it a forgotten
 * finish button would make positions near the course public for days, at the hotel or on a walk through the city.
 */
export const MAX_RACE_MS = 7 * 3600_000;
export const MAX_FUTURE_MS = 60_000;
export const MAX_ACCURACY_M = 100;
export const MAX_OFF_COURSE_M = 300;
/** At most one point in this time per race. */
export const THIN_MS = 3000;

const TS = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|([+-])(\d{2}):?(\d{2}))$/;

/**
 * ISO 8601 with offset to Unix ms. Overland writes the offset without a colon ("2015-10-01T08:00:00-0700"), which
 * Date.parse does not read the same everywhere. Without an offset the time is unknown: null.
 */
export function parseTimestamp(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = TS.exec(s);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
  const ms = m[7] ? Math.round(Number(m[7]) * 1000) : 0;
  const utc = Date.UTC(y, mo - 1, d, h, mi, se, ms);
  if (new Date(utc).getUTCDate() !== d) return null;
  if (m[8] === "Z") return utc;
  const oh = Number(m[10]);
  const om = Number(m[11]);
  if (oh > 14 || om > 59) return null;
  return utc - (m[9] === "-" ? -1 : 1) * (oh * 60 + om) * 60_000;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** One GeoJSON feature of Overland to a point, null when something needed is missing or out of range. */
function fromFeature(f: unknown): PhonePoint | null {
  const g = (f as { geometry?: { coordinates?: unknown } } | null)?.geometry;
  const p = (f as { properties?: Record<string, unknown> } | null)?.properties;
  const c = g?.coordinates;
  if (!Array.isArray(c) || !p) return null;
  const [lng, lat] = c;
  if (!finite(lat) || !finite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const atMs = parseTimestamp(p.timestamp);
  if (atMs == null) return null;
  return {
    atMs,
    lat,
    lng,
    altitude: finite(p.altitude) && Math.abs(p.altitude) < 1e5 ? p.altitude : null,
    accuracy: finite(p.horizontal_accuracy) ? p.horizontal_accuracy : null,
  };
}

/**
 * Overland body to points. Broken features are left out one by one, not the whole batch. `current` is the newest
 * point while the app is behind; the same point comes again in a later batch, so it is only added when its time is
 * not in the batch already (the database drops the later copy). "too many" above MAX_BATCH features.
 */
export function fromOverland(body: unknown): PhonePoint[] | "too many" | null {
  const b = body as { locations?: unknown; current?: unknown } | null;
  if (!b || typeof b !== "object" || !Array.isArray(b.locations)) return null;
  if (b.locations.length > MAX_BATCH) return "too many";
  const points = b.locations.map(fromFeature).filter((p): p is PhonePoint => p != null);
  const current = b.current ? fromFeature(b.current) : null;
  if (current && !points.some((p) => p.atMs === current.atMs)) points.push(current);
  return points;
}

/** Window in which positions of Dima may be public. Null: none. */
export function raceWindow(race: RaceTimes): { from: number; to: number } | null {
  const actual = race.actual_start ? Date.parse(race.actual_start) : NaN;
  const planned = race.planned_start ? Date.parse(race.planned_start) : NaN;
  const finished = race.finished_at ? Date.parse(race.finished_at) : Infinity;
  if (Number.isFinite(actual)) return { from: actual, to: Math.min(finished, actual + MAX_RACE_MS) };
  // No start pressed: the whole race from the planned start on, points dropped here are gone for good. A phone that
  // runs on days before or after still shows nothing (docs/decisions/2026-12-23-start-ohne-knopf.md).
  if (Number.isFinite(planned)) return { from: planned - START_SLACK_MS, to: Math.min(finished, planned + MAX_RACE_MS) };
  return null;
}

/** Distance in metres from a point to the course line ([lat, lng] points), on a local flat projection. */
export function distanceToRoute(lat: number, lng: number, route: readonly (readonly [number, number])[]): number {
  const R = 6_371_000;
  const k = Math.cos((lat * Math.PI) / 180);
  const xy = (q: readonly [number, number]) => [((q[1] - lng) * Math.PI * R * k) / 180, ((q[0] - lat) * Math.PI * R) / 180];
  let best = Infinity;
  for (let i = 1; i < route.length; i++) {
    const [ax, ay] = xy(route[i - 1]);
    const [bx, by] = xy(route[i]);
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  if (route.length === 1) {
    const [x, y] = xy(route[0]);
    best = Math.hypot(x, y);
  }
  return best;
}

/**
 * Keeps the points that may be public: inside the race window, close to the course, not in the future and accurate.
 * Without a window or a course nothing stays. Viewers read public.telemetry, so this is the only guard there is.
 */
export function keepPublic(points: readonly PhonePoint[], race: RaceTimes, route: readonly (readonly [number, number])[] | null, nowMs: number): PhonePoint[] {
  const w = raceWindow(race);
  if (!w || !route || route.length === 0) return [];
  return points.filter(
    (p) =>
      p.atMs >= w.from &&
      p.atMs <= w.to &&
      p.atMs <= nowMs + MAX_FUTURE_MS &&
      p.accuracy != null &&
      p.accuracy >= 0 &&
      p.accuracy <= MAX_ACCURACY_M &&
      distanceToRoute(p.lat, p.lng, route) <= MAX_OFF_COURSE_M,
  );
}

/** At most one point per THIN_MS, also against the points stored before (storedMs). Sorted by time. */
export function thin(points: readonly PhonePoint[], storedMs: readonly number[]): PhonePoint[] {
  const taken = [...storedMs];
  const out: PhonePoint[] = [];
  for (const p of [...points].sort((a, b) => a.atMs - b.atMs)) {
    if (taken.some((t) => Math.abs(t - p.atMs) < THIN_MS)) continue;
    taken.push(p.atMs);
    out.push(p);
  }
  return out;
}

export function toRows(points: readonly PhonePoint[], slug: string): PhoneRow[] {
  return points.map((p) => ({ race_slug: slug, source: "phone", recorded_at: new Date(p.atMs).toISOString(), lat: p.lat, lng: p.lng, altitude: p.altitude, km: null }));
}
