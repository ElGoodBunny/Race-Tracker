// Telemetry status in the settings (docs/tasks/060-claude-telemetrie-status.md): state, texts and the query.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LIVE_DELAY_S, LIVE_STALE_S } from "../src/lib/live/telemetry";
import {
  FRESH_S,
  RECENT_MIN,
  describeStatus,
  fmtAge,
  loadTelemetrySnapshot,
  snapshotFromRows,
  sourceName,
  telemetryStatus,
} from "../src/lib/live/telemetry-status";

const TZ = "Europe/Madrid";
// Sun 14.03.2027, 09:30:00 in Barcelona (UTC+1).
const NOW = Date.parse("2027-03-14T08:30:00Z");
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

describe("telemetryStatus", () => {
  it("without rows nothing has arrived yet", () => {
    const s = telemetryStatus({ newest: null, recent: 0 }, NOW);
    expect(s).toEqual({ state: "none", source: null, atMs: null, ageS: null, recent: 0 });
  });

  it("a fresh row means data arrives", () => {
    const s = telemetryStatus({ newest: { recorded_at: ago(12), source: "livetrack" }, recent: 120 }, NOW);
    expect(s).toEqual({ state: "arriving", source: "livetrack", atMs: NOW - 12000, ageS: 12, recent: 120 });
  });

  it("uses the same limit as the race page, after it the page shows the estimate", () => {
    expect(FRESH_S).toBe(LIVE_DELAY_S + LIVE_STALE_S);
    expect(telemetryStatus({ newest: { recorded_at: ago(FRESH_S), source: "replay" }, recent: 3 }, NOW).state).toBe("arriving");
    expect(telemetryStatus({ newest: { recorded_at: ago(FRESH_S + 1), source: "replay" }, recent: 3 }, NOW).state).toBe("stale");
  });

  it("a row from the future counts as age 0, not negative", () => {
    const s = telemetryStatus({ newest: { recorded_at: ago(-5), source: "phone" }, recent: 1 }, NOW);
    expect(s.ageS).toBe(0);
    expect(s.state).toBe("arriving");
  });

  it("a failed query is its own state", () => {
    expect(telemetryStatus(null, NOW)).toEqual({ state: "error", source: null, atMs: null, ageS: null, recent: null });
  });
});

describe("snapshotFromRows", () => {
  it("takes the newest row and counts the last ten minutes", () => {
    const rows = [
      { recorded_at: ago(RECENT_MIN * 60 + 1), source: "replay" },
      { recorded_at: ago(30), source: "livetrack" },
      { recorded_at: ago(RECENT_MIN * 60), source: "replay" },
      { recorded_at: ago(5), source: "livetrack" },
    ];
    expect(snapshotFromRows(rows, NOW)).toEqual({ newest: rows[3], recent: 3 });
    expect(snapshotFromRows([], NOW)).toEqual({ newest: null, recent: 0 });
  });
});

