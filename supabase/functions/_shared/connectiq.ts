// Watch as a live source (docs/tasks/073-claude-connectiq-datenfeld.md). The data field in watch/ on Dima's Forerunner
// posts small batches through the Garmin Connect app on his iPhone to supabase/functions/connectiq. Unlike the phone it
// carries heart rate and cadence. The privacy filter, window and thinning are the ones of the phone (phone.ts).
// Lives here so the Edge Function bundles it, tests/connectiq-ingest.test.ts tests it.

import { MAX_BATCH, type PhonePoint } from "./phone.ts";

/** A point from the watch. Position may be missing (no GPS fix yet), heart rate may be missing (no sensor). */
export interface WatchPoint extends PhonePoint {
  hr: number | null;
  /** As Activity.Info.currentCadence sends it. Unit for running still to be checked against Garmin Connect. */
  cadence: number | null;
}

/** One row of public.telemetry written by the watch. km stays empty: the client projects onto the course. */
export interface WatchRow {
  race_slug: string;
  source: "connectiq";
  recorded_at: string;
  lat: number;
  lng: number;
  altitude: number | null;
  hr: number | null;
  cadence: number | null;
  km: null;
}

/**
 * Position.Quality of the watch (0 not available, 1 last known, 2 poor, 3 usable, 4 good). The watch gives no metres.
 * From "usable" on a point counts as accurate for keepPublic, worse ones are dropped like an inaccurate phone point.
 */
export const MIN_QUALITY = 3;
const ACCURATE_M = 0;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const intIn = (v: unknown, lo: number, hi: number): number | null => (finite(v) && v >= lo && v <= hi ? Math.round(v) : null);

/**
 * Body of the data field to points: { "points": [{ "t", "lat", "lng", "q", "hr", "cad", "alt" }] }, t in Unix seconds.
 * Points without time or position are left out one by one. Heart rate and cadence outside the table checks become
 * null instead of failing the whole upsert. "too many" above MAX_BATCH points.
 */
export function fromWatch(body: unknown): WatchPoint[] | "too many" | null {
  const b = body as { points?: unknown } | null;
  if (!b || typeof b !== "object" || !Array.isArray(b.points)) return null;
  if (b.points.length > MAX_BATCH) return "too many";
  const out: WatchPoint[] = [];
  for (const raw of b.points) {
    const p = raw as Record<string, unknown> | null;
    if (!p || typeof p !== "object") continue;
    const { t, lat, lng } = p;
    if (!finite(t) || t <= 0 || !finite(lat) || !finite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    out.push({
      atMs: Math.round(t * 1000),
      lat,
      lng,
      altitude: finite(p.alt) && Math.abs(p.alt) < 1e5 ? p.alt : null,
      accuracy: finite(p.q) && p.q >= MIN_QUALITY ? ACCURATE_M : null,
      hr: intIn(p.hr, 30, 240),
      cadence: intIn(p.cad, 0, 260),
    });
  }
  return out;
}

export function toWatchRows(points: readonly WatchPoint[], slug: string): WatchRow[] {
  return points.map((p) => ({
    race_slug: slug,
    source: "connectiq",
    recorded_at: new Date(p.atMs).toISOString(),
    lat: p.lat,
    lng: p.lng,
    altitude: p.altitude,
    hr: p.hr,
    cadence: p.cadence,
    km: null,
  }));
}

/**
 * Numbers for the log, no positions: how many came, how old the newest point was on arrival, how many had heart rate
 * and a good fix, and the median cadence to compare its unit with Garmin Connect. A training run off any course
 * stores nothing, these numbers still show whether the path works.
 */
export function batchStats(points: readonly WatchPoint[], nowMs: number): { n: number; ageS: number | null; hr: number; fix: number; cad: number | null } {
  const newest = points.reduce((m, p) => Math.max(m, p.atMs), -Infinity);
  const cads = points.flatMap((p) => (p.cadence == null ? [] : [p.cadence])).sort((a, b) => a - b);
  return {
    n: points.length,
    ageS: points.length ? Math.round((nowMs - newest) / 1000) : null,
    hr: points.filter((p) => p.hr != null).length,
    fix: points.filter((p) => p.accuracy != null).length,
    cad: cads.length ? cads[Math.floor(cads.length / 2)] : null,
  };
}
