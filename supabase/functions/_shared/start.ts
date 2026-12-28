// When the runner went over the start mat, from the positions of watch or phone
// (docs/decisions/2026-12-28-start-ziel-gemessen.md). The Edge Function "milestones" sets the start with it when nobody
// pressed the button, and the button on the page takes it instead of the moment of the tap.

import { makeLocal, type CourseLine } from "./course.ts";

export interface PositionRow {
  recorded_at: string;
  source: string;
  km: number | null;
  lat: number | null;
  lng: number | null;
}

/** Best source first, like SOURCE_RANK on the page. A test replay never starts a race. */
export const SOURCES = ["livetrack", "connectiq", "phone"];
/** Points this close behind the mat (km) are at the line: GPS noise puts who waits there on either side. */
const LINE_KM = 0.05;
/** Without a point at the line the way since the mat is only extrapolated, so the first one may be this far (km) at most. */
const JOIN_KM = 1;
/** Only this part of the course is searched. In Barcelona no later part comes near it, so the block next to km 19 is no trap. */
const HEAD_KM = 2.5;
/** Further off the course (m) nobody is running the race. */
const NEAR_M = 50;
/** Not this far (km) out yet, everything behind the line is the way back into the block. */
const BACK_KM = 2;
/** Slower than this (seconds per km) is walking around, not the race. Same as MAX_PACE in course.ts. */
const WALK_PACE = 600;

/**
 * Wall time (ms) of the start mat, null while the positions do not show it. The runner has to have run runKm along the
 * first stretch since. Back at the line it starts anew: that was a warm-up. Rows before fromMs do not count.
 */
export function startPass(rows: readonly PositionRow[], course: CourseLine, fromMs: number, runKm: number): number | null {
  for (const source of SOURCES) {
    const at = passOf(rows.filter((r) => r.source === source), course, fromMs, runKm);
    if (at != null) return at;
  }
  return null;
}

function passOf(rows: readonly PositionRow[], course: CourseLine, fromMs: number, runKm: number): number | null {
  const local = makeLocal(course.route[0]);
  const end = course.km.findIndex((k) => k >= HEAD_KM);
  const head = course.route.slice(0, end < 0 ? undefined : end + 1).map((p) => local.toXY(p[0], p[1]));
  /** Closest place on the head of the course. km 0: behind the line. */
  const place = (r: PositionRow): { km: number; off: number } | null => {
    if (r.km != null) return { km: Number(r.km), off: 0 };
    if (r.lat == null || r.lng == null) return null;
    const [x, y] = local.toXY(r.lat, r.lng);
    let best = { km: 0, off: Infinity };
    for (let s = 1; s < head.length; s++) {
      const [ax, ay] = head[s - 1];
      const [dx, dy] = [head[s][0] - ax, head[s][1] - ay];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const off = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (off < best.off) best = { km: course.km[s - 1] + t * (course.km[s] - course.km[s - 1]), off };
    }
    return best;
  };

  const points = rows
    .map((r) => ({ at: Date.parse(r.recorded_at), r }))
    .filter((p) => p.at >= fromMs)
    .sort((a, b) => a.at - b.at);
  let mat: number | null = null;
  /** Last point at the line or behind it, and the first one after it. */
  let line: { at: number; km: number } | null = null;
  let first: { at: number; km: number; counts: boolean } | null = null;
  /** As far out as he has been. */
  let far = 0;
  for (const { at, r } of points) {
    const p = place(r);
    if (!p || (p.km > 0 && p.off > NEAR_M)) continue;
    if (p.km <= LINE_KM) {
      line = { at, km: p.km };
      first = null;
      // Anywhere behind the line is km 0 too, for example later in the race the street next to the start.
      if (p.off <= NEAR_M || far < BACK_KM) mat = null;
      continue;
    }
    far = Math.max(far, p.km);
    first ??= { at, km: p.km, counts: !!line || p.km <= JOIN_KM };
    const run = p.km - first.km;
    const pace = (at - first.at) / 1000 / run;
    if (!first.counts || !(run >= runKm) || pace > WALK_PACE) continue;
    const back = first.at - first.km * pace * 1000;
    mat = Math.round(line ? Math.max(back, line.at - line.km * pace * 1000) : back);
    first.counts = false;
  }
  return mat;
}
