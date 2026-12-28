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
    /**
     * Wall time in ms of the arrival at the finish, null while the measurements do not show it. When only the last few
     * hundred metres are missing (the watch was saved before its last batch went out), the forecast from the newest one.
     */
    arrivedAt: number | null;
  };
}

/** estimate() calls the runner "arriving" from here on. */
const FINISH_GAP_KM = 0.05;
/** So much of the way (km) may be missing: a pace wrong by half a minute per km moves the arrival by 15 s then. */
const LAST_KM = 0.5;
/** Within this distance (km) of the newest point he stood there. */
const STANDING_KM = 0.02;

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
    const all = statsPoints(rows, startMs, course as CourseData, now);
    const passed = all.map((p) => ({ km: p.km, t: startMs + p.t * 1000, src: "seen" as const, measured: true }));
    return { startMs, pts, source, all, passed };
  }

  return (race, checkpoints, rows, now) => {
    const base = raceEstimate(race, checkpoints, plan, now);
    const run = liveRun(race, base, plan);
    if (base.phase === "pre" || !run) return base;
    if (!known || known.race !== race || known.checkpoints !== checkpoints || known.rows !== rows) known = { race, checkpoints, rows, data: prepare(race, checkpoints, rows, run.startMs, now) };
    if (!known.data) return base;
    const { startMs, pts, source, all, passed } = known.data;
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
    // At the finish the arrival counts, not how long the watch runs on after it. Searched from the back: a single wrong
    // row at the finish km earlier in the race is no arrival. All sources count: the phone can outlast a stopped watch.
    const arrival = (known: typeof pts) => {
      const end = known[known.findLastIndex((p) => p.km < distanceKm - FINISH_GAP_KM) + 1];
      return end && { t: end.t, km: Math.min(distanceKm, end.km) };
    };
    // Where mixedSource follows the checkpoints: before the first point, and behind the newest one once a checkpoint is
    // newer. Not after the measured arrival, a sighting then comes from behind the finish.
    if (t < pts[0].t) return { ...base, km };
    if (t > newest.t && base.last && base.last.t > newestAt && !arrival(all)) return { ...base, km, kept };

    const targetPace = (race?.target_sec || plan.targetSec) / distanceKm;
    /** The way counted on from a measurement: its pace, and when it reaches km k. */
    const onwards = (from: { t: number; km: number }) => {
      const pace = forecastPace(pts, from.t, from.km, targetPace);
      return { pace, at: (k: number) => startMs + (from.t + (k - from.km) * pace) * 1000 };
    };
    // From where he stopped: the finish line can lie a little before the end of the file's course.
    const almost = newest.km >= distanceKm - LAST_KM ? pts.find((p) => p.km >= newest.km - STANDING_KM) : undefined;
    // Behind the newest point km waits just before the finish. Counted from there the finish would move on with the clock.
    const waiting = t > newest.t && km >= distanceKm - FINISH_GAP_KM ? almost : undefined;
    const { pace, at } = onwards(arrival(all.filter((p) => p.t <= t)) ?? waiting ?? { t, km });
    const finishAt = at(distanceKm);
    // All points count here, not only the ones shown LIVE_DELAY_S behind: the button takes this time.
    const last = arrival(all) ?? almost;
    const arrivedAt = last ? onwards(last).at(distanceKm) : Infinity;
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
      live: { measured: s.quality === "measured", km: newest.km, at: newestAt, arrivedAt: arrivedAt <= now ? arrivedAt : null },
    };
  };
}
