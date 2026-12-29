// The two connections of a race page: race row, spots, pinboard and checkpoints, and the telemetry of the watch.
// Reads only. Security comes from RLS, nothing here checks rights.
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { emptyState, onReturn, type CheckpointRow, type LiveState, type MessageRow, type RaceRow, type SpotRow } from "./supabase";
import type { TelemetryRow } from "./telemetry";

/** Waits before loading again after a failed load. The last one repeats. */
const RELOAD_RETRY_MS = [3000, 10_000, 30_000];
/** Wait before a new channel after the server closed the old one: the longest wait of supabase-js between its own attempts. */
const REOPEN_MS = 10_000;

type Table = "races" | "spots" | "messages" | "checkpoints";
export interface Change {
  table: Table;
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  /** On DELETE only the primary key, Realtime sends no more without replica identity full. */
  old: Record<string, unknown>;
}

/** Pinboard length, as in the legacy page. */
export const MESSAGE_LIMIT = 120;

// Explicit columns: a new column does not reach the page until it is listed here.
const COLUMNS: Record<Table, string> = {
  races: "slug, runner_name, planned_start, actual_start, finished_at, target_sec, bib, start_block, distance_km, updated_at",
  spots: "id, race_slug, name, km, author_name, created_by, created_at",
  messages: "id, race_slug, body, km, author_name, created_by, created_at",
  checkpoints: "id, race_slug, km, src, net_sec, seen_at, author_name, created_by, created_at",
};

/** Postgres numeric can arrive as text, the page computes with numbers. */
const num = (v: unknown) => (v == null ? null : Number(v));
const race = (r: Record<string, unknown>) => ({ ...r, distance_km: Number(r.distance_km) }) as unknown as RaceRow;
const spot = (r: Record<string, unknown>) => ({ ...r, km: Number(r.km) }) as unknown as SpotRow;
const message = (r: Record<string, unknown>) => ({ ...r, km: num(r.km) }) as unknown as MessageRow;
const checkpoint = (r: Record<string, unknown>) => ({ ...r, km: Number(r.km) }) as unknown as CheckpointRow;

const byKm = <T extends { km: number; created_at: string; id: string }>(a: T, b: T) => a.km - b.km || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
const newestFirst = (a: MessageRow, b: MessageRow) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);

/** Insert or replace by id, or remove. Rows of another race are ignored. */
function upsert<T extends { id: string; race_slug: string }>(list: T[], c: Change, slug: string, make: (r: Record<string, unknown>) => T): T[] {
  if (c.eventType === "DELETE") return list.filter((x) => x.id !== c.old.id);
  const row = make(c.new);
  if (row.race_slug !== slug) return list;
  return [...list.filter((x) => x.id !== row.id), row];
}

/** One Realtime change into the state. Pure, so the order of events and doubles can be tested. */
export function applyChange(state: LiveState, slug: string, c: Change): LiveState {
  switch (c.table) {
    case "races":
      if (c.eventType === "DELETE") return c.old.slug === slug ? { ...state, race: null } : state;
      return c.new.slug === slug ? { ...state, race: race(c.new) } : state;
    case "spots":
      return { ...state, spots: upsert(state.spots, c, slug, spot).sort(byKm) };
    case "messages":
      return { ...state, messages: upsert(state.messages, c, slug, message).sort(newestFirst).slice(0, MESSAGE_LIMIT) };
    case "checkpoints":
      return { ...state, checkpoints: upsert(state.checkpoints, c, slug, checkpoint).sort(byKm) };
  }
}

async function load(client: SupabaseClient, slug: string): Promise<Omit<LiveState, "status">> {
  const [r, s, m, c] = await Promise.all([
    client.from("races").select(COLUMNS.races).eq("slug", slug).maybeSingle(),
    client.from("spots").select(COLUMNS.spots).eq("race_slug", slug),
    client.from("messages").select(COLUMNS.messages).eq("race_slug", slug).order("created_at", { ascending: false }).limit(MESSAGE_LIMIT),
    client.from("checkpoints").select(COLUMNS.checkpoints).eq("race_slug", slug),
  ]);
  const error = r.error ?? s.error ?? m.error ?? c.error;
  if (error) throw error;
  const rows = (d: unknown) => (d ?? []) as Record<string, unknown>[];
  return {
    race: r.data ? race(r.data as unknown as Record<string, unknown>) : null,
    spots: rows(s.data).map(spot).sort(byKm),
    messages: rows(m.data).map(message).sort(newestFirst),
    checkpoints: rows(c.data).map(checkpoint).sort(byKm),
  };
}

