// The two connections of a race page: race row, spots, pinboard and checkpoints, and the telemetry of the watch.
// Reads only. Security comes from RLS, nothing here checks rights. Loaded together with supabase-js (src/lib/supabase.ts).
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { watchers } from "./page";
import { emptyState, onReload, onReturn, type CheckpointRow, type LiveState, type MessageRow, type RaceRow, type SpotRow } from "./supabase";
import type { TelemetryRow } from "./telemetry";

// How often the page loads by itself, reasons and costs in docs/decisions/2026-12-29-nachladen.md.
/** First load when the channel is not there by then. A join takes a few round trips. */
const FIRST_POLL_MS = 3000;
/** Without a channel. The watch sends about every 30 s, so the newest point stays under the 90 s of LIVE_DELAY_S + LIVE_STALE_S. */
const POLL_MS = 15_000;
/** With a channel, which can stand and deliver nothing: 30 + 45 s stays under these 90 s too. */
const TELEMETRY_SAFETY_MS = 45_000;
/** The same for race row, spots, pinboard and checkpoints. */
const RACE_SAFETY_MS = 120_000;
/** A request can hang, for example while supabase-js waits for a new session. Shorter than POLL_MS. */
const LOAD_TIMEOUT_MS = 10_000;
/** Every wait is longer by a random share of up to this, so that all open pages do not load in the same second. */
const JITTER = 0.2;
/** Waits before loading again after a failed load. The last one repeats. */
const RELOAD_RETRY_MS = [3000, 10_000, 30_000];
/** Wait before a new channel after the server closed the old one: the longest wait of supabase-js between its own attempts. */
const REOPEN_MS = 10_000;

/**
 * Keeps a watch current. The channel makes it fast, the timer makes it sure: after every load exactly one timer waits for
 * the next, and only its length depends on the channel and on whether the load worked. It loads at once when the channel
 * is subscribed (again), so nothing missed in between stays missing, and when tab or network come back.
 * A dropped channel loads nothing by itself: all open pages would ask at the same moment. After CHANNEL_ERROR and
 * TIMED_OUT supabase-js joins the same channel again. A channel the server closed (CLOSED) it drops for good, so a new
 * one opens here.
 * `load` says whether it worked. `valid` turns false once a newer load or the stop has replaced it.
 */
function follow(client: SupabaseClient, topic: string, safetyMs: number, listen: (c: RealtimeChannel) => RealtimeChannel, load: (valid: () => boolean) => Promise<boolean>) {
  let joined = false;
  let loading = false;
  let failures = 0;
  /** Counts up only: a late answer of an old load never passes for the current one. */
  let run = 0;
  /** The next load. */
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  let channel: RealtimeChannel;
  /** Number of the channel that counts. A closed one can still report TIMED_OUT, that must not stop its successor. */
  let current = 0;

  async function reload() {
    const mine = ++run;
    const valid = () => mine === run;
    clearTimeout(timer);
    loading = true;
    let ok = false;
    try {
      ok = await load(valid);
    } finally {
      // Also when a part of the page throws on the new data: one bug there must not end the loading for good.
      if (valid()) {
        loading = false;
        failures = ok ? 0 : failures + 1;
        next();
      }
    }
  }
  function next(ms = failures ? RELOAD_RETRY_MS[Math.min(failures, RELOAD_RETRY_MS.length) - 1] : joined ? safetyMs : POLL_MS) {
    clearTimeout(timer);
    // Nobody looks at a hidden tab, and onReturn loads as soon as somebody does.
    timer = setTimeout(() => (typeof document !== "undefined" && document.hidden ? next() : void reload()), ms * (1 + JITTER * Math.random()));
  }
  function open() {
    const mine = ++current;
    channel = listen(client.channel(topic));
    channel.subscribe((status: string) => {
      if (mine !== current) return;
      const dropped = joined;
      joined = status === "SUBSCRIBED";
      if (joined) return void reload();
      // Only the drop itself: supabase-js reports every failed attempt after it too, they must not put the load off.
      if (dropped && !loading) next();
      if (status !== "CLOSED") return;
      current++;
      reopen = setTimeout(open, REOPEN_MS);
    });
  }
  next(FIRST_POLL_MS);
  open();
  const offReturn = onReturn(() => void reload());
  return {
    reload,
    stop() {
      run++;
      current++;
      offReturn();
      clearTimeout(timer);
      clearTimeout(reopen);
      client.removeChannel(channel);
    },
  };
}

