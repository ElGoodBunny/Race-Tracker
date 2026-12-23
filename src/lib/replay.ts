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
