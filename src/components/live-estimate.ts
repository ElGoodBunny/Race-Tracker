// One estimate for all parts of the race page (docs/decisions/2026-12-22-live-kachel-spots.md): race row, checkpoints
// and telemetry over the connections the 3D view shares, see src/lib/live/live-estimate.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { START_SLACK_MS } from "../../supabase/functions/_shared/phone.ts";
import { startPass } from "../../supabase/functions/_shared/start.ts";
import type { CourseData } from "../lib/course";
import { createEstimator, type Estimator, type LiveEstimate } from "../lib/live/live-estimate";
import { watchRace, watchRows } from "../lib/live/page";
import { plannedMs, raceEstimate, type RacePlan } from "../lib/live/spots";
import { emptyState, type LiveState } from "../lib/live/supabase";
import type { TelemetryRow } from "../lib/live/telemetry";
import { loadSupabase } from "../lib/supabase";

let shared: Estimator | undefined;

/** The 2D map has the course in the page already. */
function pageCourse(): Pick<CourseData, "route" | "km"> | null {
  const course = document.querySelector<HTMLElement>("[data-live-map]")?.dataset.course;
  return course ? JSON.parse(course) : null;
}

/** Without a course the estimate works without telemetry. */
function estimator(plan: RacePlan): Estimator {
  if (shared) return shared;
  const course = pageCourse();
  shared = course ? createEstimator(course, plan) : (race, checkpoints, _rows, now) => raceEstimate(race, checkpoints, plan, now);
  return shared;
}

/** So far (km) the measurements must show him on the course before the start button takes the mat from them. */
const START_RUN_KM = 0.1;

export interface RaceFollower {
  at(now: number): LiveEstimate;
  /** Wall time in ms of the start mat according to watch or phone, null while they do not show it. */
  startedAt(): number | null;
  /**
   * onState on every change of the race, and once when the first telemetry is there. Later rows come every few seconds
   * and only count at the next at(): the parts redraw on their own timer.
   */
  watch(client: SupabaseClient, onState: (s: LiveState) => void): void;
}

export function followRace(slug: string, plan: RacePlan): RaceFollower {
  let state = emptyState();
  let rows: TelemetryRow[] = [];
  void loadSupabase().then((client) => {
    if (!client) state = { ...state, status: "offline" };
  });
  return {
    at(now) {
      const est = estimator(plan)(state.race, state.checkpoints, rows, now);
      // Without a connection or a race row the 3D view stays at the recording (liveRun), so no km may run beside it.
      const unknown = !state.race && state.status !== "loading" && (est.phase === "run" || est.phase === "arriving");
      return unknown ? { ...est, phase: "stale" } : est;
    },
    startedAt() {
      const course = pageCourse();
      return course && startPass(rows, course, plannedMs(state.race, plan) - START_SLACK_MS, START_RUN_KM);
    },
    watch(client, onState) {
      watchRace(client, slug, (s) => {
        state = s;
        onState(s);
      });
      watchRows(client, slug, (r) => {
        const first = !rows.length && r.length > 0;
        rows = r;
        if (first) onState(state);
      });
    },
  };
}
