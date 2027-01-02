// Settings and split entry (docs/tasks/032-claude-einstellungen.md): form checks, race time zone, split km,
// roles, writes and the magic link. Fake Supabase client, the rights themselves are covered in tests/rls.test.ts.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canFinish,
  checkSettings,
  checkSplit,
  deletableCheckpoints,
  deleteSplit,
  isoToLocal,
  localToIso,
  loadRole,
  loginRedirect,
  officialSplits,
  saveSettings,
  sendMagicLink,
  setRaceTimes,
  setSplit,
  splitKm,
  startExpired,
} from "../src/lib/live/admin";
import type { CheckpointRow } from "../src/lib/live/supabase";
import { raceWindow } from "../supabase/functions/_shared/phone";

const SLUG = "barcelona-2027";
type Row = Record<string, unknown>;
type Res = { data?: unknown; error?: Row | null };

/** Records every call. rpc answers come from `rpc` by function name, table writes from `write`. */
function fakeClient(opts: { rpc?: Record<string, Res>; write?: Res; otp?: Res } = {}) {
  const calls: { op: string; name: string; arg?: unknown; filter?: unknown }[] = [];
  const done = (r: Res | undefined) => Promise.resolve({ data: r?.data ?? null, error: r?.error ?? null });
  const client = {
    rpc(name: string, arg: unknown) {
      calls.push({ op: "rpc", name, arg });
      return done(opts.rpc?.[name]);
    },
    from(table: string) {
      return {
        update(row: Row) {
          return {
            eq(_c: string, v: string) {
              return {
                select() {
                  calls.push({ op: "update", name: table, arg: row, filter: v });
                  return done(opts.write);
                },
              };
            },
          };
        },
        delete() {
          return {
            eq(_c: string, id: string) {
              calls.push({ op: "delete", name: table, arg: id });
              return done(opts.write);
            },
          };
        },
      };
    },
    auth: {
      signInWithOtp(arg: unknown) {
        calls.push({ op: "otp", name: "signInWithOtp", arg });
        return done(opts.otp);
      },
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("race time zone", () => {
  it("reads a datetime-local value in the race time zone", () => {
    expect(localToIso("2027-03-14T08:30", "Europe/Madrid")).toBe("2027-03-14T07:30:00.000Z");
    expect(localToIso("2026-06-28T09:00", "Europe/Berlin")).toBe("2026-06-28T07:00:00.000Z");
  });
  it("writes it back the same way", () => {
    expect(isoToLocal("2027-03-14T07:30:00.000Z", "Europe/Madrid")).toBe("2027-03-14T08:30");
    expect(isoToLocal("2026-06-28T07:00:00+00:00", "Europe/Berlin")).toBe("2026-06-28T09:00");
  });
  it("rejects what is not a date", () => {
    expect(localToIso("", "Europe/Madrid")).toBeNull();
    expect(localToIso("morgen früh", "Europe/Madrid")).toBeNull();
  });
});

describe("checkSettings", () => {
  const ok = { runner: " Dima ", bib: " 1234 ", block: "", start: "2027-03-14T08:30", target: "3:15:00" };
  it("builds the races row, empty bib and block become null", () => {
    expect(checkSettings(ok, "Europe/Madrid")).toEqual({
      row: { runner_name: "Dima", bib: "1234", start_block: null, planned_start: "2027-03-14T07:30:00.000Z", target_sec: 11700 },
    });
  });
  it("puts each error at its field, with the limits of the database", () => {
    const r = checkSettings({ runner: "", bib: "x".repeat(13), block: "y".repeat(13), start: "", target: "12:00:00" }, "Europe/Madrid");
    expect(r).toEqual({
      errors: {
        runner: "Gib einen Namen ein.",
        bib: "Höchstens 12 Zeichen.",
        block: "Höchstens 12 Zeichen.",
        start: "Gib die geplante Startzeit ein.",
        target: "Zielzeit als h:mm:ss, zwischen 0:10:00 und 10:00:00.",
      },
    });
  });
  it("accepts a marathon target the legacy page refused", () => {
    expect("row" in checkSettings({ ...ok, target: "4:30:00" }, "Europe/Madrid")).toBe(true);
  });
});

describe("split entry", () => {
  it("cuts the km to three places so the finish stays inside the race", () => {
    expect(splitKm(21.0975)).toBe(21.097);
    expect(splitKm(42.195)).toBe(42.195);
    expect(splitKm(10)).toBe(10);
  });
  it("takes mm:ss or h:mm:ss", () => {
    expect(checkSplit("10", "52:30")).toEqual({ km: 10, netSec: 3150 });
    expect(checkSplit("21.0975", "1:41:07")).toEqual({ km: 21.097, netSec: 6067 });
    expect(checkSplit("10", "52")).toEqual({ error: "Zeit als mm:ss oder h:mm:ss." });
    expect(checkSplit("10", "1:70")).toEqual({ error: "Zeit als mm:ss oder h:mm:ss." });
    expect(checkSplit("10", "1:60:00")).toEqual({ error: "Zeit als mm:ss oder h:mm:ss." });
    expect(checkSplit("", "52:30")).toEqual({ error: "Wähl einen Punkt." });
  });
  const cp = (id: string, km: number, src: "official" | "seen", seen_at: string | null = null): CheckpointRow =>
    ({ id, race_slug: SLUG, km, src, net_sec: src === "official" ? 60 * km * 5 : null, seen_at, created_by: "u", created_at: "", author_name: "" }) as CheckpointRow;
  it("lists official splits by km, sightings stay out", () => {
    expect(officialSplits([cp("b", 10, "official"), cp("s", 7, "seen"), cp("a", 5, "official")]).map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("offers the admin the sightings of the guests too, the newest first, the crew only what RLS lets it delete", () => {
    const all = [cp("b", 10, "official"), cp("old", 30, "seen", "2027-03-14T08:00:00+00:00"), cp("new", 7, "seen", "2027-03-14T08:00:00.5+00:00"), cp("a", 5, "official")];
    expect(deletableCheckpoints(all, { admin: true, crew: false }).map((c) => c.id)).toEqual(["a", "b", "new", "old"]);
    expect(deletableCheckpoints(all, { admin: false, crew: true }).map((c) => c.id)).toEqual(["a", "b"]);
    expect(deletableCheckpoints(all, null).map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("loadRole", () => {
  it("asks both functions, signed in only", async () => {
    const { client, calls } = fakeClient({ rpc: { is_admin: { data: false }, is_crew: { data: true } } });
    expect(await loadRole(client, SLUG)).toEqual({ admin: false, crew: true });
    expect(calls.map((c) => [c.name, c.arg])).toEqual([["is_admin", undefined], ["is_crew", { slug: SLUG }]]);
  });
  it("counts an error as no role", async () => {
    const { client } = fakeClient({ rpc: { is_admin: { error: { code: "42501", message: "permission denied" } } } });
    expect(await loadRole(client, SLUG)).toEqual({ admin: false, crew: false });
  });
});

describe("writes", () => {
  it("updates the race row and treats zero rows as read only", async () => {
    const row = { runner_name: "Dima", bib: null, start_block: null, planned_start: "2027-03-14T07:30:00.000Z", target_sec: 11700 };
    const ok = fakeClient({ write: { data: [{ slug: SLUG }] } });
    expect(await saveSettings(ok.client, SLUG, row)).toEqual({});
    expect(ok.calls[0]).toEqual({ op: "update", name: "races", arg: row, filter: SLUG });
    const none = fakeClient({ write: { data: [] } });
    expect(await saveSettings(none.client, SLUG, row)).toEqual({ error: "Du hast hier nur Leserechte." });
  });
  it("sets start and finish together", async () => {
    const { client, calls } = fakeClient();
    expect(await setRaceTimes(client, SLUG, "2027-03-14T07:31:00.000Z", null)).toEqual({});
    expect(calls[0]).toEqual({ op: "rpc", name: "set_race_times", arg: { slug: SLUG, start_at: "2027-03-14T07:31:00.000Z", finish_at: null } });
  });
  it("sets and deletes official splits", async () => {
    const { client, calls } = fakeClient();
    expect(await setSplit(client, SLUG, 21.097, 6067)).toEqual({});
    expect(await deleteSplit(client, "id-1")).toEqual({});
    expect(calls).toEqual([
      { op: "rpc", name: "set_official_split", arg: { slug: SLUG, split_km: 21.097, split_net_sec: 6067 } },
      { op: "delete", name: "checkpoints", arg: "id-1" },
    ]);
  });
  it("passes refusals on as text", async () => {
    const { client } = fakeClient({ rpc: { set_race_times: { error: { code: "42501", message: "permission denied for race times" } } } });
    expect(await setRaceTimes(client, SLUG, null, null)).toEqual({ error: "Du hast hier nur Leserechte." });
  });
});

describe("startExpired", () => {
  const START = Date.parse("2027-03-14T07:30:00Z");
  const race = (actual_start: string | null, finished_at: string | null = null) => ({ planned_start: null, actual_start, finished_at });
  const pressed = race("2027-03-14T07:30:00+00:00");
  it("is the moment from which the server drops every point: 7 h after a pressed start without a finish", () => {
    expect(startExpired(pressed, START + 7 * 3600_000)).toBe(false);
    expect(startExpired(pressed, START + 7 * 3600_000 + 1)).toBe(true);
    expect(startExpired(pressed, START + 5 * 86400_000)).toBe(true);
    // The same border as in the function.
    const w = raceWindow(pressed)!;
    expect([startExpired(pressed, w.to), startExpired(pressed, w.to + 1)]).toEqual([false, true]);
  });
  it("also for a finish from before the planned start, left over from a rehearsal: that closes the window too", () => {
    const planned_start = "2027-03-14T07:30:00Z";
    const at = START + 1800_000;
    for (const actual_start of ["2027-03-13T11:30:00Z", null]) {
      const old = { planned_start, actual_start, finished_at: "2027-03-13T11:35:00Z" };
      expect(startExpired(old, at)).toBe(true);
      expect(raceWindow(old)!.to).toBeLessThan(START);
    }
    expect(startExpired({ planned_start, actual_start: planned_start, finished_at: "2027-03-14T11:15:00Z" }, at)).toBe(false);
  });
  it("is quiet before the start, after a finish and without a row", () => {
    const late = START + 5 * 86400_000;
    expect(startExpired(race(null), late)).toBe(false);
    expect(startExpired(race("2027-03-14T07:30:00Z", "2027-03-14T11:05:00Z"), late)).toBe(false);
    expect(startExpired(null, late)).toBe(false);
  });
});

describe("canFinish", () => {
  const START = Date.parse("2027-03-14T07:30:00Z");
  const race = (r: { actual_start?: string; finished_at?: string } = {}) => ({ planned_start: "2027-03-14T07:30:00Z", actual_start: null, finished_at: null, ...r });
  it("with a pressed start, until there is a finish", () => {
    expect(canFinish(race({ actual_start: "2027-03-14T07:25:00Z" }), START)).toBe(true);
    expect(canFinish(race({ actual_start: "2027-03-14T07:31:00Z", finished_at: "2027-03-14T11:15:00Z" }), START + 5 * 3600_000)).toBe(false);
    expect(canFinish(null, START)).toBe(false);
  });
  it("not with an expired start, a rehearsal from the day before would end the race with a time of 20 hours", () => {
    const old = race({ actual_start: "2027-03-13T11:30:00Z" });
    expect(startExpired(old, START)).toBe(true);
    expect(canFinish(old, START)).toBe(false);
    const { to } = raceWindow(race({ actual_start: "2027-03-14T07:31:00Z" }))!;
    expect([to, to + 1].map((now) => canFinish(race({ actual_start: "2027-03-14T07:31:00Z" }), now))).toEqual([true, false]);
  });
  it("without one from the planned start on, as long as the server takes positions, so the finish can close that window", () => {
    expect(canFinish(race(), START - 1)).toBe(false);
    expect(canFinish(race(), START)).toBe(true);
    const at = START + 13500_000;
    expect(canFinish(race(), at)).toBe(true);
    expect(raceWindow(race({ finished_at: new Date(at).toISOString() }))!.to).toBe(at);
    // Weeks later a stray tap would end the race of Hamburg with a time of 1400 hours.
    const { to } = raceWindow(race())!;
    expect([canFinish(race(), to), canFinish(race(), to + 1)]).toEqual([true, false]);
  });
});

describe("sendMagicLink", () => {
  it("never creates an account and comes back to this page", async () => {
    const { client, calls } = fakeClient();
    expect(await sendMagicLink(client, " dima@example.com ", "https://example.com/barcelona-2027#einstellungen")).toEqual({});
    expect(calls[0].arg).toEqual({ email: "dima@example.com", options: { shouldCreateUser: false, emailRedirectTo: "https://example.com/barcelona-2027#einstellungen" } });
  });
  it("passes the Turnstile token, Supabase checks it on this sign-in too", async () => {
    const { client, calls } = fakeClient();
    await sendMagicLink(client, "dima@example.com", "https://example.com/", "tok");
    expect((calls[0].arg as { options: Row }).options.captchaToken).toBe("tok");
  });
  it("reports a failed bot check", async () => {
    const { client } = fakeClient({ otp: { error: { code: "captcha_failed", message: "captcha protection: request disallowed" } } });
    expect(await sendMagicLink(client, "dima@example.com", "https://example.com/")).toEqual({ error: "Die Prüfung gegen Bots hat nicht geklappt. Bitte nochmal versuchen." });
  });
  it("says the same for unknown addresses", async () => {
    const { client } = fakeClient({ otp: { error: { code: "otp_disabled", message: "Signups not allowed for otp" } } });
    expect(await sendMagicLink(client, "fremd@example.com", "https://example.com/")).toEqual({});
  });
  it("checks the address at the field", async () => {
    const { client, calls } = fakeClient();
    expect(await sendMagicLink(client, "dima", "https://example.com/")).toEqual({ error: "Gib eine E-Mail-Adresse ein." });
    expect(calls).toEqual([]);
  });
});

describe("loginRedirect", () => {
  it("has no fragment: Supabase appends #access_token, a second # hides it from supabase-js", () => {
    expect(loginRedirect({ origin: "http://localhost:4322", pathname: "/barcelona-2027" })).toBe("http://localhost:4322/barcelona-2027");
    expect(loginRedirect({ origin: "https://example.com", pathname: "/hamburg-2026" })).not.toContain("#");
  });
});
