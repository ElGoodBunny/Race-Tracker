// The camera at a landmark (docs/tasks/047-claude-kamera-wahrzeichen.md): from 450 m before a landmark with a model the
// follow camera turns to it and gets flatter, full from 300 to 150 m before, and is back behind the runner at the landmark.
// When the runner passes, the landmark stands beside the course and would hide the runner, so the moment ends there. This file says when and how much, camera.ts says how.

import type { Anchor } from "./camera";
import { sagradaParts } from "./landmarks";
import type { Track } from "./world";

/** Weight 0 until IN_KM before the landmark (km), 1 from IN_FULL_KM to OUT_KM before, 0 again at the landmark. */
const IN_KM = 0.45;
const IN_FULL_KM = 0.3;
const OUT_KM = 0.15;
const EPS = 1e-9;
/** The camera looks at a point this high (m), from this share of Rig.reach. Chosen so that runner and top of the Sagrada Família
 * (172.5 m) fit into the free area from 300 to 150 m before it, and no roof hides the runner's head (tests/moment.test.ts,
 * tests/sights.test.ts). */
const LIFT_M = 105;
const SHARE = 1.15;

/** Smoothstep: no kink where the weight starts and ends. */
const smooth = (t: number) => (t <= EPS ? 0 : t >= 1 - EPS ? 1 : t * t * (3 - 2 * t));

/** How much the camera looks at the landmark (0 to 1) with the runner at `km` and the landmark at `markKm`. */
export function momentWeight(km: number, markKm: number): number {
  const d = km - markKm;
  if (d <= -IN_KM + EPS || d >= -EPS) return 0;
  if (d < -IN_FULL_KM) return smooth((d + IN_KM) / (IN_KM - IN_FULL_KM));
  if (d <= -OUT_KM) return 1;
  return smooth(-d / OUT_KM);
}

/** The km of the course closest to scene point x, y (m). Courses up to 60 km, to the metre. */
export function landmarkKm(track: Track, x: number, y: number): number {
  const dist = (k: number) => {
    const p = track.at(k);
    return Math.hypot(p.x - x, p.y - y);
  };
  let best = 0;
  for (let k = 0; k <= 60; k += 0.01) if (dist(k) < dist(best)) best = k;
  let fine = best;
  for (let k = best - 0.01; k <= best + 0.01; k += 0.001) if (dist(k) < dist(fine)) fine = k;
  return fine;
}

/** Where the camera looks at a landmark, and its km on the course. The Sagrada Família: its Jesus tower. */
export interface Mark {
  x: number;
  y: number;
  km: number;
}

export function marksOf(list: readonly { key: string; ring: number[] }[], track: Track): Mark[] {
  return list.map((l) => {
    let [x, y] = [0, 0];
    const n = (l.ring.length - 2) / 2;
    for (let i = 0; i < l.ring.length - 2; i += 2) [x, y] = [x + l.ring[i] / n, y + l.ring[i + 1] / n];
    if (l.key === "sagrada-familia") ({ x, y } = sagradaParts(l.ring).find((p) => p.name === "jesus")!);
    return { x, y, km: landmarkKm(track, x, y) };
  });
}

/** The landmark the camera looks at with the runner at `km`, or none. */
export function lookAt(marks: readonly Mark[], km: number): Anchor["look"] {
  let best: Anchor["look"];
  for (const m of marks) {
    const weight = momentWeight(km, m.km);
    if (weight > 0 && (!best || weight > best.weight)) best = { x: m.x, y: m.y, weight, lift: LIFT_M, share: SHARE };
  }
  return best;
}
