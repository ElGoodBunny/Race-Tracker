// Whether telemetry arrives, for Dima in the settings (docs/tasks/060-claude-telemetrie-status.md).
// Reads only public.telemetry: what is there is exactly what the viewers get, whichever poller wrote it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fmtDay } from "../format";
import { LIVE_DELAY_S, LIVE_STALE_S, pickNewest, type TelemetryRow } from "./telemetry";

/** The window for the row count. */
export const RECENT_MIN = 10;
/** Older than this, the race page shows the estimate instead of the measurement. Same limit here. */
export const FRESH_S = LIVE_DELAY_S + LIVE_STALE_S;

type NewestRow = Pick<TelemetryRow, "recorded_at" | "source">;
export interface TelemetrySnapshot {
  /** Newest row of the source the race page follows (pickNewest), so the status names the same source. */
  newest: NewestRow | null;
  /** Rows with recorded_at in the last RECENT_MIN minutes. */
  recent: number;
}
export type TelemetryState = "arriving" | "stale" | "none" | "error";
export interface TelemetryStatus {
  state: TelemetryState;
  source: string | null;
  atMs: number | null;
  ageS: number | null;
  recent: number | null;
}

/** null means the query failed. */
export function telemetryStatus(snap: TelemetrySnapshot | null, nowMs: number): TelemetryStatus {
  if (!snap) return { state: "error", source: null, atMs: null, ageS: null, recent: null };
  if (!snap.newest) return { state: "none", source: null, atMs: null, ageS: null, recent: snap.recent };
  const atMs = Date.parse(snap.newest.recorded_at);
  // A clock a few seconds ahead must not show a negative age.
  const ageS = Math.max(0, Math.round((nowMs - atMs) / 1000));
  return { state: ageS <= FRESH_S ? "arriving" : "stale", source: snap.newest.source, atMs, ageS, recent: snap.recent };
}

/** The same snapshot from rows in memory, for the dev hook. */
export function snapshotFromRows(rows: readonly NewestRow[], nowMs: number): TelemetrySnapshot {
  const since = nowMs - RECENT_MIN * 60000;
  return { newest: pickNewest(rows, nowMs), recent: rows.filter((r) => Date.parse(r.recorded_at) >= since).length };
}

/**
 * Three small queries on the index (race_slug, recorded_at desc): the newest row, the count, and the fresh rows, from
 * which pickNewest takes the source the race page follows. null if one fails.
 */
export async function loadTelemetrySnapshot(client: SupabaseClient, slug: string, nowMs: number): Promise<TelemetrySnapshot | null> {
  const since = new Date(nowMs - RECENT_MIN * 60000).toISOString();
  const [newest, recent, fresh] = await Promise.all([
    client.from("telemetry").select("recorded_at, source").eq("race_slug", slug).order("recorded_at", { ascending: false }).limit(1),
    client.from("telemetry").select("id", { count: "exact", head: true }).eq("race_slug", slug).gte("recorded_at", since),
    client.from("telemetry").select("recorded_at, source").eq("race_slug", slug).gte("recorded_at", new Date(nowMs - FRESH_S * 1000).toISOString()).order("recorded_at", { ascending: false }).limit(PAGE),
  ]);
  if (newest.error || recent.error || fresh.error) return null;
  const rows = [...((newest.data ?? []) as NewestRow[]).slice(0, 1), ...((fresh.data ?? []) as NewestRow[])];
  return { newest: pickNewest(rows, nowMs), recent: recent.count ?? 0 };
}
/** Fresh rows of all sources fit easily: four sources, a row every few seconds, 90 s. */
const PAGE = 1000;

const SOURCES: Record<string, string> = {
  livetrack: "Garmin LiveTrack",
  connectiq: "Connect IQ",
  phone: "Handy",
  replay: "Replay (Probe)",
};
export const sourceName = (source: string) => SOURCES[source] ?? source;

export function fmtAge(s: number): string {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 2 * 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 86400)} Tage`;
}

export interface StatusText {
  headline: string;
  /** Colour of the dot. The headline says the same in words. */
  tone: "ok" | "warn" | "bad" | "idle";
  source: string;
  at: string;
  age: string;
  recent: string;
}

const EMPTY = "·";
const time = (ms: number, tz: string, seconds: boolean) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: tz, hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}) }).format(ms);
const dayKey = (ms: number, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(ms);

export function describeStatus(s: TelemetryStatus, tz: string, nowMs: number): StatusText {
  const today = s.atMs != null && dayKey(s.atMs, tz) === dayKey(nowMs, tz);
  const when = (seconds: boolean) => (s.atMs == null ? EMPTY : today ? time(s.atMs, tz, seconds) : `${fmtDay(s.atMs, tz)}, ${time(s.atMs, tz, seconds)}`);
  const headline =
    s.state === "arriving"
      ? "Kommt an."
      : s.state === "stale"
        ? `Seit ${when(false)} Uhr kommt nichts mehr.`
        : s.state === "none"
          ? "Noch nichts angekommen."
          : "Lässt sich gerade nicht abrufen.";
  const tone = s.state === "arriving" ? "ok" : s.state === "stale" ? "warn" : s.state === "error" ? "bad" : "idle";
  return {
    headline,
    tone,
    source: s.source ? sourceName(s.source) : EMPTY,
    at: when(true),
    age: s.ageS == null ? EMPTY : fmtAge(s.ageS),
    recent: s.recent == null ? EMPTY : s.recent.toLocaleString("de-DE"),
  };
}
