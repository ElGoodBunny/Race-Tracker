// Live telemetry on the race page (docs/tasks/048-claude-live-client.md).
// Rows of public.telemetry become points in race time, the live source shows them with a fixed delay
// and never moves the runner back when late points arrive. Which watch or poller wrote the rows does not matter.
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { latLngAt, type CourseData } from "../course";
import { LIVE_LINE_S, projectOnCourse, type ReplaySample } from "../replay";
import { mixedSource, type CardAnchors, type MixOptions, type Sample } from "./source";
import { REOPEN_MS, onReturn } from "./supabase";

export interface TelemetryRow {
  recorded_at: string;
  source: string;
  km: number | null;
  lat: number | null;
  lng: number | null;
  hr: number | null;
  /** Steps per minute. */
  cadence: number | null;
  altitude: number | null;
  distance_m: number | null;
}

export const TELEMETRY_COLUMNS = "recorded_at, source, km, lat, lng, hr, cadence, altitude, distance_m";

/**
 * Provisional until the LiveTrack measurement (package 037): the view runs this many seconds behind the clock, so it
 * mostly interpolates between known points and shows real pulse and cadence instead of running on the estimate.
 */
export const LIVE_DELAY_S = 30;
/** Provisional like LIVE_DELAY_S: with the delay a measurement turns "geschätzt" after 30 + 60 = 90 s, the proposal of the architecture note. */
export const LIVE_STALE_S = 60;
/** Back from a gap the shown km fades over to the measured one within at least this distance (km), as in mixedSource. */
const BLEND_MIN_KM = 0.05;

const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Order of the sources while they are fresh (072): the watch first, the phone is the backup, the replay only a test. */
export const SOURCE_RANK = ["livetrack", "connectiq", "phone", "replay"];
/** A source is fresh while its newest row is at most this old: at the shown time younger than LIVE_STALE_S. */
const FRESH_MS = (LIVE_DELAY_S + LIVE_STALE_S) * 1000;
const rank = (source: string) => (SOURCE_RANK.includes(source) ? SOURCE_RANK.indexOf(source) : SOURCE_RANK.length);

/**
 * Newest row of the source the view follows at wall time nowMs: the first fresh one in SOURCE_RANK, without a fresh
 * one the source of the newest row. So the source does not jump with every row while watch and phone both write.
 */
export function pickNewest<T extends Pick<TelemetryRow, "recorded_at" | "source">>(rows: readonly T[], nowMs: number): T | null {
  const bySource = new Map<string, T>();
  let newest: T | null = null;
  for (const r of rows) {
    const t = Date.parse(r.recorded_at);
    const own = bySource.get(r.source);
    if (!own || t > Date.parse(own.recorded_at)) bySource.set(r.source, r);
    if (!newest || t > Date.parse(newest.recorded_at)) newest = r;
  }
  const fresh = [...bySource.values()].filter((r) => nowMs - Date.parse(r.recorded_at) <= FRESH_MS).sort((a, b) => rank(a.source) - rank(b.source));
  return fresh[0] ?? newest;
}

/**
 * Rows to points in race time (seconds since startMs), sorted, without rows before the start.
 * Only one source counts, the one pickNewest chooses at wall time nowMs, so a test replay and the real watch never mix.
 * When every row has a course km it is used, else the positions are projected onto the course like a recording.
 */
export function rowsToPoints(rows: readonly TelemetryRow[], startMs: number, course: CourseData, nowMs = Date.now()): ReplaySample[] {
  const chosen = pickNewest(rows, nowMs);
  return chosen ? sourcePoints(rows, chosen.source, startMs, course) : [];
}

/**
 * Points for the statistics (pulse, splits) at wall time nowMs (074). The view follows one source and fades when it
 * changes, the statistics would lose the race before the change that way: the pulse is gone once the phone takes over,
 * also after the finish, where the phone runs on longer than the watch. Here the best source in SOURCE_RANK counts and
 * the next one fills only its gaps longer than FRESH_MS, the same limit at which the view changes the source.
 * A test replay never mixes: chosen it stands alone, otherwise it is left out.
 */
export function statsPoints(rows: readonly TelemetryRow[], startMs: number, course: CourseData, nowMs = Date.now()): ReplaySample[] {
  const chosen = pickNewest(rows, nowMs);
  if (!chosen) return [];
  if (chosen.source === "replay") return sourcePoints(rows, "replay", startMs, course);
  const sources = [...new Set(rows.map((r) => r.source))].filter((s) => s !== "replay").sort((a, b) => rank(a) - rank(b));
  const end = (nowMs - startMs) / 1000;
  let out: ReplaySample[] = [];
  for (const source of sources) {
    const better = out;
    let i = 0;
    const filler = sourcePoints(rows, source, startMs, course).filter((p) => {
      while (i < better.length && better[i].t <= p.t) i++;
      return (better[i]?.t ?? end) - (better[i - 1]?.t ?? 0) > FRESH_MS / 1000;
    });
    out = [...better, ...filler].sort((a, b) => a.t - b.t);
  }
  return out;
}

