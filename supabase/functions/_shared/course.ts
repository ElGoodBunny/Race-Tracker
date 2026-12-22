// Position on the course and pace ahead, shared by the page (src/lib/replay.ts, view3d/world.ts, live/live-estimate.ts)
// and the Edge Function "milestones" (docs/tasks/081-claude-gaeste-push.md), so a mail shows the numbers of the page.
// No imports in this file on purpose: the Edge Function (Deno) imports it as it is.

type LatLng = [number, number];
/** The part of CourseData the projection needs. */
export interface CourseLine {
  route: LatLng[];
  km: number[];
}

const R = 6371000;

export interface Local {
  origin: LatLng;
  toXY(lat: number, lng: number): [number, number];
}

/** Equirectangular projection around `origin`. Keep the arithmetic as is: scene.json depends on it bit for bit. */
export function makeLocal(origin: LatLng): Local {
  const kx = (Math.cos((origin[0] * Math.PI) / 180) * Math.PI * R) / 180;
  const ky = (Math.PI * R) / 180;
  return { origin, toXY: (lat, lng) => [(lng - origin[1]) * kx, (lat - origin[0]) * ky] };
}

// GPS distance is always a bit longer than the official course, so every sample is projected
// onto the route to get the course km the rest of the app works with.

export interface ReplaySample {
  /** Seconds since start. */
  t: number;
  /** Course km (projected, monotonic). */
  km: number;
  lat: number;
  lng: number;
  hr: number | null;
  /** Steps per minute. */
  cad: number | null;
  alt: number | null;
}

export interface StreamInput {
  time: number[];
  location: LatLng[];
  heart_rate?: number[];
  /** Strava run cadence is per leg, multiply by 2 for steps per minute. */
  cadence?: number[];
  altitude?: number[];
}

const MAX_SPEED = 8; // m/s
const BACKTRACK_KM = 0.2;
/** A best match further off the route than this (m) means the window lost the runner. */
const FAR_M = 30;

/**
 * Project every sample onto the route. The search window follows the previous match,
 * so out-and-back sections and crossings resolve to the right side of the course.
 */
export function projectOnCourse(course: CourseLine, input: StreamInput, cadenceIsPerLeg = true): ReplaySample[] {
  const local = makeLocal(course.route[0]);
  const xy = (p: LatLng) => local.toXY(p[0], p[1]);
  const pts = course.route.map(xy);
  const out: ReplaySample[] = [];
  let seg = 1;
  let lastKm = 0;

  for (let i = 0; i < input.time.length; i++) {
    const [x, y] = xy(input.location[i]);
    // Nobody runs faster than 8 m/s. A match further ahead is capped at that, and every metre
    // beyond it counts like a metre off the route. So at a turn, where out and back lie on top
    // of each other, the way back only wins once the runner can really be there.
    const dt = i ? input.time[i] - input.time[i - 1] : 0;
    const maxKm = i === 0 ? Infinity : lastKm + (dt * MAX_SPEED) / 1000;
    let best = { cost: Infinity, km: lastKm, seg };
    const search = (from: number, to: number) => {
      for (let s = from; s <= to; s++) {
        const a = pts[s - 1];
        const b = pts[s];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len));
        const d = Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
        const raw = course.km[s - 1] + t * (course.km[s] - course.km[s - 1]);
        const km = Math.min(maxKm, raw);
        if (km < lastKm - BACKTRACK_KM) continue;
        const cost = d + (raw - km) * 1000;
        if (cost < best.cost) best = { cost, km, seg: s };
      }
    };
    search(Math.max(1, seg - 2), Math.min(pts.length - 1, seg + 12));
    // Live telemetry can start mid-race or come back after a hole: nothing close in the window, so search the whole course.
    if (best.cost > FAR_M) search(1, pts.length - 1);
    seg = best.seg;
    lastKm = Math.max(lastKm, best.km);
    const cad = input.cadence?.[i];
    out.push({
      t: input.time[i],
      km: Math.round(lastKm * 1000) / 1000,
      lat: input.location[i][0],
      lng: input.location[i][1],
      hr: input.heart_rate?.[i] ?? null,
      cad: cad == null ? null : cadenceIsPerLeg ? cad * 2 : cad,
      alt: input.altitude?.[i] ?? null,
    });
  }
  return out;
}

/** Up to 1 km the target pace counts, from 5 km on the measured one, in between it goes over. */
const PACE_FROM_KM = 1;
const PACE_FULL_KM = 5;
/** Points up to here are before the start mat or on it: the start button is pressed early or late by some seconds. */
const MAT_KM = 0.05;
/** The limits of estimate(). */
const MIN_PACE = 160;
const MAX_PACE = 600;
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
