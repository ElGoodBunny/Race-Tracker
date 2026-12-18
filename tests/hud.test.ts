// HUD rest (docs/tasks/065-claude-hud-rest.md): start time, last official split, live dot.
import { describe, expect, it } from "vitest";
import { headLine, lastOfficialSplit, liveDot, splitText, startText } from "../src/lib/live/hud";
import type { CheckpointRow } from "../src/lib/live/supabase";

const cp = (over: Partial<CheckpointRow>): CheckpointRow => ({ id: "x", race_slug: "r", km: 5, src: "official", net_sec: 1500, seen_at: null, author_name: "Dima", created_by: null, created_at: "2027-03-14T08:00:00Z", ...over });

describe("startText", () => {
  // Lisbon is one hour behind Berlin in March, so a missing time zone would show 08:30 instead of 07:30.
  it("shows the actual start in the time zone of the race", () => {
    expect(startText(Date.parse("2027-03-14T07:31:00Z"), "2027-03-14T07:30:00Z", "Europe/Lisbon")).toBe("Start 07:31");
    expect(startText(Date.parse("2027-03-14T07:31:00Z"), null, "Europe/Madrid")).toBe("Start 08:31");
  });

  it("falls back to the planned start and says so", () => {
    expect(startText(null, "2027-03-14T07:30:00Z", "Europe/Lisbon")).toBe("geplanter Start 07:30");
  });

  it("is empty without any start", () => {
    expect(startText(null, null, "Europe/Madrid")).toBe("");
    expect(startText(null, "kaputt", "Europe/Madrid")).toBe("");
    expect(startText(NaN, undefined, "Europe/Madrid")).toBe("");
  });
});

describe("headLine", () => {
  it("joins bib, block and start, leaving out what is missing", () => {
    expect(headLine("Startnummer 1234, Block C", "Start 08:31")).toBe("Startnummer 1234, Block C, Start 08:31");
    expect(headLine("", "Start 08:31")).toBe("Start 08:31");
    expect(headLine("Startnummer 1234", "")).toBe("Startnummer 1234");
    expect(headLine("", "")).toBe("");
  });
});

describe("lastOfficialSplit", () => {
  it("takes the official split furthest along the course", () => {
    const rows = [cp({ id: "a", km: 5, net_sec: 1500 }), cp({ id: "b", km: 15, net_sec: 4600 }), cp({ id: "c", km: 10, net_sec: 3050, created_at: "2027-03-14T09:00:00Z" })];
    expect(lastOfficialSplit(rows)).toEqual({ km: 15, netSec: 4600 });
  });

  it("ignores sightings and official rows without net time", () => {
    const rows = [cp({ km: 5, net_sec: 1500 }), cp({ km: 12, src: "seen", net_sec: null, seen_at: "2027-03-14T08:40:00Z" }), cp({ km: 10, net_sec: null })];
    expect(lastOfficialSplit(rows)).toEqual({ km: 5, netSec: 1500 });
  });

  it("is null without an official split", () => {
    expect(lastOfficialSplit([])).toBeNull();
    expect(lastOfficialSplit([cp({ src: "seen", net_sec: null })])).toBeNull();
  });

  it("takes the newer row when two share a km, a correction wins", () => {
    const rows = [cp({ id: "old", km: 10, net_sec: 3100, created_at: "2027-03-14T08:20:00Z" }), cp({ id: "new", km: 10, net_sec: 3050, created_at: "2027-03-14T08:25:00Z" })];
    expect(lastOfficialSplit(rows)).toEqual({ km: 10, netSec: 3050 });
  });
});

describe("splitText", () => {
  it("writes whole km without decimals and the net time", () => {
    expect(splitText({ km: 35, netSec: 10857 })).toBe("km 35 · 3:00:57");
    expect(splitText({ km: 21.0975, netSec: 6300 })).toBe("km 21,1 · 1:45:00");
    expect(splitText({ km: 5, netSec: 1500 })).toBe("km 5 · 25:00");
  });
});

describe("liveDot", () => {
  const on = { live: true, finished: false, done: false, measured: true };
  it("is on only while the race runs live with measured data", () => {
    expect(liveDot(on)).toBe(true);
  });

  it("is off in replay and demo, after the finish and on an estimate", () => {
    expect(liveDot({ ...on, live: false })).toBe(false);
    expect(liveDot({ ...on, finished: true })).toBe(false);
    expect(liveDot({ ...on, done: true })).toBe(false);
    expect(liveDot({ ...on, measured: false })).toBe(false);
  });
});
