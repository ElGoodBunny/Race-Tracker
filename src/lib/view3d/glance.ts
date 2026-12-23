// A glance at the well-known buildings beside the course (sights.ts, docs/decisions/2026-12-23-wahrzeichen-barcelona.md).
// The follow camera looks down steeply, so on a phone they would lie outside the frame. Shortly before one of them the
// camera turns to it and gets flatter, but stays above the roofs, unlike at the Sagrada Família (moment.ts). It only does so
// where no house stands between the camera and the runner or the building.

import type { Building } from "./geometry";
import { landmarkKm } from "./moment";
import { FOLLOW_DIST_M, FOV_DEG, momentReach, type Anchor } from "./camera";
import type { Track } from "./world";

/** The camera at full weight: this flat, looking at a point this share of the building high, at most GLANCE_LIFT_M, from this
 * share of the distance at a landmark (Rig.reach), and at least the follow distance. */
export const GLANCE_TILT = (16 * Math.PI) / 180;
const LIFT_SHARE = 0.25;
const GLANCE_LIFT_M = 35;
const GLANCE_NEARER = 0.55;
/** Of a tower only the foot would be in the frame: from TALL_M up the camera stands farther back and looks higher, fully at
 * TOWER_M. Chosen so that on the phone the tip stays below the cards and the runner above the panel (tests/sights.test.ts). */
const [TALL_M, TOWER_M] = [50, 140];
const TOWER_SHARE = 1.1;
const TOWER_LIFT_M = 90;
/** Buildings farther from the course (m) get none. */
const NEAR_M = 170;
/** Comes from IN to FULL before the building (km), goes from OUT to END before it. */
const [IN_KM, FULL_KM, OUT_KM, END_KM] = [0.42, 0.28, 0.1, 0.02];
const STEP_KM = 0.02;
/** Steps over which it fades next to a stretch with a house in the way, and the shortest clear stretch worth it. */
const EASE_STEPS = 5;
const MIN_CLEAR = 6;
/** The runner is seen from the knees of the large figure up, a building when its upper half is. */
const HIP_M = 3;

export interface Sight {
  key: string;
  ring: number[];
  /** Height of the model (m). */
  top: number;
}

type P3 = [number, number, number];
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function insideRing(r: readonly number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  }
  return hit;
}

/** Whether a house stands in the line from a to b. */
function blocked(a: P3, b: P3, houses: readonly Building[]): boolean {
  const low = Math.min(a[2], b[2]);
  const reach = 100;
  const [x0, x1, y0, y1] = [Math.min(a[0], b[0]) - reach, Math.max(a[0], b[0]) + reach, Math.min(a[1], b[1]) - reach, Math.max(a[1], b[1]) + reach];
  const tall = houses.filter(({ h, ring: [x, y] }) => h > low && x > x0 && x < x1 && y > y0 && y < y1);
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
  for (let i = 1; i < n; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i) / n);
    if (tall.some((t) => t.h > z && insideRing(t.ring, x, y))) return true;
  }
  return false;
}

/** For every km the building to look at, or none, with the camera at Rig.reach. `buildings` without the blocks the models replace. */
export function glances(track: Track, buildings: readonly Building[], sights: readonly Sight[]): (km: number, reach?: number) => Anchor["look"] {
  // Buildings next to each other (the two towers at the Port Olímpic, the three chimneys) share one glance.
  const groups: { x: number; y: number; top: number; n: number }[] = [];
  for (const s of sights) {
    const n = (s.ring.length - 2) / 2;
    let [x, y] = [0, 0];
    for (let i = 0; i < 2 * n; i += 2) [x, y] = [x + s.ring[i] / n, y + s.ring[i + 1] / n];
    const g = groups.find((o) => Math.hypot(o.x - x, o.y - y) < 150);
    if (g) Object.assign(g, { x: (g.x * g.n + x) / (g.n + 1), y: (g.y * g.n + y) / (g.n + 1), top: Math.max(g.top, s.top), n: g.n + 1 });
    else groups.push({ x, y, top: s.top, n: 1 });
  }
  const n = Math.round((IN_KM - END_KM) / STEP_KM);
  const list = groups.flatMap(({ x, y, top }) => {
    const mark = landmarkKm(track, x, y);
    const at = track.at(mark);
    if (Math.hypot(at.x - x, at.y - y) > NEAR_M || mark <= END_KM) return [];
    const tall = smooth((top - TALL_M) / (TOWER_M - TALL_M));
    const lift = Math.min(GLANCE_LIFT_M, top * LIFT_SHARE) * (1 - tall) + TOWER_LIFT_M * tall;
    const share = GLANCE_NEARER + (TOWER_SHARE - GLANCE_NEARER) * tall;
    return [{ x, y, top, lift, share, from: mark - IN_KM, reach: 0, weights: [] as number[] }];
  });
  /** Weight at every step of the window, with the camera `dist` metres back. */
  const weigh = ({ x, y, top, lift, from }: (typeof list)[number], dist: number): number[] => {
    // No house farther from the building can stand in the way.
    const around = 1000 * IN_KM + NEAR_M + dist;
    const houses = buildings.filter(({ ring: r }) => Math.hypot(r[0] - x, r[1] - y) < around);
    const clear = Array.from({ length: n + 1 }, (_, i) => {
      const km = from + i * STEP_KM;
      if (km < 0) return false;
      const p = track.at(km);
      const heading = Math.atan2(y - p.y, x - p.x);
      const flat = dist * Math.cos(GLANCE_TILT);
      const eye: P3 = [p.x - Math.cos(heading) * flat, p.y - Math.sin(heading) * flat, lift + dist * Math.sin(GLANCE_TILT)];
      return !blocked([p.x, p.y, HIP_M], eye, houses) && !blocked(eye, [x, y, top * 0.6], houses);
    });
    const weights = clear.map(() => 0);
    for (let i = 0; i <= n; i++) {
      if (!clear[i]) continue;
      let j = i;
      while (j < n && clear[j + 1]) j++;
      if (j - i >= MIN_CLEAR) {
        for (let k = i; k <= j; k++) {
          const d = IN_KM - k * STEP_KM;
          // The ends of the window already fade by themselves.
          const edge = Math.min(i ? (k - i) / EASE_STEPS : 1, j < n ? (j - k) / EASE_STEPS : 1);
          weights[k] = Math.min(smooth(edge), smooth((IN_KM - d) / (IN_KM - FULL_KM)), smooth((d - END_KM) / (OUT_KM - END_KM)));
        }
      }
      i = j;
    }
    return weights;
  };
  return (km, reach = momentReach(FOV_DEG)) => {
    let best: Anchor["look"];
    for (const g of list) {
      const f = (km - g.from) / STEP_KM;
      if (f <= 0 || f >= n) continue;
      // The free area changes only with the window, so this runs once per building, when the runner comes near.
      if (g.reach !== reach) Object.assign(g, { reach, weights: weigh(g, Math.max(FOLLOW_DIST_M, reach * g.share)) });
      const i = Math.floor(f);
      const weight = g.weights[i] + (g.weights[i + 1] - g.weights[i]) * (f - i);
      if (weight > 0 && (!best || weight > best.weight)) best = { x: g.x, y: g.y, weight, tilt: GLANCE_TILT, lift: g.lift, share: g.share };
    }
    return best;
  };
}