/** The rows of one source as points, see rowsToPoints. */
function sourcePoints(rows: readonly TelemetryRow[], source: string, startMs: number, course: CourseData): ReplaySample[] {
  const own = rows
    .filter((r) => r.source === source)
    .map((r) => ({ t: (Date.parse(r.recorded_at) - startMs) / 1000, km: num(r.km), lat: num(r.lat), lng: num(r.lng), hr: num(r.hr), cad: num(r.cadence), alt: num(r.altitude) }))
    .filter((p) => p.t >= 0 && Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  if (own.length && own.every((p) => p.km != null)) {
    return own.map((p) => {
      const [lat, lng] = p.lat != null && p.lng != null ? [p.lat, p.lng] : latLngAt(course, p.km!);
      return { ...p, km: p.km!, lat, lng };
    });
  }
  const located = own.filter((p) => p.lat != null && p.lng != null);
  if (!located.length) return [];
  return projectOnCourse(
    course,
    {
      time: located.map((p) => p.t),
      location: located.map((p) => [p.lat!, p.lng!]),
      heart_rate: located.map((p) => p.hr as number),
      cadence: located.map((p) => p.cad as number),
      altitude: located.map((p) => p.alt as number),
    },
    false,
    LIVE_LINE_S,
  ).map((p) => ({ ...p, hr: p.hr ?? null, cad: p.cad ?? null, alt: p.alt ?? null }));
}

/** Race time the view shows at wall time nowMs: LIVE_DELAY_S behind, from the finish on the finish time. */
export function liveTime(nowMs: number, startMs: number, finishedMs: number | null): number {
  if (finishedMs != null) return Math.max(0, (finishedMs - startMs) / 1000);
  return Math.max(0, (nowMs - startMs) / 1000 - LIVE_DELAY_S);
}

/**
 * Whether the view shows the race live or the recording. From the start on it is live. After the finish it stays live
 * while telemetry rows or checkpoints carry the position, and until the rows have loaded at all, so a race without a
 * working watch does not flip to the demo of another race at the finish (revision 02.12.). Only an old race without
 * any data shows the recording again.
 */
export function showsLive(o: { started: boolean; finished: boolean; hasRows: boolean; rowsLoaded: boolean; anchors: boolean }): boolean {
  if (!o.started) return false;
  if (!o.finished) return true;
  return o.hasRows || !o.rowsLoaded || o.anchors;
}

export interface LiveSource {
  readonly duration: number;
  /**
   * New points known at shown time t. The shown km continues from where it was, without a step back.
   * The first points after none jump straight to the measured km, unless fadeIn says the estimate was on screen
   * before them (058: the page had loaded the telemetry, there was none, and checkpoints anchored the km).
   */
  setPoints(points: readonly ReplaySample[], t: number, fadeIn?: boolean): void;
  /** New inputs of the status card at shown time t (058). The shown km goes on from where it was, like setPoints. */
  setCard(card: CardAnchors | undefined, t: number): void;
  sampleAt(t: number): Sample;
}

/**
 * mixedSource for points that arrive while the view runs. mixedSource alone depends only on t and the points: when late
 * points fill a gap at once, its km would snap from the estimate to the measured one. Here the difference at the moment
 * of the change fades out over twice its size of measured distance, the same rule as in mixedSource: never back,
 * never faster than 1.5 times the runner.
 * Behind the newest point mixedSource only carries the km on: pulse, cadence and altitude of that point stay
 * while the data counts as measured, the HUD would show "k. A." next to "gemessen" otherwise.
 */
export function createLiveSource(options: MixOptions): LiveSource {
  let o = options;
  let points: readonly ReplaySample[] = [];
  let inner = mixedSource(points, o);
  let fade = { offset: 0, fromKm: 0, blendKm: BLEND_MIN_KM };
  let measured = false;
  let newest: ReplaySample | null = null;
  const sampleAt = (t: number): Sample => {
    let s = inner.sampleAt(t);
    if (newest && t > newest.t && s.quality === "measured") s = { ...s, hr: newest.hr, cad: newest.cad, alt: newest.alt };
    const w = fade.offset ? Math.max(0, 1 - (s.km - fade.fromKm) / fade.blendKm) : 0;
    if (w === 0) return s;
    const km = s.km + fade.offset * w;
    const [lat, lng] = latLngAt(o.course as CourseData, km);
    return { ...s, km, lat, lng };
  };
  /** New inner source, the difference to the km shown before fades out (none without one). */
  function rebuild(t: number, before: number | null) {
    inner = mixedSource(points, o);
    const now = inner.sampleAt(t).km;
    const offset = before == null ? 0 : before - now;
    fade = { offset, fromKm: now, blendKm: Math.max(BLEND_MIN_KM, 2 * Math.abs(offset)) };
  }
  return {
    get duration() {
      return inner.duration;
    },
    setPoints(next, t, fadeIn = false) {
      const before = measured || fadeIn ? sampleAt(t).km : null;
      // Another source takes over and its first point lies ahead of the shown time, for example the watch started on the
      // mat while the phone was already sending: until then the points before it carry the view, not a guess.
      const from = next[0]?.t ?? 0;
      points = measured && from > t ? [...points.filter((p) => p.t < from), ...next] : next;
      measured = points.length > 0;
      newest = points.reduce<ReplaySample | null>((a, p) => (!a || p.t > a.t ? p : a), null);
      rebuild(t, before);
    },
    setCard(card, t) {
      const before = sampleAt(t).km;
      o = { ...o, card };
      rebuild(t, before);
    },
    sampleAt,
  };
}

/**
 * What the view shows at time t. From the finish on the runner is at the line: the telemetry may stop short of it, and an
 * official net time counted from the planned start ends before the way does when the wave started later.
 */
export function liveSample(source: LiveSource, t: number, finished: boolean, course: Pick<CourseData, "route" | "km">): Sample {
  const s = source.sampleAt(t);
  if (!finished) return s;
  const km = course.km[course.km.length - 1];
  const [lat, lng] = latLngAt(course as CourseData, km);
  return { ...s, km, lat, lng };
}

const PAGE = 1000;
/** Waits before loading the history again after a failed page (revision 02.12.): the next SUBSCRIBED may be far off. */
const RELOAD_RETRY_MS = [3000, 10_000, 30_000];
const key = (r: TelemetryRow) => `${r.source}|${Date.parse(r.recorded_at)}`;

/**
 * Loads all telemetry of a race and follows new rows. onRows gets the full list on every change.
 * Own channel, not the one of watchRace: a row every few seconds must not redraw pinboard and spots.
 * Loads again after every reconnect, in pages, because PostgREST returns at most 1000 rows at once. Closed channel, tab
 * and network coming back: as in subscribeRace.
 */
export function watchTelemetry(client: SupabaseClient, slug: string, onRows: (rows: TelemetryRow[]) => void): () => void {
  const rows = new Map<string, TelemetryRow>();
  let stopped = false;
  let joined = false;
  let loading = false;
  let run = 0;
  /** The next load or, without a channel, the next channel. */
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let channel: RealtimeChannel;
  /** Number of the channel that counts. A closed one can still report TIMED_OUT, that must not stop its successor. */
  let current = 0;
  const emit = () => {
    if (!stopped) onRows([...rows.values()]);
  };
  async function reload() {
    const mine = ++run;
    clearTimeout(timer);
    loading = true;
    const loaded: TelemetryRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client.from("telemetry").select(TELEMETRY_COLUMNS).eq("race_slug", slug).order("recorded_at", { ascending: true }).range(from, from + PAGE - 1);
      if (mine !== run || stopped) return;
      if (error) {
        loading = false;
        // Without a channel the next SUBSCRIBED loads.
        if (joined) timer = setTimeout(() => void reload(), RELOAD_RETRY_MS[Math.min(failures++, RELOAD_RETRY_MS.length - 1)]);
        return;
      }
      loaded.push(...((data ?? []) as TelemetryRow[]));
      if (!data || data.length < PAGE) break;
    }
    loading = false;
    failures = 0;
    for (const r of loaded) rows.set(key(r), r);
    emit();
  }
  function open() {
    const mine = ++current;
    channel = client
      .channel(`telemetry:${slug}`)
      .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "telemetry", filter: `race_slug=eq.${slug}` }, (p: { new: TelemetryRow }) => {
        if (stopped || rows.has(key(p.new))) return;
        rows.set(key(p.new), p.new);
        emit();
      });
    channel.subscribe((status: string) => {
      if (stopped || mine !== current) return;
      joined = status === "SUBSCRIBED";
      if (joined) return void reload();
      clearTimeout(timer);
      if (status !== "CLOSED") return;
      current++;
      timer = setTimeout(open, REOPEN_MS);
    });
  }
  open();
  const offReturn = onReturn(() => {
    if (joined && !loading) void reload();
  });
  return () => {
    stopped = true;
    offReturn();
    clearTimeout(timer);
    client.removeChannel(channel);
  };
}
