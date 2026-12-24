import type { SupabaseClient } from "@supabase/supabase-js";

// Browser client. Resolves null when env vars are missing or the library does not load, so the static page
// still renders (course, map, simulation) without a backend.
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

/** Waits before the second and third try of the download. The components ask once, so a short drop must not leave them without data. */
const RETRY_MS = [2000, 5000];

async function withRetry<T>(load: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await load();
    } catch (e) {
      if (i >= RETRY_MS.length) throw e;
      await new Promise((r) => setTimeout(r, RETRY_MS[i]));
    }
  }
}

/** `load` is for tests. Fails only after three tries, and that failure is not kept: the next call starts again. */
export function loadSupabase(load: () => Promise<typeof import("@supabase/supabase-js")> = () => import("@supabase/supabase-js")): Promise<SupabaseClient | null> {
  if (client) return client;
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return (client = Promise.resolve(null));
  const mine: Promise<SupabaseClient | null> = afterLoad()
    .then(() => withRetry(load))
    .then(({ createClient }) => createClient(url, key))
    .catch(() => {
      if (client === mine) client = undefined;
      return null;
    });
  client = mine;
  return mine;
}