/** Fails after LOAD_TIMEOUT_MS. The request itself goes on, its late answer counts for nothing. */
async function inTime<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(reject, LOAD_TIMEOUT_MS)));
  try {
    return await Promise.race([request, late]);
  } finally {
    clearTimeout(timer);
  }
}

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
 * Loads the race and follows its changes (follow()). onState gets a new state object on every change, a load without
 * news reports nothing. The status says how the last load went and nothing about the channel. Changes from the channel
 * show at once and are applied again on top of a load that was on its way then.
 * Returns the function that stops it.
 */
export function subscribeRace(client: SupabaseClient, slug: string, onState: (s: LiveState) => void): () => void {
  let state = emptyState();
  let stopped = false;
  /** Changes since the running load has started: its rows may be older. */
  let since: Change[] = [];
  const emit = (next: LiveState) => {
    state = next;
    onState(state);
  };
  const onChange = (c: Change) => {
    if (stopped) return;
    since.push(c);
    emit(applyChange(state, slug, c));
  };

  const { reload, stop } = follow(
    client,
    `race:${slug}`,
    RACE_SAFETY_MS,
    (channel) => {
      for (const table of ["races", "spots", "messages", "checkpoints"] as const) {
        const filter = table === "races" ? `slug=eq.${slug}` : `race_slug=eq.${slug}`;
        channel = channel.on("postgres_changes" as never, { event: "*", schema: "public", table, filter }, (p: Change) => onChange({ table, eventType: p.eventType, new: p.new ?? {}, old: p.old ?? {} }));
        // Realtime cannot filter DELETE: it carries only the key, so the filter above never matches one. Without a filter
        // deletes of every race arrive, applyChange drops the ids this race does not have (docs/tasks/025-claude-spots.md).
        if (table !== "races") channel = channel.on("postgres_changes" as never, { event: "DELETE", schema: "public", table }, (p: Change) => onChange({ table, eventType: "DELETE", new: {}, old: p.old ?? {} }));
      }
      return channel;
    },
    async (valid) => {
      since = [];
      const rows = await inTime(load(client, slug)).catch(() => null);
      if (!valid()) return false;
      const next: LiveState = rows ? since.reduce<LiveState>((s, c) => applyChange(s, slug, c), { ...rows, status: "live" }) : { ...state, status: "offline" };
      if (JSON.stringify(next) !== JSON.stringify(state)) emit(next);
      return !!rows;
    },
  );
  onState(state);
  const offReload = onReload(() => void reload());

  return () => {
    stopped = true;
    offReload();
    stop();
  };
}

const TELEMETRY_COLUMNS = "id, recorded_at, source, km, lat, lng, hr, cadence, altitude, distance_m";

/** PostgREST returns at most 1000 rows at once. */
const PAGE = 1000;
const key = (r: TelemetryRow) => `${r.source}|${Date.parse(r.recorded_at)}`;

/**
 * Loads all telemetry of a race and follows new rows (follow()). onRows gets the full list on every change.
 * Own channel, not the one of watchRace: a row every few seconds must not redraw pinboard and spots.
 * Every load goes on behind the highest id loaded before, so it costs little. By id and not by time, because the watch
 * sends rows late that are older than the newest known one.
 */
export function watchTelemetry(client: SupabaseClient, slug: string, onRows: (rows: TelemetryRow[]) => void): () => void {
  const rows = new Map<string, TelemetryRow>();
  let stopped = false;
  /** Highest id loaded. Rows from the channel do not count, one before them may have got lost. */
  let cursor = 0;
  /** Loaded rows onRows does not know yet. true at first: the page also needs to know that there are none. */
  let news = true;
  const { stop } = follow(
    client,
    `telemetry:${slug}`,
    TELEMETRY_SAFETY_MS,
    (channel) =>
      channel.on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "telemetry", filter: `race_slug=eq.${slug}` }, (p: { new: TelemetryRow }) => {
        if (stopped || rows.has(key(p.new))) return;
        rows.set(key(p.new), p.new);
        onRows([...rows.values()]);
      }),
    async (valid) => {
      for (;;) {
        const from = cursor;
        const answer = await inTime(client.from("telemetry").select(TELEMETRY_COLUMNS).eq("race_slug", slug).gt("id", from).order("id", { ascending: true }).limit(PAGE)).catch(() => null);
        if (!valid() || !answer || answer.error) return false;
        const page = (answer.data ?? []) as TelemetryRow[];
        // Kept page by page, so the next load goes on here when the one after fails.
        for (const r of page) {
          if (!rows.has(key(r))) news = true;
          rows.set(key(r), r);
          cursor = Math.max(cursor, r.id ?? 0);
        }
        if (page.length < PAGE || cursor === from) break;
      }
      if (news) onRows([...rows.values()]);
      news = false;
      return true;
    },
  );
  return () => {
    stopped = true;
    stop();
  };
}

watchers.race = subscribeRace;
watchers.rows = watchTelemetry;