describe("texts", () => {
  it("names the sources", () => {
    expect(sourceName("livetrack")).toBe("Garmin LiveTrack");
    expect(sourceName("connectiq")).toBe("Connect IQ");
    expect(sourceName("phone")).toBe("Handy");
    expect(sourceName("replay")).toBe("Replay (Probe)");
    expect(sourceName("neu")).toBe("neu");
  });

  it("writes the age in s, min and h", () => {
    expect(fmtAge(0)).toBe("0 s");
    expect(fmtAge(59)).toBe("59 s");
    expect(fmtAge(60)).toBe("1 min");
    expect(fmtAge(3599)).toBe("59 min");
    expect(fmtAge(3600)).toBe("1 h 0 min");
    expect(fmtAge(2 * 86400 + 5)).toBe("2 Tage");
  });

  it("describes every state without exclamation marks", () => {
    const none = describeStatus(telemetryStatus({ newest: null, recent: 0 }, NOW), TZ, NOW);
    expect(none).toEqual({ headline: "Noch keine Telemetrie angekommen.", tone: "idle", source: "·", at: "·", age: "·", recent: "0" });

    const on = describeStatus(telemetryStatus({ newest: { recorded_at: ago(12), source: "livetrack" }, recent: 120 }, NOW), TZ, NOW);
    expect(on).toEqual({ headline: "Telemetrie kommt an.", tone: "ok", source: "Garmin LiveTrack", at: "09:29:48", age: "12 s", recent: "120" });

    const off = describeStatus(telemetryStatus({ newest: { recorded_at: ago(7 * 60), source: "livetrack" }, recent: 40 }, NOW), TZ, NOW);
    expect(off.headline).toBe("Seit 09:23 Uhr kommt nichts mehr.");
    expect(off.tone).toBe("warn");
    expect(off.age).toBe("7 min");

    const err = describeStatus(telemetryStatus(null, NOW), TZ, NOW);
    expect(err.headline).toBe("Der Status lässt sich gerade nicht abrufen.");
    expect(err.tone).toBe("bad");

    for (const d of [none, on, off, err]) expect(d.headline).not.toMatch(/!/);
  });

  it("adds the day when the newest row is not from today", () => {
    const old = describeStatus(telemetryStatus({ newest: { recorded_at: "2027-03-10T17:05:09Z", source: "replay" }, recent: 0 }, NOW), TZ, NOW);
    expect(old.headline).toBe("Seit Mi., 10.03., 18:05 Uhr kommt nichts mehr.");
    expect(old.at).toBe("Mi., 10.03., 18:05:09");
  });

  it("groups large counts like the rest of the page", () => {
    expect(describeStatus(telemetryStatus({ newest: { recorded_at: ago(1), source: "replay" }, recent: 1200 }, NOW), TZ, NOW).recent).toBe("1.200");
  });
});

describe("loadTelemetrySnapshot", () => {
  type Res = { data?: unknown; count?: number | null; error?: unknown };
  function fakeClient(newest: Res, recent: Res) {
    const calls: { select: string; opts?: unknown; filters: unknown[][] }[] = [];
    const client = {
      from(table: string) {
        expect(table).toBe("telemetry");
        return {
          select(cols: string, opts?: { head?: boolean }) {
            const call = { select: cols, opts, filters: [] as unknown[][] };
            calls.push(call);
            const res = opts?.head ? recent : newest;
            const q = {
              eq: (...a: unknown[]) => (call.filters.push(["eq", ...a]), q),
              gte: (...a: unknown[]) => (call.filters.push(["gte", ...a]), q),
              order: (...a: unknown[]) => (call.filters.push(["order", ...a]), q),
              limit: (...a: unknown[]) => (call.filters.push(["limit", ...a]), q),
              then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: res.data ?? null, count: res.count ?? null, error: res.error ?? null }).then(ok),
            };
            return q;
          },
        };
      },
    } as unknown as SupabaseClient;
    return { client, calls };
  }

  it("reads the newest row and the count of the last ten minutes of this race", async () => {
    const row = { recorded_at: ago(3), source: "livetrack" };
    const { client, calls } = fakeClient({ data: [row] }, { count: 42 });
    expect(await loadTelemetrySnapshot(client, "barcelona-2027", NOW)).toEqual({ newest: row, recent: 42 });
    expect(calls[0]).toEqual({
      select: "recorded_at, source",
      opts: undefined,
      filters: [["eq", "race_slug", "barcelona-2027"], ["order", "recorded_at", { ascending: false }], ["limit", 1]],
    });
    expect(calls[1]).toEqual({
      select: "id",
      opts: { count: "exact", head: true },
      filters: [["eq", "race_slug", "barcelona-2027"], ["gte", "recorded_at", ago(RECENT_MIN * 60)]],
    });
  });

  it("no rows is no error", async () => {
    const { client } = fakeClient({ data: [] }, { count: 0 });
    expect(await loadTelemetrySnapshot(client, "x", NOW)).toEqual({ newest: null, recent: 0 });
  });

  it("returns null when one of the queries fails", async () => {
    expect(await loadTelemetrySnapshot(fakeClient({ error: { message: "x" } }, { count: 1 }).client, "x", NOW)).toBeNull();
    expect(await loadTelemetrySnapshot(fakeClient({ data: [] }, { error: { message: "x" } }).client, "x", NOW)).toBeNull();
  });
});
