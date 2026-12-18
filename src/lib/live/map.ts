// Live layer of the SVG course map (docs/tasks/034-claude-karte.md). The map is the fallback when the 3D view
// does not run (no WebGL, no scene.json). Pure geometry here, drawing in src/components/course-map.ts.
import { latLngAt, type CourseData, type LatLng } from "../course";

/** The part of the route already run: every passed route point, then the runner's position. Empty before the start. */
export function doneRoute(c: Pick<CourseData, "route" | "km">, km: number): LatLng[] {
  if (km <= 0) return [];
  const last = c.km[c.km.length - 1];
  if (km >= last) return c.route.slice();
  const pts: LatLng[] = [];
  for (let i = 0; i < c.km.length && c.km[i] < km; i++) pts.push(c.route[i]);
  pts.push(latLngAt(c as CourseData, km));
  return pts;
}

/** The route from km a to km b, clamped to the course, cut exactly at both ends. Empty if nothing is left (Paket 053). */
export function routeBetween(c: Pick<CourseData, "route" | "km">, a: number, b: number): LatLng[] {
  const from = Math.max(c.km[0], a);
  const to = Math.min(c.km[c.km.length - 1], b);
  if (!(to > from)) return [];
  const pts: LatLng[] = [latLngAt(c as CourseData, from)];
  for (let i = 0; i < c.km.length; i++) if (c.km[i] > from && c.km[i] < to) pts.push(c.route[i]);
  pts.push(latLngAt(c as CourseData, to));
  return pts;
}
