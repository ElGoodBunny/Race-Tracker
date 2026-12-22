// The estimate for status card, spots and the rest of the page, from the live telemetry of the 3D view
// (docs/decisions/2026-12-22-live-kachel-spots.md). Same points, same mixed source and same delay as the view, so the
// card shows the km of the view, except while the view fades after a hole. Arrivals start from the shown measurement at its real time, so the delay is not in them.
// Without telemetry, before the start and after the finish it is raceEstimate as before.
import type { CourseData } from "../course";
import type { Estimate } from "../estimate";
import { sampleAt, type ReplaySample } from "../replay";
import { mixedSource } from "./source";
import { raceEstimate, raceInputs, type RacePlan } from "./spots";
import type { CheckpointRow, RaceRow } from "./supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, liveTime, rowsToPoints, statsPoints, type TelemetryRow } from "./telemetry";

export interface LiveEstimate extends Estimate {
  /** Set while the km comes from the telemetry, also during a gap that runs on from the last measurement. */
  live?: {
    /** false: the newest measurement is too old, the km runs on by estimate. Same rule as "gemessen" in the HUD. */
    measured: boolean;
    /** Newest measurement: km and wall time in ms. */
    km: number;
    at: number;
  };
}

/** Up to 1 km the target pace counts, from 5 km on the measured one, in between it goes over. */
const PACE_FROM_KM = 1;
const PACE_FULL_KM = 5;
/** Points up to here are before the start mat or on it: the start button is pressed early or late by some seconds. */
const MAT_KM = 0.05;
/** The limits of estimate(). */
const MIN_PACE = 160;
const MAX_PACE = 600;
/** estimate() calls the runner "arriving" from here on. */
const FINISH_GAP_KM = 0.05;

/**
 * Seconds per km for the way ahead, at race time t and km. The plain average since the start multiplies every second
 * lost in the crowd of the first km: 30 s there would be more than 10 minutes at km 30. Card, spots and the panel of the 3D view take this one.
 */
export function forecastPace(points: readonly ReplaySample[], t: number, km: number, targetPace: number): number {
  const mat = points[points.findIndex((p) => p.km > MAT_KM) - 1] ?? { t: 0, km: 0 };
  const run = km - mat.km;
  const w = Math.max(0, Math.min(1, (run - PACE_FROM_KM) / (PACE_FULL_KM - PACE_FROM_KM)));
  const pace = w ? targetPace + ((t - mat.t) / run - targetPace) * w : targetPace;
  return Math.max(MIN_PACE, Math.min(MAX_PACE, pace));
}

export type Estimator = (race: RaceRow | null, checkpoints: CheckpointRow[], rows: readonly TelemetryRow[], now: number) => LiveEstimate;

/** One estimator per page: it keeps the points and the source until rows, race or checkpoints change. */
export function createEstimator(course: Pick<CourseData, "route" | "km">, plan: RacePlan): Estimator {
  let known: { race: RaceRow | null; checkpoints: CheckpointRow[]; rows: readonly TelemetryRow[]; data: ReturnType<typeof prepare> } | null = null;

  function prepare(race: RaceRow | null, checkpoints: CheckpointRow[], rows: readonly TelemetryRow[], now: number) {
    // Without a pressed start the view shows the recording and no telemetry, so nothing here either.
    const startMs = race?.actual_start ? Date.parse(race.actual_start) : NaN;
    if (!rows.length || !Number.isFinite(startMs)) return null;
    const pts = rowsToPoints(rows, startMs, course as CourseData, now);
    if (!pts.length) return null;
    const source = mixedSource(pts, { staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(race, checkpoints, plan, now), leadS: LIVE_DELAY_S } });
    // For passed splits all sources count, like the statistics of the view (074).
    const passed = statsPoints(rows, startMs, course as CourseData, now).map((p) => ({ km: p.km, t: startMs + p.t * 1000, src: "seen" as const }));
    return { startMs, pts, source, passed };
  }

  return (race, checkpoints, rows, now) => {
    const base = raceEstimate(race, checkpoints, plan, now);
    if (base.phase === "pre") return base;
    if (!known || known.race !== race || known.checkpoints !== checkpoints || known.rows !== rows) known = { race, checkpoints, rows, data: prepare(race, checkpoints, rows, now) };
    if (!known.data) return base;
    const { startMs, pts, source, passed } = known.data;
    // Official splits stay, sightings give way to the measured way in between.
    const kept = [...base.kept.filter((a) => a.src === "official"), ...passed].sort((a, b) => a.km - b.km || a.t - b.t);
    if (base.phase === "done") return { ...base, kept };

    const distanceKm = race?.distance_km || plan.distanceKm;
    const t = liveTime(now, startMs, null);
    const s = source.sampleAt(t);
    const newest = pts[pts.length - 1];
    // Between measurements the measured km. The view fades over to it after a hole, for up to some minutes: here it would
    // make arrivals wrong and spots "vorbei" too early.
    const km = Math.min(distanceKm, t >= pts[0].t && t <= newest.t ? sampleAt(pts, t).km : s.km);
    const newestAt = startMs + newest.t * 1000;
    // Where mixedSource follows the checkpoints: before the first point, and behind the newest one once a checkpoint is newer.
    if (t < pts[0].t || (t > newest.t && base.last && base.last.t > newestAt)) return { ...base, km };

    // At the finish the arrival counts, not how long the watch runs on after it. Searched from the back: a single wrong
    // row at the finish km earlier in the race is no arrival.
    const shown = pts.filter((p) => p.t <= t);
    const end = shown[shown.findLastIndex((p) => p.km < distanceKm - FINISH_GAP_KM) + 1];
    const from = end ? { t: end.t, km: Math.min(distanceKm, end.km) } : { t, km };
    const pace = forecastPace(pts, from.t, from.km, (race?.target_sec || plan.targetSec) / distanceKm);
    const at = (k: number) => startMs + (from.t + (k - from.km) * pace) * 1000;
    const finishAt = at(distanceKm);
    return {
      phase: km >= distanceKm - FINISH_GAP_KM ? "arriving" : "run",
      km,
      t0: startMs,
      pace,
      finishAt,
      netSec: (finishAt - startMs) / 1000,
      last: base.last,
      kept,
      eta: (k) => (k <= km ? null : at(k)),
      elapsedSec: (now - startMs) / 1000,
      live: { measured: s.quality === "measured", km: newest.km, at: newestAt },
    };
  };
}
