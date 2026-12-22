// Which milestone a race has reached and what the push message says (docs/tasks/081-claude-gaeste-push.md).
// Lives here so the Edge Function bundles it, tests/milestones.test.ts tests it.

import { forecastPace, projectOnCourse, type CourseLine, type ReplaySample } from "./course.ts";

export interface MilestoneRace {
  slug: string;
  runner_name: string;
  actual_start: string;
  finished_at: string | null;
  target_sec: number | null;
  distance_km: number;
}
export interface MilestoneRow {
  recorded_at: string;
  source: string;
  km: number | null;
  lat: number | null;
  lng: number | null;
}
/** Official split, entered by Dima or the crew. */
export interface Split {
  km: number;
  net_sec: number;
  /** When it was entered. */
  created_at: string;
}
export interface Milestone {
  /** "start", "km5", "half", "finish". Key in public.push_sent. */
  id: string;
  km: number;
}
export interface Reached extends Milestone {
  /** Race time in seconds. */
  t: number;
  /** Seconds per km for the way ahead. */
  pace: number;
}

/** From here on the message asks for a word on the pinboard. Assumption, Dima has not named the km (22.12.). */
export const HARD_KM = 30;
/** Older than this a milestone is no news any more, for example after an outage. */
export const STALE_S = 30 * 60;
/** Same as in src/lib/live/live-estimate.ts: from here on the runner counts as arrived. */
const FINISH_GAP_KM = 0.05;
/** Same as in src/lib/live/splits.ts: a split this close to a point belongs to it. */
const MATCH_KM = 0.06;
/** Best source first, like SOURCE_RANK on the page. A test replay counts only when no real source wrote. */
const SOURCES = ["livetrack", "connectiq", "phone"];
/** Same as FRESH_MS in src/lib/live/telemetry.ts: in a longer gap of the better source the next one counts. */
const GAP_S = 90;
/** A split outside this pace (seconds per km) is a typo. */
const SPLIT_PACE = [160, 600];
/** The start button may come a little late, then an official split looks as if it came too early. */
const EARLY_MS = 5 * 60_000;

/** Every 5 km. In a marathon the half replaces km 20, two messages within 1.1 km would be one too many. */
export function milestones(distanceKm: number): Milestone[] {
  const marathon = distanceKm > 40;
  const out: Milestone[] = [{ id: "start", km: 0 }];
  for (let km = 5; km < distanceKm - 0.5; km += 5) out.push(marathon && km === 20 ? { id: "half", km: distanceKm / 2 } : { id: `km${km}`, km });
  return [...out, { id: "finish", km: distanceKm }];
}

/**
 * Points in race time from the start line on. The best source counts, the next one fills its gaps, like statsPoints on
 * the page: when the watch dies the phone goes on. Without the start line as first point a bad first position could
 * land anywhere on the course.
 */
export function racePoints(rows: readonly MilestoneRow[], startMs: number, course: CourseLine, nowMs: number): ReplaySample[] {
  const end = (nowMs - startMs) / 1000;
  const real = rows.some((r) => SOURCES.includes(r.source));
  let out: ReplaySample[] = [{ t: 0, km: 0, lat: course.route[0][0], lng: course.route[0][1], hr: null, cad: null, alt: null }];
  for (const source of real ? SOURCES : ["replay"]) {
    const better = out;
    let i = 0;
    const filler = sourcePoints(rows, source, startMs, course).filter((p) => {
      while (i < better.length && better[i].t <= p.t) i++;
      return p.t <= end && (better[i]?.t ?? end) - better[i - 1].t > GAP_S;
    });
    out = [...better, ...filler].sort((x, y) => x.t - y.t);
  }
  return out;
}

/** Points of one source. Rows with a course km keep it, else the positions are projected like on the page. */
function sourcePoints(rows: readonly MilestoneRow[], source: string, startMs: number, course: CourseLine): ReplaySample[] {
  const own = rows
    .filter((r) => r.source === source && Date.parse(r.recorded_at) > startMs)
    .map((r) => ({ ...r, t: (Date.parse(r.recorded_at) - startMs) / 1000 }))
    .sort((a, b) => a.t - b.t);
  if (own.length && own.every((r) => r.km != null)) return own.map((r) => ({ t: r.t, km: Number(r.km), lat: 0, lng: 0, hr: null, cad: null, alt: null }));
  const located = own.filter((r) => r.lat != null && r.lng != null);
  if (!located.length) return [];
  return projectOnCourse(course, { time: [0, ...located.map((r) => r.t)], location: [course.route[0], ...located.map((r): [number, number] => [r.lat!, r.lng!])] }).slice(1);
}

