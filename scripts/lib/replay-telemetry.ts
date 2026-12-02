// Plan for scripts/replay-to-telemetry.ts (package 052): a recording becomes rows of public.telemetry, grouped into
// ticks like a poller writes them. Pure, so the timing, the outage and the rows are tested without Supabase.

import { latLngAt, type CourseData } from "../../src/lib/course.ts";

/** Columnar format of public/data/<slug>/replay.json, written by scripts/streams-to-replay.ts. */
export interface Recording {
  slug?: string;
  t: number[];
  km: number[];
  lat: number[];
  lng: number[];
  hr: (number | null)[];
  /** Steps per minute. */
  cad: (number | null)[];
  alt: (number | null)[];
}

/** One row as the poller writes it: raw values, the client projects the km itself. */
export interface ReplayRow {
  race_slug: string;
  source: "replay";
  recorded_at: string;
  /** Only with PlanOptions.withKm, else empty like a poller row. */
  km: number | null;
  lat: number;
  lng: number;
  hr: number | null;
  cadence: number | null;
  altitude: number | null;
  distance_m: number;
}

export interface Outage {
  /** Seconds after the start, wall time. No tick in [fromS, toS) writes anything. */
  fromS: number;
  toS: number;
  /** true: rows held back arrive together in the first tick after the outage. false: they never arrive. */
  backfill: boolean;
}

export interface PlanOptions {
  slug: string;
  course: CourseData;
  startMs: number;
  /** 10 means 10 s of the recording pass in 1 s. */
  speed: number;
  tickS: number;
  outage?: Outage;
  /**
   * Also write the course km. Needed above 1x: projectOnCourse caps the runner at 8 m/s, in compressed time the
   * projection falls behind by kilometres. With a km in every row rowsToPoints takes it as it is.
   */
  withKm?: boolean;
}

export interface Tick {
  /** Seconds after the start, wall time. */
  atS: number;
  rows: ReplayRow[];
}

export interface Plan {
  ticks: Tick[];
  /** Rows lost in an outage without backfill. */
  dropped: number;
  /** Samples behind the end of the target course, left out. */
  beyondCourse: number;
}

export const ON_CONFLICT = "race_slug,source,recorded_at";

/** Reads replay.json and checks that all columns have the same length. */
export function parseRecording(json: unknown): Recording {
  const r = json as Recording;
  const cols = ["t", "km", "lat", "lng", "hr", "cad", "alt"] as const;
  if (!r || typeof r !== "object" || cols.some((c) => !Array.isArray(r[c]))) throw new Error("Aufzeichnung hat nicht das Format von replay.json");
  if (cols.some((c) => r[c].length !== r.t.length)) throw new Error("Spalten der Aufzeichnung sind unterschiedlich lang");
  return r;
}

const inRange = (v: number | null | undefined, lo: number, hi: number) => (v != null && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null);

/**
 * Rows in recording order with the wall second each one is due. A recording of the same race keeps its positions.
 * For another race the position comes from the recording km on the target course, so the runner stays on that
 * course. Altitude stays the recorded one, also on another course.
 */
export function replayRows(rec: Recording, o: Omit<PlanOptions, "tickS" | "outage">): { dueS: number; row: ReplayRow }[] {
  if (!(o.speed > 0)) throw new Error("Beschleunigung muss größer als 0 sein");
  const sameRace = rec.slug === o.slug;
  const end = o.course.km[o.course.km.length - 1];
  const out: { dueS: number; row: ReplayRow }[] = [];
  for (let i = 0; i < rec.t.length; i++) {
    const km = rec.km[i];
    if (!(rec.t[i] >= 0) || !Number.isFinite(km) || km > end) continue;
    const ms = Math.round((rec.t[i] * 1000) / o.speed);
    const [lat, lng] = sameRace ? [rec.lat[i], rec.lng[i]] : latLngAt(o.course, km);
    out.push({
      dueS: ms / 1000,
      row: {
        race_slug: o.slug,
        source: "replay",
        recorded_at: new Date(o.startMs + ms).toISOString(),
        km: o.withKm ? Math.round(km * 1000) / 1000 : null,
        lat,
        lng,
        hr: inRange(rec.hr[i], 30, 240),
        cadence: inRange(rec.cad[i], 0, 260),
        altitude: rec.alt[i] ?? null,
        distance_m: Math.round(km * 10000) / 10,
      },
    });
  }
  return out;
}

/**
 * Ticks every tickS seconds from the start, each with the rows due since the tick before. Ticks without rows are
 * left out. During an outage no tick writes; the rows due then come with the first tick after it or never.
 */
export function planTicks(rec: Recording, o: PlanOptions): Plan {
  if (!(o.tickS > 0)) throw new Error("Takt muss größer als 0 sein");
  const all = replayRows(rec, o);
  const beyondCourse = rec.t.length - all.length;
  const out = o.outage;
  const down = (s: number) => out != null && s >= out.fromS && s < out.toS;
  const ticks: Tick[] = [];
  let pending: ReplayRow[] = [];
  let dropped = 0;
  let i = 0;
  for (let n = 0; i < all.length || pending.length; n++) {
    const atS = n * o.tickS;
    const due: ReplayRow[] = [];
    while (i < all.length && all[i].dueS <= atS) due.push(all[i++].row);
    if (down(atS)) {
      if (out!.backfill) pending.push(...due);
      else dropped += due.length;
      continue;
    }
    const rows = [...pending, ...due];
    pending = [];
    if (rows.length) ticks.push({ atS, rows });
  }
  return { ticks, dropped, beyondCourse };
}

/** "300-420" to seconds, b after a. */
export function parseOutage(s: string, backfill: boolean): Outage {
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(s.trim());
  if (!m || Number(m[2]) <= Number(m[1])) throw new Error(`Ausfall "${s}" verstehe ich nicht, erwartet zum Beispiel 300-420`);
  return { fromS: Number(m[1]), toS: Number(m[2]), backfill };
}
