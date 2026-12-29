// Live data of one race from Supabase: race row, spots, pinboard, checkpoints (docs/tasks/018-claude-datenschicht.md).
// Loading and following them is in watch.ts, which is not part of the first load.
import { errorText } from "./errors";

export interface RaceRow {
  slug: string;
  runner_name: string;
  planned_start: string | null;
  actual_start: string | null;
  finished_at: string | null;
  target_sec: number | null;
  bib: string | null;
  start_block: string | null;
  distance_km: number;
  updated_at: string;
}
export interface SpotRow {
  id: string;
  race_slug: string;
  name: string;
  km: number;
  author_name: string;
  created_by: string | null;
  created_at: string;
}
export interface MessageRow {
  id: string;
  race_slug: string;
  body: string;
  km: number | null;
  author_name: string;
  created_by: string | null;
  created_at: string;
}
export interface CheckpointRow {
  id: string;
  race_slug: string;
  km: number;
  src: "official" | "seen";
  net_sec: number | null;
  seen_at: string | null;
  author_name: string;
  created_by: string | null;
  created_at: string;
}
export interface LiveState {
  race: RaceRow | null;
  spots: SpotRow[];
  /** Newest first, at most MESSAGE_LIMIT. */
  messages: MessageRow[];
  checkpoints: CheckpointRow[];
  /** How the last load went. "offline": it failed, the data is the last known. */
  status: "loading" | "live" | "offline";
}

export const emptyState = (): LiveState => ({ race: null, spots: [], messages: [], checkpoints: [], status: "loading" });

const reloads = new Set<() => void>();
/** The open watches register here. Returns the function that takes it back. */
export function onReload(load: () => void): () => void {
  reloads.add(load);
  return () => void reloads.delete(load);
}
/** Loads the race at once. */
export const reloadRace = () => reloads.forEach((load) => load());

/**
 * What a write function answers. After a success the race loads again: without a channel that delivers, the own entry
 * would come with the next load only, and a load from before the write would bring a deleted row back.
 */
export function written(error: unknown): { error?: string } {
  if (error) return { error: errorText(error) };
  reloadRace();
  return {};
}

/** Tab and network often come back together, and people switch between two tabs quickly: that counts once. */
const RETURN_GAP_MS = 5000;

/**
 * Calls back when the tab is visible again or the device online again. On a phone the page sleeps in the background, and
 * the channel can look fine for half a minute after its connection died. Returns the function that stops it.
 */
export function onReturn(cb: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  let last = -Infinity;
  const back = () => {
    if (document.hidden || Date.now() - last < RETURN_GAP_MS) return;
    last = Date.now();
    cb();
  };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("online", back);
  return () => {
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("online", back);
  };
}
