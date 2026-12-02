import type { SupabaseClient } from "@supabase/supabase-js";

// Browser client. Resolves null when env vars are missing or the library does not load, so the static page
// still renders (course, map, simulation) without a backend.
// supabase-js is about 55 kB gzip. It loads only after the page stands (load event, then idle), so the first load
// stays small (docs/decisions/2026-12-02-bundle-supabase.md). All parts of the page share this one promise and client.
let client: Promise<SupabaseClient | null> | undefined;

/** Load event, then the next idle moment of the browser. */
function afterLoad(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(() => resolve(), { timeout: 2000 }) : setTimeout(resolve, 1));
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

export function loadSupabase(): Promise<SupabaseClient | null> {
  if (client) return client;
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  client =
    url && key
      ? afterLoad()
          .then(() => import("@supabase/supabase-js"))
          .then(({ createClient }) => createClient(url, key))
          .catch(() => null)
      : Promise.resolve(null);
  return client;
}
