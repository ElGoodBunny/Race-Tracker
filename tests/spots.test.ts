// Cheering spots (docs/tasks/025-claude-spots.md): checks like the database, writes, ETA, own spots. Fake Supabase client.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SPOT_NAME_MAX, TAP_PX, addSpot, checkSpotKm, checkSpotName, countedCheckpoints, deleteSpot, isMine, kmRange, raceEstimate, spotEta, tapSpotKm } from "../src/lib/live/spots";
import type { CheckpointRow, RaceRow, SpotRow } from "../src/lib/live/supabase";

const SLUG = "barcelona-2027";
type Row = Record<string, unknown>;

function fakeClient(writeError?: Row) {
  const calls: { op: string; table: string; row?: unknown; arg?: unknown }[] = [];
  const result = () => Promise.resolve({ data: null, error: writeError ?? null });
  const client = {
    auth: {
      async signOut(arg: unknown) {
        calls.push({ op: "signOut", table: "", arg });
      },
    },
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

describe("checkSpotName", () => {
  it("trims and accepts 1 to 40 characters, like the check on spots.name", () => {
    expect(checkSpotName("  Alex & Sina mit Schild ")).toEqual({ name: "Alex & Sina mit Schild" });
    expect(checkSpotName("x".repeat(SPOT_NAME_MAX))).toEqual({ name: "x".repeat(40) });
  });
  it("rejects an empty or too long name with a text for the field", () => {
    expect(checkSpotName("   ")).toEqual({ error: "Gib deinem Spot einen Namen." });
    expect(checkSpotName("x".repeat(41))).toEqual({ error: "Höchstens 40 Zeichen." });
  });
});

describe("kmRange and checkSpotKm", () => {
  it("ends the slider at the last tenth inside the race, never past it", () => {
    expect(kmRange(42.195)).toEqual({ min: 0.3, max: 42.1 });
    expect(kmRange(21.1)).toEqual({ min: 0.3, max: 21.1 });
  });
  it("rounds to 0.1 km", () => {
    expect(checkSpotKm(9.04, 21.1)).toEqual({ km: 9 });
    expect(checkSpotKm(9.05, 21.1)).toEqual({ km: 9.1 });
    expect(checkSpotKm("12.37", 21.1)).toEqual({ km: 12.4 });
  });
  it("keeps the km inside the race, 42.19 on a marathon becomes 42.1 and not 42.2", () => {
    expect(checkSpotKm(42.19, 42.195)).toEqual({ km: 42.1 });
    expect(checkSpotKm(-3, 42.195)).toEqual({ km: 0.3 });
  });
  it("rejects what is not a number", () => {
    expect(checkSpotKm("abc", 21.1)).toEqual({ error: "Wähl einen Kilometer auf der Strecke." });
  });
});

describe("addSpot and deleteSpot", () => {
  it("inserts race, name and km only, author and owner come from the database", async () => {
    const { client, calls } = fakeClient();
    expect(await addSpot(client, SLUG, "Port Vell", 23.7)).toEqual({});
    expect(calls).toEqual([{ op: "insert", table: "spots", row: { race_slug: SLUG, name: "Port Vell", km: 23.7 } }]);
  });
  it("turns the spot limit into the known text", async () => {
    const { client } = fakeClient({ code: "P0001", message: "spot limit reached" });
    expect(await addSpot(client, SLUG, "Vierter", 5)).toEqual({ error: "Mehr als 3 Spots gehen nicht. Lösch einen, dann klappt es." });
  });
  it("without a profile the account is gone and the session goes too (docs/decisions/2027-01-01-loeschfrist.md)", async () => {
    const { client, calls } = fakeClient({ code: "P0001", message: "profile required" });
    expect(await addSpot(client, SLUG, "Port Vell", 23.7)).toEqual({ error: "Setz zuerst deinen Namen." });
    expect(calls).toContainEqual({ op: "signOut", table: "", arg: { scope: "local" } });
  });
  it("turns a km behind the finish into the known text", async () => {
    const { client } = fakeClient({ code: "23514", message: "km beyond race distance" });
    expect(await addSpot(client, SLUG, "Hinterm Ziel", 43)).toEqual({ error: "Dieser Punkt liegt hinter dem Ziel." });
  });
  it("deletes by id", async () => {
    const { client, calls } = fakeClient();
    expect(await deleteSpot(client, "s1")).toEqual({});
    expect(calls).toEqual([{ op: "delete", table: "spots", arg: "s1" }]);
  });
  it("reports a refused delete", async () => {
    const { client } = fakeClient({ code: "42501", message: "permission denied" });
    expect(await deleteSpot(client, "s1")).toEqual({ error: "Du hast hier nur Leserechte." });
  });
});

describe("isMine", () => {
  const spot = { created_by: "u1" } as SpotRow;
  it("is true only for the guest who created it", () => {
    expect(isMine(spot, "u1")).toBe(true);
    expect(isMine(spot, "u2")).toBe(false);
    expect(isMine(spot, null)).toBe(false);
    expect(isMine({ created_by: null } as SpotRow, null)).toBe(false);
  });
});

describe("raceEstimate and spotEta", () => {
  const START = Date.parse("2027-03-07T07:30:00Z");
  const content = { plannedStart: "2027-03-07T07:30:00Z", targetSec: 4 * 3600, distanceKm: 42.195 };
  const row = (r: Partial<RaceRow> = {}): RaceRow => ({ slug: SLUG, runner_name: "Dima", planned_start: null, actual_start: null, finished_at: null, target_sec: null, bib: null, start_block: null, distance_km: 42.195, updated_at: "", ...r });

  it("before the start: planned start plus the share of the target time", () => {
    const est = raceEstimate(null, [], content, START - 3600_000);
    expect(est.phase).toBe("pre");
    expect(spotEta(est, 21.0975)).toEqual({ passed: false, at: START + 2 * 3600_000 });
  });

  it("takes start and target from the database when they are set", () => {
    const start = START + 15 * 60_000;
    const est = raceEstimate(row({ planned_start: new Date(start).toISOString(), target_sec: 3 * 3600 }), [], content, START);
    expect(spotEta(est, 42.195)).toEqual({ passed: false, at: start + 3 * 3600_000 });
  });

  it("falls back to the content file when the database has no start or target", () => {
    const est = raceEstimate(row(), [], content, START - 1);
    expect(spotEta(est, 42.195).at).toBe(START + 4 * 3600_000);
  });

  it("during the race: a spot behind the runner is passed, one ahead gets an arrival", () => {
    const est = raceEstimate(row({ actual_start: new Date(START).toISOString() }), [], content, START + 3600_000);
    expect(est.km).toBeGreaterThan(10);
    expect(spotEta(est, 5)).toEqual({ passed: true, at: null });
    const ahead = spotEta(est, 30);
    expect(ahead.passed).toBe(false);
    expect(ahead.at).toBeGreaterThan(START + 3600_000);
  });

  it("uses official splits and sightings like the legacy estimate", () => {
    const split: CheckpointRow = { id: "c1", race_slug: SLUG, km: 10, src: "official", net_sec: 3000, seen_at: null, author_name: "Dima", created_by: null, created_at: "" };
    const est = raceEstimate(row({ actual_start: new Date(START).toISOString() }), [split], content, START + 3000_000);
    expect(est.km).toBeCloseTo(10, 5);
    expect(spotEta(est, 15).at).toBe(START + 3000_000 + 5 * est.pace * 1000);
  });

  const pressed = row({ actual_start: new Date(START).toISOString() });
  const cp = (km: number, src: "official" | "seen", sec: number, enteredMs = START + sec * 1000): CheckpointRow => ({ id: `${src}${km}`, race_slug: SLUG, km, src, net_sec: src === "official" ? sec : null, seen_at: src === "seen" ? new Date(START + sec * 1000).toISOString() : null, author_name: "Anna", created_by: null, created_at: new Date(enteredMs).toISOString() });

  it("a sighting at the finish does not end the race, any guest can send one past the page", () => {
    for (const km of [42.145, 42.19, 42.195]) {
      expect(raceEstimate(pressed, [cp(km, "seen", 600)], content, START + 720_000), String(km)).toMatchObject({ phase: "run", last: null });
      expect(raceEstimate(row(), [cp(km, "seen", 600)], content, START + 720_000), String(km)).toMatchObject({ phase: "run", last: null });
    }
    // The last tenth the page itself offers still counts, and so does the official time.
    expect(raceEstimate(pressed, [cp(42.1, "seen", 14300)], content, START + 14360_000)).toMatchObject({ phase: "arriving", last: { km: 42.1 } });
    expect(raceEstimate(pressed, [cp(42.195, "official", 14400)], content, START + 14500_000)).toMatchObject({ phase: "done", netSec: 14400 });
  });

  describe("official split left over from a rehearsal", () => {
    const DAY = 86400_000;
    const old = cp(10, "official", 3000, START - 3 * DAY);
    it("does not count on race day, with and without a pressed start", () => {
      expect(raceEstimate(row(), [old], content, START + 3600_000).last).toBeNull();
      expect(raceEstimate(pressed, [old], content, START + 3600_000).last).toBeNull();
      expect(countedCheckpoints(pressed, [old, cp(5, "official", 1700)], content).map((c) => c.km)).toEqual([5]);
      expect(raceEstimate(pressed, [cp(42.195, "official", 3600, START - DAY)], content, START + 3700_000).phase).toBe("run");
    });
    it("counts during the rehearsal itself", () => {
      const rehearsal = row({ actual_start: new Date(START - 3 * DAY).toISOString() });
      const split = cp(10, "official", 3000, START - 3 * DAY + 3010_000);
      expect(raceEstimate(rehearsal, [split], content, START - 3 * DAY + 3020_000).last).toMatchObject({ km: 10 });
    });
    it("splits of the race count, also entered days later or with a start pressed late", () => {
      expect(raceEstimate(pressed, [cp(10, "official", 3400, START + 9 * DAY)], content, START + 10 * DAY).last).toMatchObject({ km: 10 });
      // Pressed 40 min after the mat, the split at km 5 was there before.
      const late = row({ actual_start: new Date(START + 2400_000).toISOString(), planned_start: new Date(START).toISOString() });
      expect(countedCheckpoints(late, [cp(5, "official", 1600, START + 1700_000)], content)).toHaveLength(1);
    });
    it("a race with a result keeps all of them", () => {
      expect(countedCheckpoints(row(), [old], { ...content, netSec: 14400 })).toEqual([old]);
    });
  });

  it("after the finish every spot is passed", () => {
    const est = raceEstimate(row({ actual_start: new Date(START).toISOString(), finished_at: new Date(START + 4 * 3600_000).toISOString() }), [], content, START + 5 * 3600_000);
    expect(spotEta(est, 42)).toEqual({ passed: true, at: null });
  });
});

describe("spotEta without data", () => {
  it("knows no passed spot and no arrival, next to \"Keine Daten\" both would be made up", () => {
    const START = Date.parse("2027-03-07T07:30:00Z");
    const est = raceEstimate(null, [], { plannedStart: "2027-03-07T07:30:00Z", targetSec: 4 * 3600, distanceKm: 42.195 }, START + 8 * 3600_000);
    expect(est.phase).toBe("stale");
    expect(spotEta(est, 5)).toEqual({ passed: false, at: null });
    // The page sets the phase itself without a connection (components/live-estimate.ts), the estimate below still runs.
    const run = raceEstimate(null, [], { plannedStart: "2027-03-07T07:30:00Z", targetSec: 4 * 3600, distanceKm: 42.195 }, START + 3600_000);
    for (const km of [5, 30]) expect(spotEta({ ...run, phase: "stale" }, km), String(km)).toEqual({ passed: false, at: null });
  });
});

describe("raceEstimate with a result in the content file", () => {
  const START = Date.parse("2026-10-25T08:45:00Z");
  const content = { plannedStart: "2026-10-25T08:45:00Z", targetSec: 6000, distanceKm: 21.0975, netSec: 6425 };
  const row = (r: Partial<RaceRow> = {}): RaceRow => ({ slug: "hamburg-2026", runner_name: "Dima", planned_start: null, actual_start: null, finished_at: null, target_sec: null, bib: null, start_block: null, distance_km: 21.0975, updated_at: "", ...r });

  it("counts as finished at start plus the net time when the database has no finish", () => {
    const est = raceEstimate(row(), [], content, START + 40 * 86400_000);
    expect(est.phase).toBe("done");
    expect(est.netSec).toBe(6425);
    expect(est.finishAt).toBe(START + 6425_000);
  });
  it("prefers the finish from the database", () => {
    const fin = START + 6000_000;
    const est = raceEstimate(row({ finished_at: new Date(fin).toISOString() }), [], content, fin + 1);
    expect(est.netSec).toBe(6000);
  });
  it("is not finished before start plus the net time", () => {
    expect(raceEstimate(row(), [], content, START + 3600_000).phase).toBe("run");
  });
});

describe("tapSpotKm (docs/tasks/034-claude-karte.md)", () => {
  it("takes a tap close enough to the route, rounded like the slider", () => {
    expect(tapSpotKm({ km: 12.345, px: 10 }, 42.195)).toEqual({ km: 12.3 });
    expect(tapSpotKm({ km: 12.3, px: TAP_PX }, 42.195)).toEqual({ km: 12.3 });
  });
  it("ignores taps beside the route or with no route found", () => {
    expect(tapSpotKm({ km: 12.3, px: TAP_PX + 1 }, 42.195)).toBeNull();
    expect(tapSpotKm(null, 42.195)).toBeNull();
  });
  it("keeps the km inside the slider range at start and finish", () => {
    expect(tapSpotKm({ km: 0.05, px: 3 }, 42.195)).toEqual({ km: 0.3 });
    expect(tapSpotKm({ km: 42.195, px: 3 }, 42.195)).toEqual({ km: 42.1 });
  });
});
