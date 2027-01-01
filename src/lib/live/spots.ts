// Cheering spots (docs/tasks/025-claude-spots.md): checks like the database, add and delete, arrival per spot.
// Author name and owner are set by the database, never by the client. Security comes from RLS.
import type { SupabaseClient } from "@supabase/supabase-js";
import { estimate, type Checkpoint, type Estimate, type RaceState } from "../estimate";
import { dropGoneGuest } from "./guest";
import { written, type CheckpointRow, type RaceRow, type SpotRow } from "./supabase";

/** Same limit as the check on spots.name. */
export const SPOT_NAME_MAX = 40;
/** The legacy slider started at 0.3 km, right behind the start line. */
const KM_MIN = 0.3;
type Result = { error?: string };

export function checkSpotName(raw: string): { name: string } | { error: string } {
  const name = raw.trim();
  if (!name) return { error: "Gib deinem Spot einen Namen." };
  if (name.length > SPOT_NAME_MAX) return { error: `Höchstens ${SPOT_NAME_MAX} Zeichen.` };
  return { name };
}

/** Slider range. The end is the last tenth inside the race: 42.195 rounded would be 42.2, which the database rejects. */
export function kmRange(distanceKm: number): { min: number; max: number } {
  return { min: KM_MIN, max: Math.floor(distanceKm * 10 + 1e-9) / 10 };
}

/** km rounded to 0.1 and kept inside the slider range. */
export function checkSpotKm(raw: number | string, distanceKm: number): { km: number } | { error: string } {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return { error: "Wähl einen Kilometer auf der Strecke." };
  const { min, max } = kmRange(distanceKm);
  return { km: Math.min(max, Math.max(min, Math.round(n * 10) / 10)) };
}

export async function addSpot(client: SupabaseClient, slug: string, name: string, km: number): Promise<Result> {
  const { error } = await client.from("spots").insert({ race_slug: slug, name, km });
  await dropGoneGuest(client, error);
  return written(error);
}

export async function deleteSpot(client: SupabaseClient, id: string): Promise<Result> {
  const { error } = await client.from("spots").delete().eq("id", id);
  return written(error);
}

export const isMine = (spot: Pick<SpotRow, "created_by">, me: string | null) => !!me && spot.created_by === me;

/** Values from src/content/races, used where the database has none yet. */
export interface RacePlan {
  plannedStart: string;
  targetSec: number;
  distanceKm: number;
  /** Net time from the result, for races that are over before the database knew their finish. */
  netSec?: number;
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : null);
export const plannedMs = (race: Pick<RaceRow, "planned_start"> | null, plan: Pick<RacePlan, "plannedStart">) => time(race?.planned_start ?? null) ?? Date.parse(plan.plannedStart);

/** estimate() takes a checkpoint this close to the finish as the finish or as good as there. */
const FINISH_GAP_KM = 0.05;

/**
 * The checkpoints that count for the page. Left out are
 * - sightings at the finish: any guest can send one past the page, and "Im Ziel" would stand there for everybody. The
 *   finish comes from the button or the official time only.
 * - official splits entered before the race: left over from a rehearsal, the reset clears only start and finish. The
 *   planned start decides, not the pressed one, which may come late. A race with a result keeps all of them.
 *   Wider than the rule in _shared/milestones.ts, which would drop every split of a start pressed more than 5 min late.
 */
export function countedCheckpoints(race: RaceRow | null, checkpoints: CheckpointRow[], plan: RacePlan): CheckpointRow[] {
  const start = Math.min(plannedMs(race, plan), time(race?.actual_start ?? null) ?? Infinity);
  const finishKm = (race?.distance_km || plan.distanceKm) - FINISH_GAP_KM;
  return checkpoints.filter((c) => (c.src === "seen" ? c.km < finishKm : !!plan.netSec || !(Date.parse(c.created_at) < start)));
}

/** What estimate() gets for the race row and checkpoints from Supabase. The 3D view takes the same (058). */
export function raceInputs(race: RaceRow | null, checkpoints: CheckpointRow[], plan: RacePlan, now: number): { state: RaceState; checkpoints: Checkpoint[]; distanceKm: number } {
  const cps: Checkpoint[] = countedCheckpoints(race, checkpoints, plan).map((c) => ({ id: c.id, km: c.km, netSec: c.net_sec, at: time(c.seen_at ?? c.created_at), src: c.src }));
  const plannedStart = plannedMs(race, plan);
  const actualStart = time(race?.actual_start ?? null);
  // Without a finish in the database the result from the content file counts, once its finish time has passed.
  const resultAt = plan.netSec ? (actualStart ?? plannedStart) + plan.netSec * 1000 : null;
  const state = {
    plannedStart,
    actualStart,
    finishedAt: time(race?.finished_at ?? null) ?? (resultAt != null && now >= resultAt ? resultAt : null),
    targetSec: race?.target_sec || plan.targetSec,
  };
  return { state, checkpoints: cps, distanceKm: race?.distance_km || plan.distanceKm };
}

/** The legacy estimate on the race row and checkpoints from Supabase. */
export function raceEstimate(race: RaceRow | null, checkpoints: CheckpointRow[], plan: RacePlan, now: number): Estimate {
  const i = raceInputs(race, checkpoints, plan, now);
  return estimate(i.state, i.checkpoints, i.distanceKm, now);
}

export interface LiveRun {
  /** Wall time race time 0 stands for. */
  startMs: number;
  finishedMs: number | null;
  /** The start button was pressed. Otherwise startMs is the planned start. */
  pressed: boolean;
}

/**
 * From when to when the page runs live, null while the 3D view shows the recording. The same start as in `est`, so a
 * forgotten or late start button leaves card and view together (docs/decisions/2026-12-23-start-ohne-knopf.md).
 * Without a pressed start it is live only while the estimate runs, and at a finish. Not before the planned
 * start, not once the estimate is stale, not without a race row, and not for a race with a result in the race file.
 * The finish is the one of the card, from the button or an official time.
 */
export function liveRun(race: RaceRow | null, est: Estimate, plan: RacePlan): LiveRun | null {
  if (!race) return null;
  const pressed = !!race.actual_start;
  if (!pressed && (est.phase === "pre" || est.phase === "stale" || plan.netSec)) return null;
  return { startMs: est.t0, finishedMs: est.phase === "done" ? est.finishAt : null, pressed };
}

/**
 * Passed like in the legacy list (finish, or the estimate is at or past the spot), otherwise the arrival in ms.
 * Without data neither: the card says "Keine Daten", and a time next to it would be made up.
 */
export function spotEta(est: Estimate, km: number): { passed: boolean; at: number | null } {
  if (est.phase === "stale") return { passed: false, at: null };
  if (est.phase === "done" || km <= est.km) return { passed: true, at: null };
  return { passed: false, at: est.eta(km) };
}

/** A tap counts as on the route when the closest route point is at most this far away on screen (CSS px). */
export const TAP_PX = 24;

/**
 * The km a tap on the 3D view chooses for the own spot (docs/tasks/034-claude-karte.md), rounded and clamped
 * like the slider. `px` is the screen distance from the tap to the closest route point. null: not on the route.
 */
export function tapSpotKm(hit: { km: number; px: number } | null, distanceKm: number): { km: number } | null {
  if (!hit || hit.px > TAP_PX) return null;
  const k = checkSpotKm(hit.km, distanceKm);
  return "km" in k ? k : null;
}
