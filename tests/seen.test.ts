// "Ich sehe Dima gerade" (docs/tasks/026-claude-gesehen.md): which km, when, and the writes. Fake Supabase client.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Estimate, Phase } from "../src/lib/estimate";
import { deleteSighting, reportSeen, sightingKm } from "../src/lib/live/seen";

const SLUG = "barcelona-2027";
type Row = Record<string, unknown>;

function fakeClient(writeError?: Row) {
  const calls: { op: string; table: string; row?: unknown; arg?: unknown }[] = [];
  const result = () => Promise.resolve({ data: null, error: writeError ?? null });
  const client = {
    from(table: string) {
      return {
        insert(row: Row) {
          calls.push({ op: "insert", table, row });
          return result();
        },
        delete() {
          return {
            eq(_c: string, id: string) {
              calls.push({ op: "delete", table, arg: id });
              return result();
            },
          };
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const est = (phase: Phase, km: number) => ({ phase, km }) as Estimate;

describe("sightingKm", () => {
  const spot = [{ km: 12 }];
  it("is null before the start, after the finish and when the estimate is stale", () => {
    for (const phase of ["pre", "done", "stale"] as Phase[]) expect(sightingKm(est(phase, 12), spot)).toBeNull();
  });
  it("is null without an own spot near the estimate, a tap from elsewhere would confirm the estimate with itself", () => {
    expect(sightingKm(est("run", 12), [])).toBeNull();
    expect(sightingKm(est("run", 12), [{ km: 17.1 }, { km: 6.9 }])).toBeNull();
  });
  it("takes the km of the own spot within 5 km, the nearest of several", () => {
    expect(sightingKm(est("run", 12), [{ km: 16.9 }])).toBe(16.9);
    expect(sightingKm(est("run", 12), [{ km: 9.8 }, { km: 13 }, { km: 30 }])).toBe(13);
    expect(sightingKm(est("arriving", 42.1), [{ km: 41 }])).toBe(41);
  });
});

describe("reportSeen and deleteSighting", () => {
  it("inserts only race, km and src, the server sets time, author and owner", async () => {
    const { client, calls } = fakeClient();
    expect(await reportSeen(client, SLUG, 12.3)).toEqual({});
    expect(calls).toEqual([{ op: "insert", table: "checkpoints", row: { race_slug: SLUG, km: 12.3, src: "seen" } }]);
  });
  it("deletes by id", async () => {
    const { client, calls } = fakeClient();
    expect(await deleteSighting(client, "c1")).toEqual({});
    expect(calls).toEqual([{ op: "delete", table: "checkpoints", arg: "c1" }]);
  });
  it("turns database errors into the texts from errorText", async () => {
    const { client } = fakeClient({ code: "P0001", message: "rate limit exceeded" });
    expect(await reportSeen(client, SLUG, 12.3)).toEqual({ error: "Zu viele Aktionen auf einmal. Kurz warten." });
    const prof = fakeClient({ code: "P0001", message: "profile required" });
    expect(await reportSeen(prof.client, SLUG, 12.3)).toEqual({ error: "Setz zuerst deinen Namen." });
    const rls = fakeClient({ code: "42501", message: "new row violates row-level security policy" });
    expect(await deleteSighting(rls.client, "c1")).toEqual({ error: "Du hast hier nur Leserechte." });
  });
});
