// The estimate for status card, spots and the rest of the page, from the live telemetry of the 3D view
// (docs/decisions/2026-12-22-live-kachel-spots.md). Same points, same mixed source and same delay as the view, so the
// card shows the km of the view, except while the view fades after a hole. Arrivals start from the shown measurement at its real time, so the delay is not in them.
// Without telemetry, before the start and after the finish it is raceEstimate as before. Without a pressed start the
// telemetry counts from the planned one, as long as the view is live too (liveRun in spots.ts).
import { forecastPace } from "../../../supabase/functions/_shared/course.ts";
import type { CourseData } from "../course";
import type { Estimate } from "../estimate";
import { sampleAt } from "../replay";
import { mixedSource } from "./source";
import { liveRun, raceEstimate, raceInputs, type RacePlan } from "./spots";
import type { CheckpointRow, RaceRow } from "./supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, liveTime, rowsToPoints, statsPoints, type TelemetryRow } from "./telemetry";

export { forecastPace };

export interface LiveEstimate extends Estimate {
  /** measured: a point of the telemetry, not a sighting (split table). */
  kept: (Estimate["kept"][number] & { measured?: boolean })[];
  /** Set while the km comes from the telemetry, also during a gap that runs on from the last measurement. */
  live?: {
    /** false: the newest measurement is too old, the km runs on by estimate. Same rule as "gemessen" in the HUD. */
    measured: boolean;
    /** Newest measurement: km and wall time in ms. */
    km: number;
    at: number;
  };
}

/** estimate() calls the runner "arriving" from here on. */
const FINISH_GAP_KM = 0.05;

export type Estimator = (race: RaceRow | null, checkpoints: CheckpointRow[], rows: readonly TelemetryRow[], now: number) => LiveEstimate;

/** One estimator per page: it keeps the points and the source until rows, race or checkpoints change. */
export function createEstimator(course: Pick<CourseData, "route" | "km">, plan: RacePlan): Estimator {
  let known: { race: RaceRow | null; checkpoints: CheckpointRow[]; rows: readonly TelemetryRow[]; data: ReturnType<typeof prepare> } | null = null;

  /** startMs follows from race and plan alone, so `known` needs no key for it. */
  function prepare(race: RaceRow | null, checkpoints: CheckpointRow[], rows: readonly TelemetryRow[], startMs: number, now: number) {
    if (!rows.length) return null;
    const pts = rowsToPoints(rows, startMs, course as CourseData, now);
    if (!pts.length) return null;
    const source = mixedSource(pts, { staleS: LIVE_STALE_S, course, targetSec: plan.targetSec, card: { ...raceInputs(race, checkpoints, plan, now), leadS: LIVE_DELAY_S } });
    // For passed splits all sources count, like the statistics of the view (074).
    const passed = statsPoints(rows, startMs, course as CourseData, now).map((p) => ({ km: p.km, t: startMs + p.t * 1000, src: "seen" as const, measured: true }));
    return { startMs, pts, source, passed };
  }

  return (race, checkpoints, rows, now) => {
    const base = raceEstimate(race, checkpoints, plan, now);
    const run = liveRun(race, base, plan);
    if (base.phase === "pre" || !run) return base;
    if (!known || known.race !== race || known.checkpoints !== checkpoints || known.rows !== rows) known = { race, checkpoints, rows, data: prepare(race, checkpoints, rows, run.startMs, now) };
    if (!known.data) return base;
    const { startMs, pts, source, passed } = known.data;
    const newest = pts[pts.length - 1];
    const newestAt = startMs + newest.t * 1000;
    // Official splits stay, sightings give way to the measured way in between. One from after it carries it on.
    const kept = [...base.kept.filter((a) => a.src === "official" || (a.t > newestAt && a.km > newest.km)), ...passed].sort((a, b) => a.km - b.km || a.t - b.t);
    if (base.phase === "done") return { ...base, kept };

    const distanceKm = race?.distance_km || plan.distanceKm;
    const t = liveTime(now, startMs, null);
    const s = source.sampleAt(t);
    // Between measurements the measured km. The view fades over to it after a hole, for up to some minutes: here it would
    // make arrivals wrong and spots "vorbei" too early.
    const km = Math.min(distanceKm, t >= pts[0].t && t <= newest.t ? sampleAt(pts, t).km : s.km);
    // Where mixedSource follows the checkpoints: before the first point, and behind the newest one once a checkpoint is newer.
    if (t < pts[0].t) return { ...base, km };
    if (t > newest.t && base.last && base.last.t > newestAt) return { ...base, km, kept };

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
