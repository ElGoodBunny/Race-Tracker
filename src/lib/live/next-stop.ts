// What the blue tile says below the big number: the next arrival, and the spots as marks on the course strip
// (docs/decisions/2026-12-24-taste-engine.md). Pure, the arrival is the one of the spot list (spotEta).
import type { Estimate } from "../estimate";
import { fmtClock, fmtIn, fmtKm } from "../format";
import { isMine, spotEta } from "./spots";
import type { SpotRow } from "./supabase";

type Spot = Pick<SpotRow, "name" | "km" | "created_by">;

export interface NextStop {
  /** "Bei dir" at an own spot, else the name of the spot or "Im Ziel". */
  who: string;
  where: string;
  big: string;
  small: string;
}

/** The next own spot ahead, else the next spot of the others, else the finish. Null where a time would be made up or is over. */
export function nextStop(est: Estimate, spots: Spot[], me: string | null, { now, tz, distanceKm }: { now: number; tz: string; distanceKm: number }): NextStop | null {
  if (est.phase === "done" || est.phase === "stale") return null;
  const ahead = spots.filter((s) => !spotEta(est, s.km).passed).sort((a, b) => a.km - b.km);
  const mine = ahead.find((s) => isMine(s, me));
  const spot = mine ?? ahead[0];
  // Before the start the finish is in the tile next to it already.
  if (!spot && est.phase === "pre") return null;
  const at = spot ? spotEta(est, spot.km).at : est.finishAt;
  // Past the forecast and still not at the finish: "jetzt" for hours would be wrong.
  if (at == null || at < now - 60_000) return null;
  const clock = `${fmtClock(at, tz)} Uhr`;
  const when = est.phase === "pre" ? { big: clock, small: "nach Plan" } : { big: fmtIn(at - now), small: `etwa ${clock}` };
  return { who: mine ? "Bei dir" : spot ? spot.name : "Im Ziel", where: `${spot && !mine ? "Nächster Spot, " : ""}km ${fmtKm(spot ? spot.km : distanceKm)}`, ...when };
}

export interface StripMark {
  /** Share of the distance, 0 to 1. */
  at: number;
  mine: boolean;
}

/** Marks closer than this share of the distance would touch on a phone, they become one. */
const MARK_GAP = 0.03;

/** Only the spots ahead: on the covered part a dot would look like the ring of the own spot. */
export function stripMarks(est: Estimate, spots: Spot[], me: string | null, distanceKm: number): StripMark[] {
  const marks: StripMark[] = [];
  for (const s of spots.filter((x) => !spotEta(est, x.km).passed).sort((a, b) => a.km - b.km)) {
    const at = Math.min(1, Math.max(0, s.km / distanceKm));
    const mine = isMine(s, me);
    const last = marks[marks.length - 1];
    if (!last || at - last.at >= MARK_GAP) marks.push({ at, mine });
    // The own spot keeps its exact place in a group.
    else if (mine && !last.mine) Object.assign(last, { at, mine });
  }
  return marks;
}