/** Race time at which the points pass km, null if they do not. */
function passTime(points: readonly ReplaySample[], km: number): number | null {
  const i = points.findIndex((p) => p.km >= km);
  if (i < 0) return null;
  const b = points[i];
  const a = points[i - 1];
  return a && b.km > a.km ? a.t + ((km - a.km) / (b.km - a.km)) * (b.t - a.t) : b.t;
}

/**
 * The newest milestone reached by now, or null when there is none or it is old news. Older ones are not made up for:
 * after a hole one message is enough. Only measured data counts (watch, phone, official splits, start and finish
 * button). Sightings do not: any guest can enter one, and a wrong one would wake everybody.
 */
export function newestMilestone(race: MilestoneRace, points: readonly ReplaySample[], splits: readonly Split[], nowMs: number): Reached | null {
  const startMs = Date.parse(race.actual_start);
  const now = (nowMs - startMs) / 1000;
  if (!(now >= 0)) return null;
  const known = points.filter((p) => p.t <= now);
  // Entered before it was run: left over from a rehearsal before the start was reset.
  const valid = splits.filter((s) => Date.parse(s.created_at) >= startMs + s.net_sec * 1000 - EARLY_MS && s.net_sec / s.km >= SPLIT_PACE[0] && s.net_sec / s.km <= SPLIT_PACE[1]);
  const targetPace = (race.target_sec ?? 0) / race.distance_km || 0;
  for (const m of milestones(race.distance_km).reverse()) {
    let t: number | null;
    const split = valid.find((s) => Math.abs(s.km - m.km) < MATCH_KM)?.net_sec;
    if (m.id === "start") t = 0;
    else if (m.id === "finish") t = race.finished_at ? (Date.parse(race.finished_at) - startMs) / 1000 : (split ?? passTime(known, m.km - FINISH_GAP_KM));
    else t = split ?? passTime(known, m.km);
    if (t == null || t > now) continue;
    if (now - t > STALE_S) return null;
    return { ...m, t, pace: forecastPace(known.filter((p) => p.t <= t), t, m.km, targetPace || (m.km ? t / m.km : 0)) };
  }
  return null;
}

const dur = (sec: number) => {
  const s = Math.round(sec);
  const p = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
};

export interface PushMessage {
  title: string;
  body: string;
  /** Path on the page the tap opens. */
  url: string;
  tag: string;
}

export function pushMessage(race: MilestoneRace, m: Reached, timezone: string): PushMessage {
  const name = race.runner_name;
  const clock = new Intl.DateTimeFormat("de-DE", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(Date.parse(race.actual_start) + (m.t + (race.distance_km - m.km) * m.pace) * 1000);
  const finish = `Ziel voraussichtlich um ${clock} Uhr.`;
  const page = `/${race.slug}`;
  // With the start time: after a false start the new message must not replace the old one silently.
  const tag = `${race.slug}-${m.id}-${Date.parse(race.actual_start)}`;
  if (m.id === "start") return { title: `${name} ist gestartet`, body: race.target_sec ? finish : "Verfolg das Rennen live.", url: `${page}#live`, tag };
  if (m.id === "finish") return { title: `${name} ist im Ziel`, body: `Zeit ${dur(m.t)}, noch nicht offiziell. Schreib ${name} was auf die Pinnwand.`, url: `${page}#pinnwand`, tag };
  const so = `${dur(m.t)} unterwegs, im Schnitt ${dur(m.t / m.km)} pro km. ${finish}`;
  const title = m.id === "half" ? `${name} hat die Hälfte geschafft` : `${name} ist bei km ${m.km}`;
  if (m.km < HARD_KM) return { title, body: so, url: `${page}#live`, tag };
  return { title, body: `Jetzt wird es hart. Schreib ${name} was auf die Pinnwand. ${finish}`, url: `${page}#pinnwand`, tag };
}
