// What the parts of one page share (docs/tasks/025-claude-spots.md): one Realtime connection per race and one guest.
// Pinboard, spots and the 3D view each watch the same state instead of opening their own channel.
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadGuest, type Guest } from "./guest";
import type { LiveState } from "./supabase";
import type { TelemetryRow } from "./telemetry";
import type { subscribeRace, watchTelemetry } from "./watch";

/** mayWrite of invite.ts, loaded with the first question: it is not part of the first load (bundle budget). A failed download locks nothing. */
export const mayWrite = (client: SupabaseClient, slug: string): Promise<boolean> =>
  import("./invite").then((m) => m.mayWrite(client, slug)).catch(() => true);

/** Filled by watch.ts, which loads together with supabase-js (src/lib/supabase.ts): whoever has a client has them too. */
export const watchers = {} as { race: typeof subscribeRace; rows: typeof watchTelemetry };

interface Watch<T> {
  last: { value: T } | null;
  listeners: Set<(v: T) => void>;
  stop: () => void;
}

/** One connection per client and race for all watchers on the page, opened by the first one. */
function shared<T>(open: (client: SupabaseClient, slug: string, cb: (v: T) => void) => () => void) {
  const watches = new WeakMap<SupabaseClient, Map<string, Watch<T>>>();
  return (client: SupabaseClient, slug: string, cb: (v: T) => void): (() => void) => {
    const byRace = watches.get(client) ?? new Map<string, Watch<T>>();
    watches.set(client, byRace);
    const listener = (v: T) => cb(v);
    const known = byRace.get(slug);
    if (known) {
      known.listeners.add(listener);
      if (known.last) cb(known.last.value);
    }
    const watch: Watch<T> = known ?? { last: null, listeners: new Set([listener]), stop: () => {} };
    if (!known) {
      byRace.set(slug, watch);
      watch.stop = open(client, slug, (value) => {
        watch.last = { value };
        for (const l of [...watch.listeners]) l(value);
      });
    }
    return () => {
      if (!watch.listeners.delete(listener) || watch.listeners.size) return;
      watch.stop();
      byRace.delete(slug);
    };
  };
}

/**
 * Follows a race like subscribeRace, but all watchers on the page share one channel.
 * A watcher that comes later gets the last state at once. The channel closes with the last watcher.
 * Returns the function that stops this watcher.
 */
export const watchRace = shared<LiveState>((...args) => watchers.race(...args));

/** The telemetry of a race like watchTelemetry, shared in the same way by the 3D view, the status card and the spots. */
export const watchRows = shared<TelemetryRow[]>((...args) => watchers.rows(...args));

export interface GuestStore {
  get(): Guest | null;
  /** The guest of an existing session, loaded once per page. Never signs in. */
  load(): Promise<Guest | null>;
  /** After a sign-in or a saved name. */
  set(g: Guest): void;
  on(cb: (g: Guest | null) => void): () => void;
}
const guests = new WeakMap<SupabaseClient, GuestStore>();

/** The guest of the page, the same for pinboard and spots: whoever signs in at one is signed in at the other. */
export function guestStore(client: SupabaseClient): GuestStore {
  const known = guests.get(client);
  if (known) return known;
  let guest: Guest | null = null;
  let touched = false;
  let loading: Promise<Guest | null> | null = null;
  const listeners = new Set<(g: Guest | null) => void>();
  // The session ended without a reload: the account is gone (dropGoneGuest), or the server refused to renew it.
  client.auth.onAuthStateChange((event) => {
    if (event !== "SIGNED_OUT") return;
    touched = true;
    guest = null;
    // A tick later, as in settings.ts: a listener may ask the database, and supabase-js is still busy with the session.
    setTimeout(() => listeners.forEach((l) => l(guest)), 0);
  });
  const store: GuestStore = {
    get: () => guest,
    load() {
      loading ??= loadGuest(client).then((g) => {
        // A sign-in while loading wins over the session read before it.
        if (touched) return guest;
        guest = g;
        for (const l of [...listeners]) l(guest);
        return guest;
      });
      return loading;
    },
    set(g) {
      touched = true;
      guest = g;
      for (const l of [...listeners]) l(guest);
    },
    on(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  guests.set(client, store);
  return store;
}
