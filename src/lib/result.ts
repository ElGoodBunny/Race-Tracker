// Numbers for the coloured course on the result page (docs/tasks/079-claude-ergebnis-logik.md): one value per km for
// pace and pulse, and from it a step from 0 to 4. Pure functions on a finished recording. No DOM, no colours.
// The full km get the same times as createStats in src/lib/live/stats.ts.

import { fmtPace } from "./format";
import type { ReplayFile } from "./live/source";
import type { ReplaySample } from "./replay";

export type Metric = "hr" | "pace";
export const RESULT_STEPS = 5;

export interface ResultSegment {
  fromKm: number;
  toKm: number;
  /** Whole seconds per km, null when the segment was not measured. */
  pace: number | null;
  /** Mean pulse of the measurements in the segment, whole bpm, null without pulse. */
  hr: number | null;
}

type Point = Pick<ReplaySample, "t" | "km">;

/** A recording that ends at most this far (km) before the finish counts as run to the finish. */
const FINISH_GAP_KM = 0.05;
/** A split point counts as measured with a measurement at most this far (km) away. */
const NEAR_KM = 0.1;
/** With fewer measurements a segment counts as not measured. */
const MIN_POINTS = 2;

/** The columns of replay.json as measurements, like replaySource in src/lib/live/source.ts. */
export function replaySamples(file: ReplayFile): ReplaySample[] {
  return file.t.map((t, i) => ({
    t,
    km: file.km[i],
    lat: file.lat[i],
    lng: file.lng[i],
    hr: file.hr[i],
    cad: file.cad[i],
    alt: file.alt[i],
  }));
}

/** The points in time order from the start (0 s, 0 km), without those that go back. */
function forward(points: readonly Point[]): Point[] {
  const out: Point[] = [{ t: 0, km: 0 }];
  for (const p of [...points].sort((a, b) => a.t - b.t)) if (p.km >= out[out.length - 1].km) out.push(p);
  return out;
}

/** Race time in seconds at which km was reached, linear between two measurements. null behind the last one. */
export function timeAtKm(points: readonly Point[], km: number): number | null {
  if (km <= 0) return 0;
  const pts = forward(points);
  const i = pts.findIndex((p) => p.km >= km);
  if (i < 0) return null;
  const a = pts[i - 1];
  const b = pts[i];
  return a.t + ((km - a.km) / (b.km - a.km)) * (b.t - a.t);
}

/**
 * Net times in seconds at the given km for the split table, null where nothing was measured. The watch never runs exactly
 * the official net time and does not say whether the difference is at the start or at the finish, so all times are fitted
 * to the official one by the same factor, like the km to the official distance (docs/decisions/2026-12-18-ergebnisseite.md).
 */
export function splitTimes(points: readonly Point[], kms: readonly number[], distanceKm: number, netSec: number): (number | null)[] {
  const last = forward(points).at(-1)!;
  const finish = timeAtKm(points, distanceKm) ?? (last.km >= distanceKm - FINISH_GAP_KM ? last.t : null);
  return kms.map((km) => {
    if (finish == null || !points.some((p) => Math.abs(p.km - km) <= NEAR_KM)) return null;
    return (Math.min(timeAtKm(points, km) ?? finish, finish) * netSec) / finish;
  });
}

/**
 * The course in segments of stepKm. A rest shorter than half a step belongs to the last segment, a longer one is its own.
 * A segment with fewer than two measurements has no values, so nothing is invented across a gap.
 */
export function resultSegments(points: readonly ReplaySample[], distanceKm: number, stepKm = 1): ResultSegment[] {
  const n = Math.max(1, Math.round(distanceKm / stepKm));
  const edges = [...Array.from({ length: n }, (_, i) => i * stepKm), distanceKm];
  const times = edges.map((km) => timeAtKm(points, km));
  // Where the measured course ends: at the finish, or at the last measurement if that is close enough to it.
  let endKm = distanceKm;
  const last = forward(points).at(-1)!;
  if (times[n] == null && last.km >= distanceKm - FINISH_GAP_KM) {
    times[n] = last.t;
    endKm = last.km;
  }
  return edges.slice(1).map((toKm, i) => {
    const fromKm = edges[i];
    const t0 = times[i];
    const t1 = times[i + 1];
    const none: ResultSegment = { fromKm, toKm, pace: null, hr: null };
    if (t0 == null || t1 == null) return none;
    const isLast = i === n - 1;
    const inside = points.filter((p) => p.t >= t0 && (isLast ? p.t <= t1 : p.t < t1));
    if (inside.length < MIN_POINTS) return none;
    const pace = Math.round((t1 - t0) / ((isLast ? endKm : toKm) - fromKm));
    return { fromKm, toKm, pace, hr: meanHr(inside) };
  });
}

/** Mean of the measured pulse values, every measurement counts the same. Whole bpm, null without pulse. */
function meanHr(points: readonly ReplaySample[]): number | null {
  const hr = points.flatMap((p) => p.hr ?? []);
  return hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : null;
}

/** The four bounds between the five steps, fifths by rank. Empty without values or when all are equal. */
export function stepBounds(values: readonly (number | null)[]): number[] {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length || v[0] === v[v.length - 1]) return [];
  return Array.from({ length: RESULT_STEPS - 1 }, (_, i) => v[Math.floor(((i + 1) * v.length) / RESULT_STEPS)]);
}

/** Step 0 to 4, the higher one is more pulse or faster. The middle one when there is nothing to tell apart. */
export function stepOf(value: number | null, bounds: readonly number[], metric: Metric): number | null {
  if (value == null) return null;
  if (!bounds.length) return 2;
  const c = bounds.filter((b) => b <= value).length;
  return metric === "hr" ? c : bounds.length - c;
}

/** One entry per step that occurs, ascending. The text names the bounds. */
export function resultLegend(values: readonly (number | null)[], metric: Metric): { step: number; label: string }[] {
  const f = metric === "hr" ? String : fmtPace;
  const measured = values.filter((v) => v != null);
  if (!measured.length) return [];
  const b = stepBounds(measured);
  if (!b.length) return [{ step: 2, label: f(measured[0]) }];
  const label = (step: number) => {
    const c = metric === "hr" ? step : b.length - step;
    if (c === 0) return `unter ${f(b[0])}`;
    if (c === b.length) return `ab ${f(b[c - 1])}`;
    const [from, to] = [b[c - 1], b[c] - 1];
    return from === to ? f(from) : `${f(from)} bis ${f(to)}`;
  };
  const steps = new Set(measured.map((v) => stepOf(v, b, metric)!));
  return [...steps].sort((x, y) => x - y).map((step) => ({ step, label: label(step) }));
}

/** The key message as one sentence with the measured numbers, null with fewer than two measured segments. */
export function resultSummary(points: readonly ReplaySample[], segments: readonly ResultSegment[], metric: Metric): string | null {
  const values = segments.flatMap((s, i) => (s[metric] == null ? [] : { km: i + 1, v: s[metric] }));
  if (values.length < 2) return null;
  // reduce keeps the first one on a tie.
  const max = values.reduce((a, b) => (b.v > a.v ? b : a));
  if (metric === "hr") return `Im Schnitt ${meanHr(points)} bpm. Am höchsten lag der Puls auf km ${max.km}, dort im Mittel bei ${max.v} bpm.`;
  const min = values.reduce((a, b) => (b.v < a.v ? b : a));
  return `Am schnellsten war km ${min.km} mit ${fmtPace(min.v)} /km, am langsamsten km ${max.km} mit ${fmtPace(max.v)} /km.`;
}
