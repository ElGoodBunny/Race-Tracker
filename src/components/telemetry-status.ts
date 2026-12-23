// Browser side of TelemetryStatus.astro (docs/tasks/060-claude-telemetrie-status.md).
// A small query every 30 s while the block is on screen, no Realtime: the count over a moving window needs a query
// anyway, and the status should show what is in the table, independent of whether Realtime delivers.
import {
  describeStatus,
  loadTelemetrySnapshot,
  snapshotFromRows,
  telemetryStatus,
  type TelemetrySnapshot,
} from "../lib/live/telemetry-status";
import type { TelemetryRow } from "../lib/live/telemetry";
import type { SupabaseClient } from "@supabase/supabase-js";
import { watchOnScreen } from "../lib/on-screen";
import { loadSupabase } from "../lib/supabase";

const POLL_MS = 30000;
/** The age counts on between two queries. */
const TICK_MS = 1000;

export function startTelemetryStatus(root: HTMLElement): void {
  const slug = root.dataset.slug!;
  const tz = root.dataset.tz || "Europe/Berlin";
  const $ = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;
  const pill = root.querySelector<HTMLElement>(".pill")!;
  const head = $("tstat-head");
  const fields = { source: $("tstat-source"), at: $("tstat-at"), age: $("tstat-age"), recent: $("tstat-recent") };
  let client: SupabaseClient | null = null;

  /** undefined: not loaded yet, null: the query failed. */
  let snap: TelemetrySnapshot | null | undefined;
  let fakeNow: number | null = null;
  let faked = false;
  let loading = false;
  let poll = 0;
  let tick = 0;

  function render() {
    if (snap === undefined) return;
    const now = fakeNow ?? Date.now();
    const t = describeStatus(telemetryStatus(snap, now), tz, now);
    // The pill is a live region: only a new state is announced, not every second.
    if (head.textContent !== t.headline) head.textContent = t.headline;
    pill.className = `pill caption-4 ${t.tone}`;
    for (const k of Object.keys(fields) as (keyof typeof fields)[]) fields[k].textContent = t[k];
  }

  async function load() {
    if (!client || faked || loading || document.hidden) return;
    loading = true;
    const result = await loadTelemetrySnapshot(client, slug, Date.now());
    loading = false;
    if (faked) return;
    snap = result;
    render();
  }

  function start() {
    if (poll) return;
    void load();
    poll = window.setInterval(load, POLL_MS);
    tick = window.setInterval(render, TICK_MS);
  }
  function stop() {
    window.clearInterval(poll);
    window.clearInterval(tick);
    poll = tick = 0;
  }

  // The first load may come before the client, then it runs once the client is there.
  void loadSupabase().then((c) => {
    client = c;
    if (poll) void load();
  });

  // Hidden (no admin, settings closed) or scrolled away: no queries.
  watchOnScreen(root, (on) => (on ? start() : stop()));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && poll) void load();
  });

  // Hook for checks and screenshots without a Supabase project: rows as if read from the table.
  Object.assign(window, {
    __telemetryStatus: {
      /** rows null shows the failed query. nowMs fixes the clock for screenshots. */
      set(rows: Pick<TelemetryRow, "recorded_at" | "source">[] | null, nowMs: number | null = null) {
        faked = true;
        fakeNow = nowMs;
        snap = rows ? snapshotFromRows(rows, nowMs ?? Date.now()) : null;
        // The settings stay hidden without a backend, open the way to the block.
        for (let el: HTMLElement | null = root; el; el = el.parentElement) el.hidden = false;
        render();
      },
    },
  });
}
