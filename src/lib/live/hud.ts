// Rest of the HUD (docs/tasks/065-claude-hud-rest.md): start time and last official split in the panel, the live dot
// in the top bar. Pure, so every case is tested. The page sets the texts with textContent.
import { fmtClock, fmtDur, fmtKm } from "../format";
import type { CheckpointRow } from "./supabase";

/**
 * Start in the time zone of the race: the actual start once there is one, else the planned one.
 * `plannedIso` is planned_start of the race row, or of the race file while the row has none (as raceInputs takes it).
 */
export function startText(actualMs: number | null | undefined, plannedIso: string | null | undefined, tz: string): string {
  if (actualMs != null && Number.isFinite(actualMs)) return `Start ${fmtClock(actualMs, tz)}`;
  const planned = plannedIso ? Date.parse(plannedIso) : NaN;
  return Number.isFinite(planned) ? `geplanter Start ${fmtClock(planned, tz)}` : "";
}

/** Line under the name, like "BIB · BLOCK · 09:16" in frame-05.jpg: bib and block from hudWho, then the start. */
export const headLine = (who: string, start: string) => [who, start].filter(Boolean).join(", ");

export interface OfficialSplit {
  km: number;
  netSec: number;
}

/**
 * The official split furthest along the course, with its net time. Sightings carry no net time and do not count.
 * Furthest, not last entered: a split typed in late for an earlier km must not push back the newer one.
 * Two rows on the same km: the newer row is the correction.
 */
export function lastOfficialSplit(checkpoints: readonly CheckpointRow[]): OfficialSplit | null {
  let best: CheckpointRow | null = null;
  for (const c of checkpoints) {
    if (c.src !== "official" || c.net_sec == null) continue;
    if (!best || c.km > best.km || (c.km === best.km && c.created_at > best.created_at)) best = c;
  }
  return best ? { km: Number(best.km), netSec: Number(best.net_sec) } : null;
}

/** "km 35 · 3:00:57", whole km without decimals. */
export const splitText = ({ km, netSec }: OfficialSplit) => `km ${fmtKm(km, Number.isInteger(km) ? 0 : 1)} · ${fmtDur(netSec)}`;

/**
 * The live dot: only on the race page after the start, before the finish and while the data is measured.
 * Replay and demo also report "measured", so `live` (the real race clock runs) decides first.
 * An estimate gets no dot: "Live" over a guess would contradict the honest data source (docs/VISION.md, 5).
 */
export const liveDot = (o: { live: boolean; finished: boolean; done: boolean; measured: boolean }) => o.live && !o.finished && !o.done && o.measured;
