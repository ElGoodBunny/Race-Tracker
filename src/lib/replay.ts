// Turns recorded activity streams (Strava, FIT, later live telemetry) into samples on the course.
// The projection lives in supabase/functions/_shared/course.ts, shared with the Edge Function "milestones" (081).

import type { ReplaySample } from "../../supabase/functions/_shared/course.ts";

export { LIVE_LINE_S, projectOnCourse, type ReplaySample, type StreamInput } from "../../supabase/functions/_shared/course.ts";

/** Sample at time t (seconds since start), linear between neighbours. */
export function sampleAt(samples: ReplaySample[], t: number): ReplaySample {
  if (t <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (samples[m].t <= t) lo = m;
    else hi = m;
  }
  const a = samples[lo];
  const b = samples[hi];
  const f = (t - a.t) / (b.t - a.t || 1);
  const mix = (p: number | null, q: number | null) => (p == null || q == null ? (p ?? q) : p + f * (q - p));
  return {
    t,
    km: a.km + f * (b.km - a.km),
    lat: a.lat + f * (b.lat - a.lat),
    lng: a.lng + f * (b.lng - a.lng),
    hr: mix(a.hr, b.hr),
    cad: mix(a.cad, b.cad),
    alt: mix(a.alt, b.alt),
  };
}

/** Getting ahead slower than this (m/s) means the point is stuck, not that the runner walks: his slowest real stretch in Hamburg is 1.4. */
const STALL_MS = 1;
/** Longer than this (s) it is a real stop and no hang. In Hamburg the point hangs for 14 s. */
const HANG_S = 15;

/**
 * The points without those that are stuck on the course. Out and back lie within a metre of each other at a turn, there
 * the projection can hold the km for a few seconds although the runner goes on (Hamburg km 17), and the figure would stop
 * and then hurry. Every point less than STALL_MS ahead of the last kept one is left out, the last one stays, and so do
 * all of a real stop. stretch: a demo on another course runs this many times longer than the recording, and so does the hang.
 */
export function withoutStalls(points: readonly ReplaySample[], stretch = 1): ReplaySample[] {
  const kept: ReplaySample[] = [];
  let stuck: ReplaySample[] = [];
  points.forEach((p, i) => {
    const last = kept.at(-1);
    if (last && i < points.length - 1 && (p.km - last.km) * 1000 < STALL_MS * (p.t - last.t)) return void stuck.push(p);
    if (last && p.t - last.t > HANG_S * stretch) kept.push(...stuck);
    stuck = [];
    kept.push(p);
  });
  return kept;
}
