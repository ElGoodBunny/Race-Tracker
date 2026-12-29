import type { SupabaseClient } from "@supabase/supabase-js";
import { onReturn } from "./live/supabase";

// Browser client. Resolves null when env vars are missing, so the static page still renders (course, map, simulation)
// without a backend.
// supabase-js is about 55 kB gzip. It loads only after the page stands (load event, then idle), so the first load
// stays small (docs/decisions/2026-12-02-bundle-supabase.md). All parts of the page share this one promise and client.
let client: Promise<SupabaseClient | null> | undefined;

/** On a slow network one hanging image or tile can hold the load event back for long: the live data must not wait for it. */
const LOAD_WAIT_MS = 3000;

/** Load event (at most LOAD_WAIT_MS), then the next idle moment of the browser. */
function afterLoad(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const idle = () => {
      if (done) return;
      done = true;
      if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 2000 });
      else setTimeout(resolve, 1);
    };
    if (document.readyState === "complete") idle();
    else {
      window.addEventListener("load", idle, { once: true });
      setTimeout(idle, LOAD_WAIT_MS);
    }
  });
}

/** Waits between two tries of the download, the last one repeats. The components ask once, so it never gives up. */
const RETRY_MS = [2000, 5000, 15_000, 30_000];
/** After this many failed tries the page says that nothing comes. */
const STUCK_TRIES = 3;

let stuck: () => void;
/** Resolves when the download has failed STUCK_TRIES times. It goes on trying, loadSupabase() stays pending meanwhile. */
export const supabaseStuck = new Promise<void>((resolve) => (stuck = resolve));

/** The wait before the next try. Tab or network coming back ends it. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      off();
      resolve();
    };
    const timer = setTimeout(done, ms);
    const off = onReturn(done);
  });
}

async function download<T>(load: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await load();
    } catch {
      if (i === STUCK_TRIES - 1) stuck();
      await wait(RETRY_MS[Math.min(i, RETRY_MS.length - 1)]);
    }
  }
}

/**
 * A request without an answer ends after this. The one for a new session matters most: an old session has run out on race
 * day, and until that request has ended supabase-js sends no other, so one that hangs would keep all race data away.
 */
const REQUEST_LIMIT_MS = 15_000;
const limited: typeof fetch = (input, init) => {
  // Not AbortSignal.timeout: Safari before 16 lacks it, and supabase-js would send a GET again after its TimeoutError.
  const limit = new AbortController();
  setTimeout(() => limit.abort(), REQUEST_LIMIT_MS);
  return fetch(input, { ...init, signal: init?.signal ?? limit.signal });
};

/** The library and the watchers of page.ts, which need the client anyway: they stay out of the first load that way. */
const parts = () => Promise.all([import("@supabase/supabase-js"), import("./live/watch")]).then(([library]) => library);

/** `load` is for tests. */
export function loadSupabase(load: () => Promise<typeof import("@supabase/supabase-js")> = parts): Promise<SupabaseClient | null> {
  if (client) return client;
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return (client = Promise.resolve(null));
  return (client = afterLoad()
    .then(() => download(load))
    .then(({ createClient }) => createClient(url, key, { global: { fetch: limited } }))
    // An address the library refuses: no better than none.
    .catch(() => null));
}