/**
 * Loads the race and follows its changes. onState gets a new state object on every change.
 * Loading starts once the channel is subscribed and again after every reconnect, so nothing missed while offline
 * stays missing. A failed load repeats by itself while the channel stands. With a standing channel it also loads once
 * when tab or network come back (onReturn), without one the next SUBSCRIBED does. Changes that arrive while loading are
 * applied on top of the loaded rows, or of the last known ones if loading failed.
 * After CHANNEL_ERROR and TIMED_OUT supabase-js joins the same channel again and reports SUBSCRIBED. A channel the
 * server closed (CLOSED) it drops for good, so a new one opens here.
 * Returns the function that stops it.
 */
export function subscribeRace(client: SupabaseClient, slug: string, onState: (s: LiveState) => void): () => void {
  let state = emptyState();
  let stopped = false;
  let joined = false;
  /** Counts up only: a late answer of an old run never passes for the current one. */
  let run = 0;
  let loading = false;
  let pending: Change[] = [];
  let failures = 0;
  /** The next load or, without a channel, the next channel. */
  let timer: ReturnType<typeof setTimeout> | undefined;
  let channel: RealtimeChannel;
  /** Number of the channel that counts. A closed one can still report TIMED_OUT, that must not stop its successor. */
  let current = 0;
  const emit = (next: LiveState) => {
    state = next;
    if (!stopped) onState(state);
  };
  const onChange = (c: Change) => {
    if (stopped) return;
    if (loading) pending.push(c);
    else emit(applyChange(state, slug, c));
  };

  async function reload() {
    const mine = ++run;
    clearTimeout(timer);
    loading = true;
    pending = [];
    const rows = await load(client, slug).catch(() => null);
    if (mine !== run || stopped) return;
    let next: LiveState = { ...(rows ?? state), status: rows && joined ? "live" : "offline" };
    for (const c of pending) next = applyChange(next, slug, c);
    loading = false;
    pending = [];
    if (rows) failures = 0;
    // Without a channel the next SUBSCRIBED loads.
    else if (joined) timer = setTimeout(reload, RELOAD_RETRY_MS[Math.min(failures++, RELOAD_RETRY_MS.length - 1)]);
    emit(next);
  }

  function open() {
    const mine = ++current;
    channel = client.channel(`race:${slug}`);
    for (const table of ["races", "spots", "messages", "checkpoints"] as const) {
      const filter = table === "races" ? `slug=eq.${slug}` : `race_slug=eq.${slug}`;
      channel = channel.on("postgres_changes" as never, { event: "*", schema: "public", table, filter }, (p: Change) => onChange({ table, eventType: p.eventType, new: p.new ?? {}, old: p.old ?? {} }));
      // Realtime cannot filter DELETE: it carries only the key, so the filter above never matches one. Without a filter
      // deletes of every race arrive, applyChange drops the ids this race does not have (docs/tasks/025-claude-spots.md).
      if (table !== "races") channel = channel.on("postgres_changes" as never, { event: "DELETE", schema: "public", table }, (p: Change) => onChange({ table, eventType: "DELETE", new: {}, old: p.old ?? {} }));
    }
    channel.subscribe((status: string) => {
      if (stopped || mine !== current) return;
      joined = status === "SUBSCRIBED";
      if (joined) return void reload();
      clearTimeout(timer);
      if (status === "CLOSED") {
        current++;
        timer = setTimeout(open, REOPEN_MS);
      }
      emit({ ...state, status: "offline" });
    });
  }
  open();
  onState(state);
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

const TELEMETRY_COLUMNS = "recorded_at, source, km, lat, lng, hr, cadence, altitude, distance_m";

const PAGE = 1000;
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
