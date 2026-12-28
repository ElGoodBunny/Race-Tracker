// "Ich sehe Dima gerade" (docs/tasks/026-claude-gesehen.md): a sighting is a checkpoint with src 'seen'.
// Time, author and owner are set by the database, never by the client. Security comes from RLS: only admins and the crew
// of the race may write one (docs/decisions/2026-12-24-sichtungen-crew.md).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Estimate } from "../estimate";
import { errorText } from "./errors";

type Result = { error?: string };
/** Twice the 2.5 km of the legacy page: a sighting helps most when the estimate is off, and then the own spot is further away. */
const SPOT_RADIUS_KM = 5;

/**
 * Where the sighting goes: the nearest own spot within 5 km of the estimate. null without one, the button is hidden then:
 * from elsewhere a tap would only confirm the estimate with itself. Also null outside "run" and "arriving".
 */
export function sightingKm(est: Pick<Estimate, "phase" | "km">, mySpots: { km: number }[]): number | null {
  if (est.phase !== "run" && est.phase !== "arriving") return null;
  const near = mySpots
    .filter((s) => Math.abs(s.km - est.km) < SPOT_RADIUS_KM)
    .sort((a, b) => Math.abs(a.km - est.km) - Math.abs(b.km - est.km))[0];
  return near ? near.km : null;
}

export async function reportSeen(client: SupabaseClient, slug: string, km: number): Promise<Result> {
  const { error } = await client.from("checkpoints").insert({ race_slug: slug, km, src: "seen" });
  return error ? { error: errorText(error) } : {};
}

export async function deleteSighting(client: SupabaseClient, id: string): Promise<Result> {
  const { error } = await client.from("checkpoints").delete().eq("id", id);
  return error ? { error: errorText(error) } : {};
}
