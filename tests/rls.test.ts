// Runs the Supabase migration against an in-memory Postgres (PGlite) with a minimal auth stub
// and checks the row level security rules. No Supabase account needed.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fromOpenMeteo, toRows } from "../src/lib/live/weather";
import { MAX_RACE_MS } from "../supabase/functions/_shared/phone.ts";

const ADMIN = "11111111-1111-1111-1111-111111111111";
const GUEST = "22222222-2222-2222-2222-222222222222";
const OTHER = "33333333-3333-3333-3333-333333333333";
const CREW = "44444444-4444-4444-4444-444444444444"; // crew of hamburg-2026 only
const NOPROFILE = "55555555-5555-5555-5555-555555555555"; // signed in, but never set a display name
const RACE_KM = JSON.parse(readFileSync(new URL("../src/content/races/hamburg-2026.json", import.meta.url), "utf8")).distanceKm as number;
const db = new PGlite();

async function as(role: "anon" | "authenticated", uid: string | null, sql: string) {
  try {
    await db.exec(`reset role; set request.jwt.claim.sub='${uid ?? ""}'; set role ${role}; ${sql}`);
    return "ok";
  } catch (e) {
    return `denied: ${(e as Error).message.split("\n")[0]}`;
  } finally {
    await db.exec("reset role");
  }
}
const count = async (table: string) => (await db.query<{ c: number }>(`select count(*)::int c from public.${table}`)).rows[0].c;
/** Runs a query as the given user and returns the rows, or the error message. */
async function rowsAs<T>(role: "anon" | "authenticated", uid: string | null, sql: string): Promise<T[] | string> {
  try {
    await db.exec(`reset role; set request.jwt.claim.sub='${uid ?? ""}'; set role ${role}`);
    return (await db.query<T>(sql)).rows;
  } catch (e) {
    return `denied: ${(e as Error).message.split("\n")[0]}`;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, created_at timestamptz default now(), is_anonymous boolean not null default false);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create publication supabase_realtime;
    -- pg_cron, as far as the migrations use it
    create schema cron; create table cron.job(jobname text primary key, schedule text, command text);
    create function cron.schedule(job_name text, schedule text, command text) returns void language sql
      as $$ insert into cron.job values (job_name, schedule, command) $$;
    insert into auth.users values ('${ADMIN}'), ('${GUEST}'), ('${OTHER}'), ('${CREW}'), ('${NOPROFILE}');
    -- Like Supabase: every new function in public is executable by the API roles directly, not only via PUBLIC,
    -- and every new table is open to them unless its migration revokes that. RLS does the filtering.
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated;`);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  await db.exec(`insert into public.admins values ('${ADMIN}');
    insert into public.profiles (id, display_name) values ('${ADMIN}', 'Dima'), ('${GUEST}', 'Anna'), ('${OTHER}', 'Ben'), ('${CREW}', 'Carla');
    insert into public.races (slug, distance_km) values ('berlin-2027', 42.195);
    insert into public.race_crew (race_slug, user_id) values ('hamburg-2026', '${CREW}');`);
});

describe("row level security", () => {
  it("lets everyone read, but only signed-in users write", async () => {
    expect(await as("anon", null, "select * from public.races")).toBe("ok");
    expect(await as("anon", null, "insert into public.messages(race_slug, body) values ('hamburg-2026', 'hi')")).toMatch(/denied/);
    expect(await as("authenticated", GUEST, "insert into public.messages(race_slug, body) values ('hamburg-2026', 'Lauf!')")).toBe("ok");
  });

  it("blocks posting in someone else's name", async () => {
    expect(await as("authenticated", GUEST, `insert into public.messages(race_slug, body, created_by) values ('hamburg-2026', 'x', '${OTHER}')`)).toMatch(/denied/);
  });

  it("takes sightings and official splits only from admins and the crew of the race, without data of the watch they move the runner", async () => {
    const seen = (slug: string) => `insert into public.checkpoints(race_slug, km, src) values ('${slug}', 7.3, 'seen')`;
    // An own spot right there does not help, guests place it themselves.
    expect(await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Genau hier', 7.3)")).toBe("ok");
    for (const uid of [GUEST, OTHER, NOPROFILE]) expect(await as("authenticated", uid, seen("hamburg-2026")), uid).toMatch(/denied/);
    expect(await as("anon", null, seen("hamburg-2026"))).toMatch(/denied/);
    expect(await as("authenticated", CREW, seen("berlin-2027"))).toMatch(/row-level security/);
    expect(await as("authenticated", CREW, seen("hamburg-2026"))).toBe("ok");
    expect(await as("authenticated", ADMIN, seen("berlin-2027"))).toBe("ok");
    await db.exec("delete from public.spots where name = 'Genau hier'");
    expect(await as("authenticated", GUEST, "insert into public.checkpoints(race_slug, km, src, net_sec) values ('hamburg-2026', 5, 'official', 1500)")).toMatch(/denied/);
    expect(await as("authenticated", ADMIN, "insert into public.checkpoints(race_slug, km, src, net_sec) values ('hamburg-2026', 5, 'official', 1500)")).toBe("ok");
  });

  it("rejects malformed checkpoints", async () => {
    expect(await as("authenticated", CREW, "insert into public.checkpoints(race_slug, km, src, net_sec) values ('hamburg-2026', 5, 'seen', 100)")).toMatch(/check constraint/);
  });

  it("lets only admins change race state", async () => {
    await as("authenticated", GUEST, "update public.races set target_sec = 5000 where slug = 'hamburg-2026'");
    expect((await db.query<{ t: number }>("select target_sec t from public.races where slug = 'hamburg-2026'")).rows[0].t).toBe(6000);
    await as("authenticated", ADMIN, "update public.races set target_sec = 5400 where slug = 'hamburg-2026'");
    expect((await db.query<{ t: number }>("select target_sec t from public.races where slug = 'hamburg-2026'")).rows[0].t).toBe(5400);
  });

  it("lets users delete only their own messages, admins delete any", async () => {
    await as("authenticated", OTHER, "delete from public.messages");
    expect(await count("messages")).toBe(1);
    await as("authenticated", ADMIN, "delete from public.messages");
    expect(await count("messages")).toBe(0);
  });

  it("hides the admin list from guests", async () => {
    await db.exec(`set request.jwt.claim.sub='${GUEST}'; set role authenticated`);
    const n = (await db.query<{ c: number }>("select count(*)::int c from public.admins")).rows[0].c;
    await db.exec("reset role");
    expect(n).toBe(0);
  });

  it("lets only admins write telemetry, everyone reads it", async () => {
    const row = "('hamburg-2026', now(), 'phone', 5.2, 53.55, 9.96, 162, 172, 12)";
    const cols = "(race_slug, recorded_at, source, km, lat, lng, hr, cadence, altitude)";
    expect(await as("authenticated", GUEST, `insert into public.telemetry ${cols} values ${row}`)).toMatch(/denied/);
    expect(await as("authenticated", ADMIN, `insert into public.telemetry ${cols} values ${row}`)).toBe("ok");
    expect(await as("anon", null, "select hr from public.telemetry")).toBe("ok");
    expect(await as("authenticated", ADMIN, `insert into public.telemetry ${cols} values ('hamburg-2026', now(), 'phone', 5, 0, 0, 300, 0, 0)`)).toMatch(/check constraint/);
  });

  // Runs on messages: spots stop at 3 per guest since the Phase 1 migration, before the rate limit kicks in.
  it("rate limits guests to 10 inserts per table in 10 minutes", async () => {
    let last = "";
    for (let i = 0; i < 11; i++) last = await as("authenticated", OTHER, `insert into public.messages(race_slug, body) values ('berlin-2027', 'Nachricht ${i}')`);
    expect(last).toMatch(/rate limit/);
    expect(await as("authenticated", ADMIN, "insert into public.messages(race_slug, body) values ('berlin-2027', 'Admin')")).toBe("ok");
  });
});

// Phase 1 migration: schema gaps and decisions from docs/decisions/2026-11-12-architektur.md
describe("authors", () => {
  it("stores the display name from the profile, not from the client", async () => {
    expect(await as("authenticated", GUEST, "insert into public.messages(race_slug, body, author_name) values ('hamburg-2026', 'Hopp', 'Dima')")).toBe("ok");
    const rows = await db.query<{ a: string }>("select author_name a from public.messages where body = 'Hopp'");
    expect(rows.rows[0].a).toBe("Anna");
  });

  it("rejects writes from users without a display name", async () => {
    expect(await as("authenticated", NOPROFILE, "insert into public.messages(race_slug, body) values ('hamburg-2026', 'anonym')")).toMatch(/profile/);
  });

  it("keeps the author name when the owner edits a spot", async () => {
    await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Brücke', 4)");
    await as("authenticated", GUEST, "update public.spots set author_name = 'Dima', name = 'Brücke Nord' where name = 'Brücke'");
    const r = await db.query<{ a: string }>("select author_name a from public.spots where name = 'Brücke Nord'");
    expect(r.rows[0].a).toBe("Anna");
  });

  it("keeps posts when the account is deleted", async () => {
    await db.exec(`insert into auth.users values ('66666666-6666-6666-6666-666666666666');
      insert into public.profiles (id, display_name) values ('66666666-6666-6666-6666-666666666666', 'Gast weg')`);
    expect(await as("authenticated", "66666666-6666-6666-6666-666666666666", "insert into public.messages(race_slug, body) values ('hamburg-2026', 'Bleibt')")).toBe("ok");
    await db.exec("delete from auth.users where id = '66666666-6666-6666-6666-666666666666'");
    const r = await db.query<{ a: string; c: string | null }>("select author_name a, created_by c from public.messages where body = 'Bleibt'");
    expect(r.rows).toEqual([{ a: "Gast weg", c: null }]);
  });
});

describe("messages and sightings", () => {
  it("has no message kind any more and still rejects empty messages", async () => {
    expect(await rowsAs("anon", null, "select kind from public.messages")).toMatch(/denied/);
    expect(await as("authenticated", GUEST, "insert into public.messages(race_slug, body) values ('hamburg-2026', '   ')")).toMatch(/check constraint/);
  });

  it("stamps sightings with the server time, whatever the client sends", async () => {
    expect(await as("authenticated", CREW, "insert into public.checkpoints(race_slug, km, src, seen_at) values ('hamburg-2026', 8.1, 'seen', '2020-01-01')")).toBe("ok");
    expect(await as("authenticated", CREW, "insert into public.checkpoints(race_slug, km, src) values ('hamburg-2026', 8.2, 'seen')")).toBe("ok");
    const r = await db.query<{ old: number }>("select count(*)::int old from public.checkpoints where src = 'seen' and km in (8.1, 8.2) and seen_at < now() - interval '1 minute'");
    expect(r.rows[0].old).toBe(0);
    expect(await count("checkpoints")).toBeGreaterThan(0);
  });
});

describe("official splits", () => {
  const split = (km: number, sec: number, slug = "hamburg-2026") => `select public.set_official_split('${slug}', ${km}, ${sec})`;
  const splits = async (km: number) => (await db.query<{ n: number }>(`select net_sec n from public.checkpoints where race_slug = 'hamburg-2026' and src = 'official' and km = ${km}`)).rows.map((r) => r.n);

  it("keeps one official split per km, a second call corrects it", async () => {
    expect(await as("authenticated", ADMIN, split(10, 3000))).toBe("ok");
    expect(await as("authenticated", ADMIN, split(10, 2990))).toBe("ok");
    expect(await splits(10)).toEqual([2990]);
  });

  it("a correction gets the time of the correction, the milestones ignore splits from before the start", async () => {
    await db.exec("update public.checkpoints set created_at = '2026-01-01' where race_slug = 'hamburg-2026' and src = 'official' and km = 10");
    expect(await as("authenticated", CREW, split(10, 3120))).toBe("ok");
    const { rows } = await db.query<{ fresh: boolean }>("select created_at > now() - interval '1 minute' fresh from public.checkpoints where race_slug = 'hamburg-2026' and src = 'official' and km = 10");
    expect(rows).toEqual([{ fresh: true }]);
  });

  it("without a session, as in the SQL editor or with the service role, a row keeps its time", async () => {
    await db.exec(`reset request.jwt.claim.sub;
      insert into public.messages (race_slug, body, created_by, created_at) values ('hamburg-2026', 'Aus der Sicherung', '${GUEST}', '2026-10-25T10:00:00Z')`);
    const { rows } = await db.query<{ ok: boolean }>("delete from public.messages where body = 'Aus der Sicherung' returning created_at = '2026-10-25T10:00:00Z' ok");
    expect(rows).toEqual([{ ok: true }]);
  });

  it("a backup only comes back as it was with the triggers off: author and limit work without a session too", async () => {
    // More rows than the limit, by an account with another name today, and one of an account that is gone.
    const backup = `insert into public.messages (race_slug, body, created_by, author_name, created_at) values
      ${Array(12).fill(`('hamburg-2026', 'Sicherung', '${GUEST}', 'Anna früher', '2026-10-25T10:00:00Z')`).join(", ")}`;
    const orphan = "insert into public.messages (race_slug, body, created_by, author_name) values ('hamburg-2026', 'Sicherung', null, 'Weg')";
    await db.exec("reset request.jwt.claim.sub");
    await expect(db.exec(backup)).rejects.toThrow(/rate limit/);
    await expect(db.exec(orphan)).rejects.toThrow(/profile required/);
    await db.exec(`alter table public.messages disable trigger user; ${backup}; ${orphan}; alter table public.messages enable trigger user`);
    const { rows } = await db.query<{ a: string; c: number }>("select author_name a, count(*)::int c from public.messages where body = 'Sicherung' group by 1 order by 1");
    expect(rows).toEqual([{ a: "Anna früher", c: 12 }, { a: "Weg", c: 1 }]);
    await db.query("delete from public.messages where body = 'Sicherung'");
  });

  it("blocks a second official split per km on direct insert", async () => {
    expect(await as("authenticated", ADMIN, "insert into public.checkpoints(race_slug, km, src, net_sec) values ('hamburg-2026', 10, 'official', 2000)")).toMatch(/duplicate|unique/);
  });

  it("lets crew set splits for their race only, guests never", async () => {
    expect(await as("authenticated", CREW, split(15, 4500))).toBe("ok");
    expect(await splits(15)).toEqual([4500]);
    expect(await as("authenticated", CREW, split(15, 4500, "berlin-2027"))).toMatch(/denied/);
    expect(await as("authenticated", GUEST, split(16, 4800))).toMatch(/denied/);
    expect(await as("authenticated", CREW, "insert into public.checkpoints(race_slug, km, src, net_sec) values ('berlin-2027', 5, 'official', 1500)")).toMatch(/denied/);
  });

  it("signs a sighting of the crew with the name from the profile, whatever the client sends", async () => {
    expect(await rowsAs("authenticated", CREW, "insert into public.checkpoints(race_slug, km, src, author_name) values ('hamburg-2026', 8.4, 'seen', 'Dima') returning author_name")).toEqual([{ author_name: "Carla" }]);
  });

  it("lets crew delete official splits of their race, not sightings of others", async () => {
    expect(await as("authenticated", CREW, "delete from public.checkpoints where race_slug = 'hamburg-2026' and src = 'official' and km = 15")).toBe("ok");
    expect(await splits(15)).toEqual([]);
    await db.exec(`insert into public.checkpoints (race_slug, km, src, created_by) values ('hamburg-2026', 8.3, 'seen', '${GUEST}')`);
    const seen = async () => (await db.query<{ c: number }>("select count(*)::int c from public.checkpoints where km = 8.3")).rows[0].c;
    await as("authenticated", CREW, "delete from public.checkpoints where km = 8.3");
    expect(await seen()).toBe(1);
  });

  it("lets the admin delete sightings of guests, a wrong one moves the runner for everybody", async () => {
    await db.exec(`insert into public.checkpoints (race_slug, km, src, created_by) values ('hamburg-2026', 9.9, 'seen', '${GUEST}')`);
    expect(await rowsAs("authenticated", ADMIN, "delete from public.checkpoints where km = 9.9 returning src")).toEqual([{ src: "seen" }]);
  });
});

describe("race distance", () => {
  it("matches the distance in the race file", async () => {
    const r = await db.query<{ d: string }>("select distance_km d from public.races where slug = 'hamburg-2026'");
    expect(Number(r.rows[0].d)).toBe(RACE_KM);
  });

  it("rejects spots and checkpoints beyond the finish", async () => {
    expect(await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Zu weit', 25)")).toMatch(/distance/);
    expect(await as("authenticated", GUEST, "insert into public.checkpoints(race_slug, km, src) values ('hamburg-2026', 30, 'seen')")).toMatch(/distance/);
    expect(await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('berlin-2027', 'Weit ok', 35)")).toBe("ok");
  });
});

describe("telemetry", () => {
  it("stores the watch distance next to the course km", async () => {
    const cols = "(race_slug, recorded_at, source, distance_m)";
    expect(await as("authenticated", ADMIN, `insert into public.telemetry ${cols} values ('hamburg-2026', now() - interval '5 seconds', 'livetrack', 5230)`)).toBe("ok");
    expect(await as("authenticated", ADMIN, `insert into public.telemetry ${cols} values ('hamburg-2026', now() - interval '1 second', 'livetrack', -1)`)).toMatch(/check constraint/);
  });
});

describe("races", () => {
  it("moves updated_at on every change", async () => {
    await db.exec("update public.races set updated_at = '2020-01-01' where slug = 'hamburg-2026'");
    await as("authenticated", ADMIN, "update public.races set target_sec = 5500 where slug = 'hamburg-2026'");
    const r = await db.query<{ old: boolean }>("select updated_at < now() - interval '1 minute' old from public.races where slug = 'hamburg-2026'");
    expect(r.rows[0].old).toBe(false);
  });
});

describe("spot limit", () => {
  it("allows 3 spots per guest and race, admins more", async () => {
    // GUEST already has one spot in hamburg-2026 from the author tests.
    for (const km of [5, 6]) expect(await as("authenticated", GUEST, `insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Spot ${km}', ${km})`)).toBe("ok");
    expect(await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Spot 7', 7)")).toMatch(/spot limit/);
    expect(await as("authenticated", GUEST, "insert into public.spots(race_slug, name, km) values ('berlin-2027', 'Anderes Rennen', 7)")).toBe("ok");
    for (const km of [1, 2, 3, 4]) expect(await as("authenticated", ADMIN, `insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Admin ${km}', ${km})`)).toBe("ok");
  });

  it("lets the owner change name and km only, so moving or backdating cannot get around the limits", async () => {
    const own = "where name = 'Spot 5' and race_slug = 'hamburg-2026'";
    expect(await as("authenticated", GUEST, `update public.spots set race_slug = 'berlin-2027' ${own}`)).toMatch(/denied/);
    expect(await as("authenticated", GUEST, `update public.spots set created_at = '2000-01-01' ${own}`)).toMatch(/denied/);
    expect(await as("authenticated", GUEST, `update public.spots set created_by = '${OTHER}' ${own}`)).toMatch(/denied/);
    expect(await as("authenticated", GUEST, `update public.spots set created_by = null ${own}`)).toMatch(/denied/);
    expect(await as("authenticated", GUEST, `update public.spots set name = 'Spot fünf', km = 5.5 ${own}`)).toBe("ok");
    const r = await db.query<{ s: string; km: string }>("select race_slug s, km::text km from public.spots where name = 'Spot fünf'");
    expect(r.rows).toEqual([{ s: "hamburg-2026", km: expect.stringMatching(/^5\.5/) }]);
  });

  it("still lets an account with spots be deleted, the spot stays without owner", async () => {
    const gone = "77777777-7777-7777-7777-777777777777";
    await db.exec(`insert into auth.users values ('${gone}'); insert into public.profiles (id, display_name) values ('${gone}', 'Weg')`);
    expect(await as("authenticated", gone, "insert into public.spots(race_slug, name, km) values ('hamburg-2026', 'Bleibt stehen', 3)")).toBe("ok");
    await db.exec(`delete from auth.users where id = '${gone}'`);
    const r = await db.query<{ c: string | null }>("select created_by c from public.spots where name = 'Bleibt stehen'");
    expect(r.rows).toEqual([{ c: null }]);
  });
});

describe("crew", () => {
  const times = (slug: string) => `select public.set_race_times('${slug}', '2026-10-25T08:47:12Z', null)`;
  const start = async (slug: string) => (await db.query<{ s: string | null }>(`select actual_start::text s from public.races where slug = '${slug}'`)).rows[0].s;

  it("sets start and finish for their race through the function", async () => {
    expect(await as("authenticated", CREW, times("hamburg-2026"))).toBe("ok");
    expect(await start("hamburg-2026")).toMatch(/^2026-10-25 08:47:12/);
  });

  it("cannot change other races, race settings, or the crew list", async () => {
    expect(await as("authenticated", CREW, times("berlin-2027"))).toMatch(/denied/);
    expect(await start("berlin-2027")).toBeNull();
    await as("authenticated", CREW, "update public.races set target_sec = 4000 where slug = 'hamburg-2026'");
    expect((await db.query<{ t: number }>("select target_sec t from public.races where slug = 'hamburg-2026'")).rows[0].t).toBe(5500);
    expect(await as("authenticated", CREW, `insert into public.race_crew values ('berlin-2027', '${CREW}')`)).toMatch(/denied/);
    expect(await rowsAs("authenticated", CREW, "select * from public.race_crew")).toEqual([]);
  });

  it("guests cannot use the function", async () => {
    expect(await as("authenticated", GUEST, times("hamburg-2026"))).toMatch(/denied/);
  });
});

describe("livetrack link", () => {
  const set = (url: string, uid = ADMIN) => as("authenticated", uid, `select public.set_livetrack_link('hamburg-2026', '${url}')`);

  it("stores a Garmin link for admins and never returns it", async () => {
    const r = await rowsAs<Record<string, unknown>>("authenticated", ADMIN, "select public.set_livetrack_link('hamburg-2026', 'https://livetrack.garmin.com/session/abc/token/XYZ') r");
    expect(JSON.stringify(r)).not.toContain("garmin");
    expect((await db.query<{ u: string }>("select livetrack_url u from public.race_secrets")).rows[0].u).toBe("https://livetrack.garmin.com/session/abc/token/XYZ");
    expect(await set("https://LiveTrack.Garmin.com/session/abc")).toBe("ok");
  });

  it.each([
    ["http", "http://livetrack.garmin.com/session/abc"],
    ["foreign host", "https://evil.de/session/abc"],
    ["suffix trick", "https://livetrack.garmin.com.evil.de/session/abc"],
    ["subdomain", "https://evil.livetrack.garmin.com/session/abc"],
    ["at trick", "https://livetrack.garmin.com@evil.de/session/abc"],
    ["credentials", "https://user:pass@livetrack.garmin.com/session/abc"],
    ["port", "https://livetrack.garmin.com:8443/session/abc"],
    ["trailing dot", "https://livetrack.garmin.com./session/abc"],
  ])("rejects %s", async (_, url) => {
    expect(await set(url)).toMatch(/denied/);
  });

  it("lets nobody but admins set the link or read its status", async () => {
    for (const uid of [GUEST, CREW]) {
      expect(await set("https://livetrack.garmin.com/session/x", uid)).toMatch(/denied/);
      expect(await as("authenticated", uid, "select * from public.livetrack_link_status('hamburg-2026')")).toMatch(/denied/);
    }
    expect(await as("anon", null, "select public.set_livetrack_link('hamburg-2026', 'https://livetrack.garmin.com/session/x')")).toMatch(/denied/);
    expect(await as("anon", null, "select * from public.livetrack_link_status('hamburg-2026')")).toMatch(/denied/);
  });

  it("status says only whether a link is set and when", async () => {
    const r = await rowsAs<Record<string, unknown>>("authenticated", ADMIN, "select * from public.livetrack_link_status('hamburg-2026')");
    expect(Array.isArray(r) && Object.keys(r[0]).sort()).toEqual(["is_set", "updated_at"]);
    expect(JSON.stringify(r)).not.toContain("garmin");
    expect(Array.isArray(r) && r[0].is_set).toBe(true);
    const none = await rowsAs<Record<string, unknown>>("authenticated", ADMIN, "select * from public.livetrack_link_status('berlin-2027')");
    expect(Array.isArray(none) && none[0].is_set).toBe(false);
  });

  it("hides the secrets table from everyone but the service role", async () => {
    for (const uid of [ADMIN, CREW, GUEST]) expect(await rowsAs("authenticated", uid, "select * from public.race_secrets")).toEqual([]);
    expect(await rowsAs("anon", null, "select * from public.race_secrets")).toEqual([]);
  });

  it("removed the link column from races", async () => {
    const r = await db.query("select 1 from information_schema.columns where table_name = 'races' and column_name = 'live_track_url'");
    expect(r.rows).toEqual([]);
  });
});

describe("crew rate limit", () => {
  it("does not limit crew in their own race", async () => {
    let last = "";
    for (let i = 0; i < 11; i++) last = await as("authenticated", CREW, `insert into public.checkpoints(race_slug, km, src) values ('hamburg-2026', ${11 + i * 0.1}, 'seen')`);
    expect(last).toBe("ok");
    for (let i = 0; i < 11; i++) last = await as("authenticated", CREW, `select public.set_official_split('hamburg-2026', ${16 + i * 0.1}, 4800)`);
    expect(last).toBe("ok");
    expect((await db.query("select 1 from public.guest_writes where user_id in ($1, $2)", [CREW, ADMIN])).rows).toEqual([]);
  });
});

describe("function privileges", () => {
  // Supabase advisor "Public Can Execute SECURITY DEFINER Function": revoking from PUBLIC is not enough there.
  const can = async (role: string, fn: string) =>
    (await db.query<{ ok: boolean }>(`select has_function_privilege('${role}', '${fn}', 'execute') ok`)).rows[0].ok;
  const rpc = ["public.set_livetrack_link(text, text)", "public.livetrack_link_status(text)", "public.set_official_split(text, numeric, integer)", "public.set_race_times(text, timestamptz, timestamptz)"];
  const helpers = ["public.is_admin()", "public.is_crew(text)"];
  const triggers = ["public.set_author()", "public.enforce_rate_limit()", "public.enforce_spot_limit()", "public.enforce_race_distance()", "public.stamp_sighting()", "public.stamp_created_at()", "public.touch_updated_at()", "public.enforce_guest_account_surge()"];

  it("Gäste ohne Login rufen keine Funktion auf", async () => {
    for (const fn of [...rpc, ...helpers, ...triggers]) expect(await can("anon", fn), fn).toBe(false);
    expect(await as("anon", null, "select public.set_race_times('hamburg-2026', now(), null)")).toMatch(/permission denied for function/);
  });

  it("Angemeldete rufen die RPCs und Helfer auf, aber keine Trigger-Funktion", async () => {
    for (const fn of [...rpc, ...helpers]) expect(await can("authenticated", fn), fn).toBe(true);
    for (const fn of triggers) expect(await can("authenticated", fn), fn).toBe(false);
  });

  it("Trigger laufen weiter, obwohl niemand ihre Funktion aufrufen darf", async () => {
    // Crew: no rate limit in their own race, other users used theirs up in the tests above.
    expect(await as("authenticated", CREW, "insert into public.messages(race_slug, body) values ('hamburg-2026', 'Trigger laufen')")).toBe("ok");
    const row = (await db.query<{ author_name: string }>("select author_name from public.messages where body = 'Trigger laufen'")).rows[0];
    expect(row.author_name).toBe("Carla");
  });
});
describe("weather", () => {
  // Written only by the Edge Function with the service role (bypasses RLS). Nobody writes through the API (031).
  const row = "(race_slug, valid_at, model, temp, code, is_day) values ('hamburg-2026', '2026-10-25T08:45Z', 'icon_seamless', 11.2, 3, true)";
  it("everyone reads, nobody writes, not even the admin", async () => {
    await db.exec(`insert into public.weather ${row}`);
    expect(await rowsAs("anon", null, "select temp from public.weather")).toEqual([{ temp: 11.2 }]);
    for (const [role, uid] of [["anon", null], ["authenticated", GUEST], ["authenticated", ADMIN]] as const) {
      expect(await as(role, uid, `insert into public.weather ${row.replace("08:45", "09:00")}`), `${role} ${uid}`).toMatch(/denied/);
      expect(await as(role, uid, "update public.weather set temp = 30")).toBe("ok");
      expect(await as(role, uid, "delete from public.weather")).toBe("ok");
    }
    expect(await count("weather")).toBe(1);
    expect((await db.query<{ temp: number }>("select temp from public.weather")).rows[0].temp).toBe(11.2);
  });

  it("keeps one row per race and step, values in range", async () => {
    expect(await as("anon", null, "select 1")).toBe("ok");
    await expect(db.exec(`insert into public.weather ${row}`)).rejects.toThrow(/duplicate key/);
    await expect(db.exec("insert into public.weather (race_slug, valid_at, model, temp) values ('hamburg-2026', now(), 'x', 99)")).rejects.toThrow(/check constraint/);
  });

  it("races carry the point the weather is fetched for, only admins set it", async () => {
    expect(await as("authenticated", GUEST, "update public.races set weather_lat = 1 where slug = 'hamburg-2026'")).toBe("ok");
    expect((await db.query<{ lat: number | null }>("select weather_lat lat from public.races where slug = 'hamburg-2026'")).rows[0].lat).toBeNull();
    expect(await as("authenticated", ADMIN, "update public.races set weather_lat = 53.5645, weather_lng = 9.969 where slug = 'hamburg-2026'")).toBe("ok");
    expect(await as("authenticated", ADMIN, "update public.races set weather_lat = 91 where slug = 'hamburg-2026'")).toMatch(/check constraint/);
  });

  it("takes the rows the Edge Function builds from a real Open-Meteo answer (best_match, Barcelona, 25.11.)", async () => {
    const raw = JSON.parse(readFileSync(new URL("./fixtures/open-meteo-barcelona-best-match-2026-11-25.json", import.meta.url), "utf8"));
    const rows = toRows(fromOpenMeteo(raw, { model: "best_match" }), "hamburg-2026", "2026-11-25T10:00:00Z");
    const json = JSON.stringify(rows).replace(/'/g, "''");
    await db.exec(`insert into public.weather select * from json_populate_recordset(null::public.weather, '${json}')`);
    const r = await db.query<{ n: number }>("select count(*)::int n from public.weather where model = 'best_match'");
    expect(r.rows[0].n).toBe(96);
  });
});

describe("push subscriptions", () => {
  const key = "B".padEnd(87, "x");
  const auth = "a".repeat(22);
  const apple = (n: number | string) => `https://web.push.apple.com/device-${n}`;
  const save = (endpoint: string, slug = "berlin-2027") => `select public.save_push('${slug}', '${endpoint}', '${key}', '${auth}')`;
  const claim = async (milestone: string, passed = "now()") =>
    (await db.query<{ endpoint: string }>(`select endpoint from public.claim_push('berlin-2027', '2027-09-26T07:00Z', '${milestone}', ${passed}) order by endpoint`)).rows.map((r) => r.endpoint);

  it("signed-in guests subscribe their device, without a session it is refused", async () => {
    expect(await as("anon", null, save(apple(1)))).toMatch(/denied/);
    expect(await as("authenticated", null, save(apple(1)))).toMatch(/permission denied for push/);
    // No name needed: whoever only watches does not write on the pinboard.
    expect(await as("authenticated", NOPROFILE, save(apple(1)))).toBe("ok");
    expect(await as("authenticated", NOPROFILE, save(apple(1)))).toBe("ok");
    expect(await count("push_subscriptions")).toBe(1);
  });

  it("nobody reads or writes the tables through the API, not even the admin", async () => {
    await claim("start");
    for (const [role, uid] of [["anon", null], ["authenticated", NOPROFILE], ["authenticated", ADMIN]] as const) {
      for (const t of ["push_subscriptions", "push_sent"]) {
        expect(await rowsAs(role, uid, `select * from public.${t}`), `${role} ${t}`).toEqual([]);
        expect(await as(role, uid, `delete from public.${t}`)).toBe("ok");
      }
      expect(await as(role, uid, `insert into public.push_subscriptions (race_slug, user_id, endpoint, p256dh, auth) values ('berlin-2027', '${GUEST}', '${apple(9)}', '${key}', '${auth}')`)).toMatch(/denied/);
      expect(await as(role, uid, "select * from public.claim_push('berlin-2027', now(), 'km5', now())")).toMatch(/permission denied for function/);
    }
    expect(await count("push_subscriptions")).toBe(1);
    expect(await count("push_sent")).toBe(1);
  });

  it("only push services of browsers count as an address, the server posts there", async () => {
    for (const bad of ["http://web.push.apple.com/x", "https://example.com/x", "https://web.push.apple.com.example.com/x", "https://web.push.apple.com@example.com/x", "https://web.push.apple.com:8443/x", "https://169.254.169.254/x", "https://x.example.com/.notify.windows.com/x"])
      expect(await as("authenticated", GUEST, save(bad)), bad).toMatch(/check constraint/);
    for (const good of ["https://fcm.googleapis.com/fcm/send/abc:def", "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://wns2-par02p.notify.windows.com/w/?token=abc"]) {
      expect(await as("authenticated", GUEST, save(good)), good).toBe("ok");
      expect(await as("anon", null, `select public.remove_push('berlin-2027', '${good}')`)).toBe("ok");
    }
  });

  it("each device gets a milestone once, later subscribers wait for the next one, a new start counts anew", async () => {
    expect(await claim("km5", "now() - interval '1 day'")).toEqual([]);
    expect(await claim("km5")).toEqual([apple(1)]);
    expect(await claim("km5")).toEqual([]);
    expect(await claim("km10")).toEqual([apple(1)]);
    expect((await db.query("select * from public.claim_push('berlin-2027', '2027-09-26T08:00Z', 'km5', now())")).rows).toHaveLength(1);
    expect((await db.query("select * from public.claim_push('hamburg-2026', '2027-09-26T08:00Z', 'km5', now())")).rows).toHaveLength(0);
  });

  it("the device can ask and leave without a session, only with its own address", async () => {
    const has = (n: number) => rowsAs<{ ok: boolean }>("anon", null, `select public.has_push('berlin-2027', '${apple(n)}') ok`);
    expect(await has(1)).toEqual([{ ok: true }]);
    expect(await has(2)).toEqual([{ ok: false }]);
    await as("anon", null, `select public.remove_push('berlin-2027', '${apple(1)}')`);
    expect(await has(1)).toEqual([{ ok: false }]);
    expect(await count("push_sent")).toBe(0);
  });

  it("at most 10 devices per account, and they go with the account", async () => {
    // The device from the first test counts as a try too, here only the devices matter.
    await db.query("delete from public.guest_writes where user_id = $1", [NOPROFILE]);
    for (let i = 0; i < 10; i++) expect(await as("authenticated", NOPROFILE, save(apple(`n${i}`)))).toBe("ok");
    expect(await as("authenticated", NOPROFILE, save(apple("n10")))).toMatch(/push limit/);
    await db.exec(`delete from auth.users where id = '${NOPROFILE}'`);
    expect(await count("push_subscriptions")).toBe(0);
  });
});

describe("invite link", () => {
  const SLUG = "invite-a";
  const post = "insert into public.messages (race_slug, body) values ('invite-a', 'Hopp')";
  const spot = "insert into public.spots (race_slug, name, km) values ('invite-a', 'Ecke', 5)";
  const redeem = async (role: "anon" | "authenticated", uid: string | null, code: string | null) => {
    const r = await rowsAs<{ ok: boolean }>(role, uid, `select public.redeem_invite('${SLUG}', ${code ? `'${code}'` : "null"}) ok`);
    return typeof r === "string" ? r : r[0].ok;
  };
  const create = async (uid = ADMIN) => {
    const r = await rowsAs<{ c: string }>("authenticated", uid, `select public.new_invite('${SLUG}') c`);
    return typeof r === "string" ? r : r[0].c;
  };
  let code = "";
  beforeAll(async () => {
    await db.exec(`insert into public.races (slug, distance_km) values ('${SLUG}', 42.195), ('invite-b', 42.195);
      insert into public.race_crew values ('${SLUG}', '${CREW}');
      delete from public.guest_writes`);
  });
  afterAll(async () => {
    await db.exec("delete from public.races where slug like 'invite-%'; delete from public.guest_writes");
  });

  it("leaves a race without a link open, nothing changes before the admin creates one", async () => {
    expect(await redeem("anon", null, null)).toBe(true);
    expect(await as("authenticated", GUEST, post)).toBe("ok");
  });

  it("only the admin creates and reads the code", async () => {
    for (const uid of [GUEST, CREW]) {
      expect(await create(uid)).toMatch(/permission denied/);
      expect(await rowsAs("authenticated", uid, `select public.invite_code('${SLUG}')`)).toMatch(/permission denied/);
    }
    for (const f of ["new_invite", "invite_code"]) expect(await rowsAs("anon", null, `select public.${f}('${SLUG}')`)).toMatch(/permission denied/);
    code = await create();
    expect(code).toMatch(/^[0-9a-f]{32}$/);
    expect(await rowsAs("authenticated", ADMIN, `select public.invite_code('${SLUG}') c`)).toEqual([{ c: code }]);
  });

  it("without the code a guest neither writes nor sets spots, past the page either, but still reads", async () => {
    for (const sql of [post, spot]) expect(await as("authenticated", GUEST, sql)).toMatch(/only invited guests/);
    for (const wrong of [null, "", "0".repeat(32), code.slice(0, 31)]) expect(await redeem("authenticated", GUEST, wrong), String(wrong)).toBe(false);
    expect(await as("authenticated", GUEST, post)).toMatch(/only invited guests/);
    expect(await as("authenticated", GUEST, `insert into public.race_guests values ('${SLUG}', '${GUEST}')`)).toMatch(/permission denied/);
    expect(await rowsAs("anon", null, `select body from public.messages where race_slug = '${SLUG}'`)).toEqual([{ body: "Hopp" }]);
  });

  it("a visitor without a session gets the answer, but joins only with the account", async () => {
    expect(await redeem("anon", null, code)).toBe(true);
    expect(await redeem("anon", null, null)).toBe(false);
    expect((await db.query("select 1 from public.race_guests")).rows).toEqual([]);
  });

  it("with the code the guest writes from then on, in this race only, and nobody else does", async () => {
    expect(await redeem("authenticated", GUEST, code)).toBe(true);
    for (const sql of [post, spot]) expect(await as("authenticated", GUEST, sql)).toBe("ok");
    expect(await redeem("authenticated", GUEST, null)).toBe(true);
    expect(await as("authenticated", OTHER, post)).toMatch(/only invited guests/);
    await db.exec("insert into public.race_invites values ('invite-b', repeat('b', 32))");
    expect(await as("authenticated", GUEST, "insert into public.messages (race_slug, body) values ('invite-b', 'x')")).toMatch(/only invited guests/);
    expect(await as("authenticated", GUEST, `insert into public.messages (race_slug, body, created_by) values ('${SLUG}', 'x', '${OTHER}')`)).toMatch(/row-level security/);
  });

  it("admin and crew of the race need no link", async () => {
    for (const uid of [ADMIN, CREW]) expect(await as("authenticated", uid, post), uid).toBe("ok");
  });

  it("a new link ends the old one, entries stay and their owner still deletes them", async () => {
    const before = (await db.query(`select 1 from public.messages where race_slug = '${SLUG}'`)).rows.length;
    const next = await create();
    expect(next).not.toBe(code);
    expect(await as("authenticated", GUEST, post)).toMatch(/only invited guests/);
    expect(await redeem("authenticated", GUEST, code)).toBe(false);
    expect((await db.query(`select 1 from public.messages where race_slug = '${SLUG}'`)).rows).toHaveLength(before);
    expect(await rowsAs("authenticated", GUEST, `update public.spots set name = 'Anders' where race_slug = '${SLUG}' returning name`)).toEqual([]);
    expect((await db.query(`select name from public.spots where race_slug = '${SLUG}'`)).rows).toEqual([{ name: "Ecke" }]);
    expect(await rowsAs("authenticated", GUEST, `delete from public.spots where race_slug = '${SLUG}' returning name`)).toEqual([{ name: "Ecke" }]);
    expect(await redeem("authenticated", GUEST, next)).toBe(true);
    expect(await as("authenticated", GUEST, post)).toBe("ok");
  });
});

// The gate only asks for some new case next to a migration (scripts/gate.ts, rls). These tests read the tables and functions
// from the database, so a rule that a new migration loosens turns red here without a case of its own (077, Probealarm).
describe("what a guest can never do, whatever the last migration says", () => {
  const VICTIM = "88888888-8888-8888-8888-888888888888";
  const STRANGER = "99999999-9999-9999-9999-999999999999"; // has a name, but no row in any other table
  const NAMELESS = "99999999-9999-9999-9999-000000000000";
  // One row of someone else per table. Never all rows at once: a single row that a policy refuses fails the whole statement
  // and hides that the others were open.
  const inRace = "race_slug = 'rules-a'";
  const PUBLIC = { checkpoints: inRace, messages: inRace, profiles: `id = '${VICTIM}'`, races: "slug = 'rules-a'", spots: inRace, telemetry: inRace, weather: inRace };
  const HIDDEN = { admins: `user_id = '${ADMIN}'`, push_sent: "milestone = 'rules'", push_subscriptions: inRace, race_crew: inRace, race_secrets: inRace };
  // Not even the rights that Supabase gives to every new table.
  const LOCKED = ["guest_writes", "race_guests", "race_invites"];
  const visitors = [["anon", null], ["authenticated", STRANGER]] as const;

  /** Runs one statement and takes it back. Returns the number of rows it hit, or the error message. */
  const attempt = async (role: "anon" | "authenticated", uid: string | null, sql: string): Promise<number | string> => {
    let result: number | string = "";
    await db.transaction(async (tx) => {
      await tx.exec(`set local request.jwt.claim.sub='${uid ?? ""}'; set local role ${role}`);
      try {
        const r = await tx.query(sql);
        result = r.affectedRows || r.rows.length;
      } catch (e) {
        result = `denied: ${(e as Error).message.split("\n")[0]}`;
      }
      await tx.rollback();
    });
    return result;
  };

  /** STRANGER starts over: no rows left (a race takes only 3 spots per guest) and none counted. */
  const startOver = async (table: string) => {
    await db.query(`delete from public.${table} where created_by = $1`, [STRANGER]);
    await db.query("delete from public.guest_writes where user_id = $1", [STRANGER]);
  };

  beforeAll(async () => {
    await db.exec(`insert into auth.users (id) values ('${VICTIM}'), ('${STRANGER}'), ('${NAMELESS}');
      insert into public.profiles (id, display_name) values ('${VICTIM}', 'Vera'), ('${STRANGER}', 'Fremd');
      insert into public.races (slug, distance_km) values ('rules-a', 42.195), ('rules-b', 42.195), ('rules-c', 42.195), ('rules-d', 42.195);
      insert into public.race_crew values ('rules-a', '${VICTIM}');
      insert into public.race_secrets (race_slug, livetrack_url) values ('rules-a', 'https://livetrack.garmin.com/session/rules');
      insert into public.telemetry (race_slug, recorded_at, source, km) values ('rules-a', now(), 'phone', 5);
      insert into public.weather (race_slug, valid_at, model) values ('rules-a', now(), 'best_match');
      insert into public.spots (race_slug, name, km, created_by) values ('rules-a', 'Ecke', 5, '${VICTIM}');
      insert into public.messages (race_slug, body, created_by) values ('rules-a', 'Hopp', '${VICTIM}');
      insert into public.checkpoints (race_slug, km, src, created_by) values ('rules-a', 5, 'seen', '${VICTIM}');
      insert into public.push_subscriptions (race_slug, user_id, endpoint, p256dh, auth)
        values ('rules-a', '${VICTIM}', 'https://web.push.apple.com/rules', '${"B".padEnd(87, "x")}', '${"a".repeat(22)}');
      insert into public.push_sent (subscription_id, start_at, milestone) select id, now(), 'rules' from public.push_subscriptions where race_slug = 'rules-a';`);
  });
  afterAll(async () => {
    await db.exec(`delete from public.races where slug like 'rules-%'; delete from auth.users where id in ('${VICTIM}', '${STRANGER}', '${NAMELESS}')`);
  });

  it("every table is either public to read or hidden, a new one has to be sorted in here", async () => {
    const { rows } = await db.query<{ t: string }>("select tablename t from pg_tables where schemaname = 'public' order by 1");
    expect(rows.map((r) => r.t)).toEqual([...Object.keys({ ...PUBLIC, ...HIDDEN }), ...LOCKED].sort());
    for (const [role, uid] of visitors) for (const t of Object.keys(HIDDEN)) expect(await attempt(role, uid, `select * from public.${t}`), `${role} ${t}`).toBe(0);
  });

  it.each(Object.entries({ ...PUBLIC, ...HIDDEN }))("changes or deletes no row of others in %s", async (table, where) => {
    expect((await db.query(`select 1 from public.${table} where ${where}`)).rows, "without a row this proves nothing").toHaveLength(1);
    // Every column on its own and set to itself, so that no trigger or check constraint steps in for an open policy.
    const cols = (await db.query<{ c: string }>("select column_name c from information_schema.columns where table_schema = 'public' and table_name = $1 and is_identity = 'NO'", [table])).rows;
    for (const [role, uid] of visitors) {
      for (const { c } of cols) expect(await attempt(role, uid, `update public.${table} set ${c} = ${c} where ${where}`), `${role} update ${c}`).toBe(0);
      expect(await attempt(role, uid, `delete from public.${table} where ${where}`), `${role} delete`).toBe(0);
    }
  });

  // created_by is a real account with a name, so the author trigger is satisfied and only the policy is left to refuse.
  it.each([
    ["spots", `(race_slug, name, km, created_by) values ('rules-b', 'x', 5, '${VICTIM}')`],
    ["messages", `(race_slug, body, created_by) values ('rules-b', 'x', '${VICTIM}')`],
    ["checkpoints", `(race_slug, km, src, created_by) values ('rules-b', 6, 'seen', '${VICTIM}')`],
    ["profiles", `(id, display_name) values ('${NAMELESS}', 'x')`],
    ["races", "(slug, distance_km) values ('rules-x', 10)"],
  ])("adds nothing to %s for someone else", async (table, row) => {
    for (const [role, uid] of visitors) expect(await attempt(role, uid, `insert into public.${table} ${row}`), role).toMatch(/row-level security/);
  });

  it.each([
    ["spots", "(race_slug, name, km, author_name) values ('rules-b', 'x', 5, 'Dima') returning author_name"],
    ["messages", "(race_slug, body, author_name) values ('rules-b', 'x', 'Dima') returning author_name"],
  ])("signs an entry in %s only with the name from the profile", async (table, row) => {
    expect(await rowsAs("authenticated", STRANGER, `insert into public.${table} ${row}`)).toEqual([{ author_name: "Fremd" }]);
  });

  // Spread over four races, because a race takes only 3 spots per guest.
  it.each([
    ["spots", (slug: string, i: number) => `(race_slug, name, km) values ('${slug}', 'x', ${i + 1})`],
    ["messages", (slug: string) => `(race_slug, body) values ('${slug}', 'x')`],
  ])("adds at most 10 rows to %s in 10 minutes", async (table, row) => {
    await startOver(table);
    const results: string[] = [];
    for (let i = 0; i < 11; i++) results.push(await as("authenticated", STRANGER, `insert into public.${table} ${row(`rules-${"abcd"[i % 4]}`, i)}`));
    expect(results.slice(0, 10)).toEqual(Array(10).fill("ok"));
    expect(results[10]).toMatch(/rate limit/);
  });

  // The policies let a guest send created_at along. The page sorts by it.
  it.each([
    ["spots", (slug: string, i: number, at: string) => `(race_slug, name, km, created_at) values ('${slug}', 'x', ${i + 1}, '${at}')`],
    ["messages", (slug: string, _i: number, at: string) => `(race_slug, body, created_at) values ('${slug}', 'x', '${at}')`],
  ])("gets around the limit of %s with no time of its own, neither an old one nor one in the future", async (table, row) => {
    await startOver(table);
    const results: string[] = [];
    for (let i = 0; i < 11; i++) results.push(await as("authenticated", STRANGER, `insert into public.${table} ${row(`rules-${"abcd"[i % 4]}`, i, i % 2 ? "2099-01-01" : "2000-01-01")}`));
    expect(results.slice(0, 10)).toEqual(Array(10).fill("ok"));
    expect(results[10]).toMatch(/rate limit/);
    const { rows } = await db.query<{ off: number }>(`select count(*)::int off from public.${table} where created_by = $1 and abs(extract(epoch from now() - created_at)) > 60`, [STRANGER]);
    expect(rows[0].off).toBe(0);
  });

  // The limit counted the rows that were still there: 200 times enter and delete in turns, and all 200 went through.
  it.each([
    ["spots", "(race_slug, name, km) values ('rules-b', 'x', 5)"],
    ["messages", "(race_slug, body) values ('rules-b', 'x')"],
  ])("gets no new tries in %s by deleting its own entries", async (table, row) => {
    await startOver(table);
    const results: string[] = [];
    for (let i = 0; i < 11; i++) {
      results.push(await as("authenticated", STRANGER, `insert into public.${table} ${row}`));
      expect(await as("authenticated", STRANGER, `delete from public.${table} where created_by = '${STRANGER}'`)).toBe("ok");
    }
    expect(results.slice(0, 10)).toEqual(Array(10).fill("ok"));
    expect(results[10]).toMatch(/rate limit/);
    // Ten minutes later the next one goes through and clears away the old ones.
    await db.query("update public.guest_writes set at = at - interval '10 minutes' where user_id = $1", [STRANGER]);
    expect(await as("authenticated", STRANGER, `insert into public.${table} ${row}`)).toBe("ok");
    expect((await db.query("select tbl from public.guest_writes where user_id = $1", [STRANGER])).rows).toEqual([{ tbl: table }]);
  });

  it("counts each table and each guest on its own, and not what was refused", async () => {
    await startOver("messages");
    const ofVictim = async () => (await db.query("select 1 from public.guest_writes where user_id = $1", [VICTIM])).rows.length;
    const before = await ofVictim();
    for (let i = 0; i < 10; i++) expect(await as("authenticated", STRANGER, "insert into public.messages (race_slug, body) values ('rules-b', 'x')")).toBe("ok");
    expect(await as("authenticated", STRANGER, "insert into public.messages (race_slug, body) values ('rules-b', 'x')")).toMatch(/rate limit/);
    expect(await as("authenticated", STRANGER, "insert into public.spots (race_slug, name, km) values ('rules-b', 'x', 6)")).toBe("ok");
    expect(await as("authenticated", VICTIM, "insert into public.messages (race_slug, body) values ('rules-b', 'x')")).toBe("ok");
    // In someone else's name the policy refuses it, so it does not use up their tries either.
    expect(await as("authenticated", STRANGER, `insert into public.messages (race_slug, body, created_by) values ('rules-b', 'x', '${VICTIM}')`)).toMatch(/row-level security/);
    expect(await ofVictim()).toBe(before + 1);
  });

  it("neither reads nor empties the table the limit counts in, crew and admin cannot either", async () => {
    const before = await count("guest_writes");
    expect(before, "without a row this proves nothing").toBeGreaterThan(0);
    for (const [role, uid] of [...visitors, ["authenticated", CREW], ["authenticated", ADMIN]] as const)
      for (const sql of ["select * from public.guest_writes", "delete from public.guest_writes", "truncate public.guest_writes", "update public.guest_writes set at = '2000-01-01'", `insert into public.guest_writes (user_id, tbl) values ('${VICTIM}', 'messages')`])
        expect(await as(role, uid, sql), `${role} ${uid}: ${sql}`).toMatch(/permission denied for table guest_writes/);
    expect(await count("guest_writes")).toBe(before);
  });

  it("sends 30 messages in one statement no more than one by one", async () => {
    await startOver("messages");
    const many = Array(30).fill("('rules-a', 'x', '2000-01-01')").join(", ");
    expect(await as("authenticated", STRANGER, `insert into public.messages (race_slug, body, created_at) values ${many}`)).toMatch(/rate limit/);
  });

  it("calls only the functions listed here, a new one is open to everybody until its migration revokes it", async () => {
    // Postgres grants EXECUTE to PUBLIC on every new function. "revoke ... from anon" in the default privileges does not undo that.
    const open = async (role: string) =>
      (await db.query<{ f: string }>(`select p.proname::text f from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege($1, p.oid, 'execute') order by 1`, [role])).rows.map((r) => r.f);
    const withoutLogin = ["has_push", "redeem_invite", "remove_push"];
    expect(await open("anon")).toEqual(withoutLogin);
    expect(await open("authenticated")).toEqual([...withoutLogin, "invite_code", "is_admin", "is_crew", "is_invited", "livetrack_link_status", "new_invite", "save_push", "set_livetrack_link", "set_official_split", "set_race_times"].sort());
  });
});

// Notbremse gegen eine Flut aus vielen frischen Gastkonten (20261223030000_race_surge.sql, docs/decisions/2026-12-23-notbremse-spam.md).
// Die Grenze pro Nutzer hält je Konto, sieht aber nicht, wenn hunderte Konten mit je wenig schreiben. Diese Bremse zählt die
// Gast-Schreibvorgänge rennenweit in einem kurzen Fenster.
describe("race write surge brake", () => {
  const SURGE_MAX = 120; // muss zu surge_max in der Migration passen
  const SEED = "a0000000-0000-0000-0000-000000000000"; // Besitzer der vorgezählten Zeilen, nie der Schreiber
  const SG1 = "a1111111-1111-1111-1111-111111111111";
  const SG2 = "a2222222-2222-2222-2222-222222222222";
  const post = (uid: string, slug: string) => as("authenticated", uid, `insert into public.messages (race_slug, body) values ('${slug}', 'x')`);
  const key = "B".padEnd(87, "x");
  const secret = "a".repeat(22);
  const pushAs = (uid: string, slug: string, dev: string) =>
    as("authenticated", uid, `select public.save_push('${slug}', 'https://web.push.apple.com/surge-${dev}', '${key}', '${secret}')`);

  beforeAll(async () => {
    await db.exec(`insert into auth.users (id) values ('${SEED}'), ('${SG1}'), ('${SG2}');
      insert into public.profiles (id, display_name) values ('${SG1}', 'Flut eins'), ('${SG2}', 'Flut zwei');
      insert into public.races (slug, distance_km) values ('surge-a', 42.195), ('surge-b', 42.195), ('surge-crew', 42.195);
      insert into public.race_crew values ('surge-crew', '${CREW}');`);
  });
  afterAll(async () => {
    await db.exec(`delete from public.guest_writes where race_slug like 'surge-%';
      delete from public.races where slug like 'surge-%';
      delete from auth.users where id in ('${SEED}', '${SG1}', '${SG2}')`);
  });

  // Fills guest_writes with n fresh race-wide lines for slug, owned by SEED so no single writer hits the per-user limit.
  const seed = async (slug: string, n: number) => {
    await db.exec(`delete from public.guest_writes where race_slug like 'surge-%' or user_id in ('${SG1}', '${SG2}')`);
    if (n > 0) await db.exec(`insert into public.guest_writes (user_id, tbl, race_slug, at) select '${SEED}', 'messages', '${slug}', now() from generate_series(1, ${n})`);
  };

  it("lets a guest write just under the race-wide cap and blocks the one that reaches it", async () => {
    await seed("surge-a", SURGE_MAX - 1);
    expect(await post(SG1, "surge-a")).toBe("ok"); // the 120th write for this race
    expect(await post(SG2, "surge-a")).toMatch(/race write surge/); // the 121st trips
  });

  it("counts each race on its own, a flood on one leaves another open", async () => {
    await seed("surge-a", SURGE_MAX);
    expect(await post(SG1, "surge-a")).toMatch(/race write surge/);
    expect(await post(SG2, "surge-b")).toBe("ok");
  });

  it("lets the race breathe again once the burst is a few seconds old", async () => {
    await seed("surge-a", SURGE_MAX);
    expect(await post(SG1, "surge-a")).toMatch(/race write surge/);
    await db.exec("update public.guest_writes set at = at - interval '20 seconds' where race_slug = 'surge-a'");
    expect(await post(SG2, "surge-a")).toBe("ok");
  });

  it("never blocks admin or crew, even on a race drowning in guest writes", async () => {
    await seed("surge-crew", SURGE_MAX + 50);
    expect(await post(SG1, "surge-crew")).toMatch(/race write surge/);
    expect(await as("authenticated", ADMIN, "insert into public.messages (race_slug, body) values ('surge-crew', 'Admin')")).toBe("ok");
    expect(await as("authenticated", CREW, "insert into public.messages (race_slug, body) values ('surge-crew', 'Crew')")).toBe("ok");
    // Their writes leave no line, so they cannot push the race over the cap either.
    expect((await db.query<{ c: number }>("select count(*)::int c from public.guest_writes where race_slug = 'surge-crew' and user_id in ($1, $2)", [ADMIN, CREW])).rows[0].c).toBe(0);
  });

  // save_push runs beside the trigger, so it carries its own copy of the brake: a new subscription counts in the same
  // race-wide window as messages, spots and sightings (push_surge migration, code scan 23.12. hint 5).
  it("counts a new push subscription toward the same race-wide cap", async () => {
    await seed("surge-a", SURGE_MAX - 1);
    expect(await pushAs(SG1, "surge-a", "one")).toBe("ok"); // the 120th write for this race
    expect(await pushAs(SG2, "surge-a", "two")).toMatch(/race write surge/); // the 121st trips
  });

  it("never blocks a push subscription from admin or crew, and theirs leaves no line", async () => {
    await seed("surge-crew", SURGE_MAX + 50);
    expect(await pushAs(SG1, "surge-crew", "guest")).toMatch(/race write surge/);
    expect(await pushAs(ADMIN, "surge-crew", "admin")).toBe("ok");
    expect(await pushAs(CREW, "surge-crew", "crewdev")).toBe("ok");
    expect((await db.query<{ c: number }>("select count(*)::int c from public.guest_writes where race_slug = 'surge-crew' and tbl = 'push_subscriptions'")).rows[0].c).toBe(0);
  });

  it("a device renewing its own subscription is not stopped by a flooded race", async () => {
    await seed("surge-b", 0);
    expect(await pushAs(SG1, "surge-b", "keep")).toBe("ok"); // first subscribe, counts once
    await db.exec(`insert into public.guest_writes (user_id, tbl, race_slug, at) select '${SEED}', 'messages', 'surge-b', now() from generate_series(1, ${SURGE_MAX})`);
    expect(await pushAs(SG1, "surge-b", "keep")).toBe("ok"); // same device and race, not gated
    expect(await pushAs(SG2, "surge-b", "fresh")).toMatch(/race write surge/); // a fresh device is
  });
});

// Brake against mass guest accounts (20261229000000_guest_account_surge.sql, docs/decisions/2026-12-29-gastkonten-bremse.md).
describe("guest account surge brake", () => {
  const before: string[] = [];
  beforeAll(async () => {
    before.push(...(await db.query<{ id: string }>("select id from auth.users")).rows.map((r) => r.id));
  });
  afterEach(async () => {
    await db.query("delete from auth.users where not (id = any($1))", [before]);
  });
  /** n accounts of that age. Goes through the trigger, so a seed stays below the limits. */
  const seed = (n: number, age: string, anonymous = true) =>
    db.exec(`insert into auth.users (id, is_anonymous, created_at) select gen_random_uuid(), ${anonymous}, now() - interval '${age}' from generate_series(1, ${n})`);
  const signUp = (anonymous = true) =>
    db.exec(`insert into auth.users (id, is_anonymous) values (gen_random_uuid(), ${anonymous})`).then(() => "ok", (e: Error) => `denied: ${e.message}`);
  const later = (time: string) => db.exec(`update auth.users set created_at = created_at - interval '${time}' where is_anonymous`);

  it("lets 300 guests sign up within an hour, the next one waits until the hour is over", async () => {
    await seed(299, "0 seconds");
    expect(await signUp()).toBe("ok"); // the 300th
    expect(await signUp()).toMatch(/guest account surge/);
    await later("59 minutes");
    expect(await signUp()).toMatch(/guest account surge/);
    await later("1 minute");
    expect(await signUp()).toBe("ok");
  });

  it("lets 1000 guests sign up within a day, the next one waits until the day is over", async () => {
    await seed(999, "2 hours");
    expect(await signUp()).toBe("ok"); // the 1000th
    expect(await signUp()).toMatch(/guest account surge/);
    await later("21 hours 59 minutes");
    expect(await signUp()).toMatch(/guest account surge/);
    await later("1 minute");
    expect(await signUp()).toBe("ok");
  });

  it("leaves Google, magic link and every existing guest alone while it is shut", async () => {
    await seed(300, "0 seconds");
    expect(await signUp()).toMatch(/guest account surge/);
    expect(await signUp(false)).toBe("ok");
    // Sign-ins and refreshes update the row.
    expect((await db.query("update auth.users set created_at = created_at where is_anonymous")).affectedRows).toBe(300);
  });

  it("does not count accounts through Google or magic link", async () => {
    await seed(1200, "0 seconds", false);
    expect(await signUp()).toBe("ok");
  });

  it("works for the role of Supabase Auth, which has no rights in public, and nobody calls it directly", async () => {
    for (const role of ["anon", "authenticated", "service_role"])
      expect((await db.query<{ ok: boolean }>("select has_function_privilege($1, 'public.enforce_guest_account_surge()', 'execute') ok", [role])).rows[0].ok, role).toBe(false);
    await seed(299, "0 seconds");
    await db.exec("create role auth_service; grant usage on schema auth to auth_service; grant insert on auth.users to auth_service; set role auth_service");
    const results = [await signUp(), await signUp()];
    await db.exec("reset role; drop owned by auth_service; drop role auth_service");
    expect(results).toEqual(["ok", "denied: guest account surge"]);
  });
});

// Two ways past the limit per account (race day audit of 28.12.), same migration.
describe("push and spot updates count per account", () => {
  const A = "c1111111-1111-1111-1111-111111111111";
  const B = "c2222222-2222-2222-2222-222222222222";
  const GONE = "c3333333-3333-3333-3333-333333333333";
  const post = (uid: string) => as("authenticated", uid, "insert into public.messages (race_slug, body) values ('limit-a', 'x')");
  const device = (d: string) => `'limit-a', 'https://web.push.apple.com/limit-${d}'`;
  const on = (uid: string, d: string) => as("authenticated", uid, `select public.save_push(${device(d)}, '${"B".padEnd(87, "x")}', '${"a".repeat(22)}')`);
  const off = (uid: string, d: string) => as("authenticated", uid, `select public.remove_push(${device(d)})`);
  const lines = async (uid: string) => (await db.query("select 1 from public.guest_writes where user_id = $1", [uid])).rows.length;
  /** Shuts the race-wide brake with lines of B. */
  const flood = (slug: string) => db.exec(`insert into public.guest_writes (user_id, tbl, race_slug) select '${B}', 'messages', '${slug}' from generate_series(1, 200)`);
  beforeAll(async () => {
    await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}'), ('${GONE}');
      insert into public.profiles (id, display_name) values ('${A}', 'Ada'), ('${B}', 'Bo'), ('${GONE}', 'Weg');
      insert into public.races (slug, distance_km) values ('limit-a', 42.195), ('limit-b', 42.195);
      insert into public.race_crew values ('limit-a', '${CREW}')`);
  });
  afterAll(async () => {
    await db.exec(`delete from public.races where slug like 'limit-%'; delete from auth.users where id in ('${A}', '${B}', '${GONE}')`);
  });

  it("one account that switches push on and off 120 times does not lock out the others", async () => {
    const results: string[] = [];
    for (let i = 0; i < 120; i++) {
      results.push(await on(A, `a${i}`));
      await off(A, `a${i}`);
    }
    expect(results.slice(0, 10)).toEqual(Array(10).fill("ok"));
    expect(new Set(results.slice(10))).toEqual(new Set(["denied: rate limit exceeded"]));
    expect(await lines(A)).toBe(10);
    expect(await post(B)).toBe("ok");
    expect(await on(B, "b1")).toBe("ok");
  });

  it("counts push on its own, renewing is free, and ten minutes later a new device goes through", async () => {
    // A has used up push, not the pinboard, and the other way round.
    for (let i = 0; i < 10; i++) expect(await post(A)).toBe("ok");
    await db.query("delete from public.guest_writes where user_id = $1 and tbl = 'push_subscriptions'", [A]);
    for (let i = 0; i < 10; i++) {
      expect(await on(A, i ? "again" : "keep")).toBe("ok");
      if (i) await off(A, "again");
    }
    expect(await on(A, "new")).toMatch(/rate limit/);
    expect(await on(A, "keep")).toBe("ok");
    // In a flooded race A still hears that the limit is its own, everybody else hears about the flood.
    await flood("limit-a");
    expect(await on(GONE, "new")).toMatch(/race write surge/);
    expect(await on(A, "new")).toMatch(/rate limit/);
    await db.query("delete from public.guest_writes where user_id = $1", [B]);
    await db.query("update public.guest_writes set at = at - interval '9 minutes' where user_id = $1", [A]);
    expect(await on(A, "new")).toMatch(/rate limit/);
    await db.query("update public.guest_writes set at = at - interval '1 minute' where user_id = $1", [A]);
    expect(await on(A, "new")).toBe("ok");
  });

  it("does not count push of admin and crew", async () => {
    for (const uid of [ADMIN, CREW]) {
      for (let i = 0; i < 12; i++) {
        expect(await on(uid, `x${i}`), `${uid} ${i}`).toBe("ok");
        await off(uid, `x${i}`);
      }
      expect(await lines(uid)).toBe(0);
    }
  });

  it("changing the own spot uses up the same 10 tries as setting one, the admin stays free", async () => {
    const spot = (name: string) => `insert into public.spots (race_slug, name, km) values ('limit-b', '${name}', 5)`;
    expect(await as("authenticated", GONE, spot("Ecke"))).toBe("ok");
    const results: string[] = [];
    for (let i = 0; i < 300; i++) results.push(await as("authenticated", GONE, `update public.spots set name = 'Ecke ${i}' where race_slug = 'limit-b'`));
    expect(results.slice(0, 9)).toEqual(Array(9).fill("ok"));
    expect(new Set(results.slice(9))).toEqual(new Set(["denied: rate limit exceeded"]));
    expect((await db.query("select name from public.spots where race_slug = 'limit-b'")).rows).toEqual([{ name: "Ecke 8" }]);
    expect(await as("authenticated", GONE, spot("Neu"))).toMatch(/rate limit/);
    for (let i = 0; i < 12; i++) expect(await as("authenticated", ADMIN, `update public.spots set km = ${i + 1} where race_slug = 'limit-b'`)).toBe("ok");
    expect(await lines(ADMIN)).toBe(0);
  });

  it("in the dashboard a guest's spot can be renamed although its owner has no tries left and the race is flooded", async () => {
    expect(await lines(GONE), "without used up tries this proves nothing").toBe(10);
    await flood("limit-b");
    // SQL editor and service role: nobody is signed in.
    for (const role of ["postgres", "service_role"])
      await db.exec(`set request.jwt.claim.sub=''; set role ${role}; update public.spots set name = 'Sauber ${role}' where race_slug = 'limit-b'`).finally(() => db.exec("reset role"));
    expect((await db.query("select name from public.spots where race_slug = 'limit-b'")).rows).toEqual([{ name: "Sauber service_role" }]);
    expect(await lines(GONE)).toBe(10);
  });

  it("deleting an account works although its tries are used up and the race is flooded, its spot stays", async () => {
    expect(await lines(GONE), "without used up tries this proves nothing").toBe(10);
    await flood("limit-b");
    // Signed in as a guest: the admin is exempt and without a session nothing is counted, both would prove nothing.
    await db.exec(`set request.jwt.claim.sub='${GONE}'; delete from auth.users where id = '${GONE}'`);
    expect((await db.query("select created_by from public.spots where race_slug = 'limit-b'")).rows).toEqual([{ created_by: null }]);
  });
});

// Stays last: it empties the database before every case and deletes accounts.
describe("guest data goes 48 hours after the race", () => {
  const H = 3600_000;
  /** Hours from now, negative is in the past. */
  const at = (h: number) => new Date(Date.now() + h * H).toISOString();
  const day = (h: number) => at(h).slice(0, 10);
  let n = 0;
  beforeEach(async () => {
    await db.exec("reset role; set request.jwt.claim.sub=''; delete from public.races; delete from auth.users");
  });

  /** Ends and starts in hours from now. Over for 48 hours means fin below -48. */
  const race = (slug: string, r: { plan?: number | null; start?: number; fin?: number; day?: string } = {}) =>
    db.query("insert into public.races (slug, distance_km, planned_start, actual_start, finished_at, race_day) values ($1, 42.195, $2, $3, $4, $5)", [
      slug,
      r.plan === null ? null : at(r.plan ?? (r.fin ?? 0) - 4),
      r.start === undefined ? null : at(r.start),
      r.fin === undefined ? null : at(r.fin),
      r.day ?? null,
    ]);
  /** New account, signed up hours ago. Without a name there is no profile. */
  const person = async (name: string | null, signedUp: number | null = -200) => {
    const id = `aaaaaaaa-0000-0000-0000-${String(++n).padStart(12, "0")}`;
    await db.query("insert into auth.users (id, created_at) values ($1, $2)", [id, signedUp === null ? null : at(signedUp)]);
    if (name) await db.query("insert into public.profiles (id, display_name) values ($1, $2)", [id, name]);
    return id;
  };
  const TABLE = { message: "messages", spot: "spots", sighting: "checkpoints", push: "push_subscriptions", "official split": "checkpoints" } as const;
  type Kind = keyof typeof TABLE;
  /** An entry of an account, written hours ago. Past the page, the rules for writing have their own cases above. */
  const enter = async (id: string, kind: Kind, slug: string, written = -100) => {
    const t = at(written);
    await db.exec(
      {
        message: `insert into public.messages (race_slug, body, created_by, created_at) values ('${slug}', 'Hopp', '${id}', '${t}')`,
        spot: `insert into public.spots (race_slug, name, km, created_by, created_at) values ('${slug}', 'Ecke', 5, '${id}', '${t}')`,
        sighting: `insert into public.checkpoints (race_slug, km, src, created_by, created_at) values ('${slug}', 5, 'seen', '${id}', '${t}')`,
        "official split": `insert into public.checkpoints (race_slug, km, src, net_sec, created_by, created_at) values ('${slug}', ${++n / 100}, 'official', 1500, '${id}', '${t}')`,
        push: `insert into public.push_subscriptions (race_slug, user_id, endpoint, p256dh, auth, created_at)
          values ('${slug}', '${id}', 'https://web.push.apple.com/${++n}', '${"B".padEnd(87, "x")}', '${"a".repeat(22)}', '${t}')`,
      }[kind],
    );
  };
  const join = (id: string, slug: string) => db.query("insert into public.race_guests values ($1, $2)", [slug, id]);
  const purge = async () => (await db.query("select * from public.purge_guest_data()")).rows[0];
  const NOTHING = { messages: 0, spots: 0, sightings: 0, push_subscriptions: 0, accounts: 0 };
  const accounts = async (ids: string[]) => (await db.query<{ id: string }>("select id from auth.users where id = any($1) order by id", [ids])).rows.map((r) => r.id);
  const rows = async (table: string, slug: string) => (await db.query<{ c: number }>(`select count(*)::int c from public.${table} where race_slug = $1`, [slug])).rows[0].c;

  it("runs on its own every 15 minutes, with exactly this call", async () => {
    const { rows: jobs } = await db.query<{ schedule: string; command: string }>("select schedule, command from cron.job where jobname = 'purge_guest_data'");
    expect(jobs).toEqual([{ schedule: "*/15 * * * *", command: "select * from public.purge_guest_data()" }]);
    expect((await db.query(jobs[0].command)).rows).toEqual([NOTHING]);
  });

  it("deletes entries, orphaned rows, subscriptions, invites and accounts of the race and counts them, a second run does nothing", async () => {
    await race("vorbei", { fin: -48.1 });
    const [anna, ben, watcher, nameOnly, noName, gone] = [await person("Anna"), await person("Ben"), await person(null), await person("Nur Name"), await person(null), await person("Weg")];
    for (const id of [anna, ben, gone]) for (const kind of ["message", "spot", "sighting"] as const) await enter(id, kind, "vorbei");
    await enter(watcher, "push", "vorbei");
    await db.query("select * from public.claim_push('vorbei', $1, 'km5', now())", [at(-52)]);
    for (const id of [anna, ben, nameOnly]) await join(id, "vorbei");
    await db.query("insert into public.guest_writes (user_id, tbl) values ($1, 'messages')", [anna]);
    // The rows of a deleted account stay with its name, see "keeps posts when the account is deleted".
    await db.query("delete from auth.users where id = $1", [gone]);
    expect((await db.query("select 1 from public.messages where created_by is null and author_name = 'Weg'")).rows).toHaveLength(1);

    expect(await purge()).toEqual({ messages: 3, spots: 3, sightings: 3, push_subscriptions: 1, accounts: 5 });
    for (const t of ["messages", "spots", "checkpoints", "push_subscriptions", "push_sent", "race_guests", "guest_writes", "profiles"]) expect(await count(t), t).toBe(0);
    expect(await accounts([anna, ben, watcher, nameOnly, noName])).toEqual([]);
    expect(await purge()).toEqual(NOTHING);
  });

  it("nobody runs it through the API, not the crew, not the admin, not the service role", async () => {
    await race("vorbei", { fin: -60 });
    const [guest, crew, admin] = [await person("Bleibt"), await person("Crew"), await person("Admin")];
    await db.query("insert into public.admins values ($1)", [admin]);
    await db.query("insert into public.race_crew values ('vorbei', $1)", [crew]);
    await enter(guest, "message", "vorbei");
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows: r } = await db.query<{ ok: boolean }>(`select has_function_privilege('${role}', 'public.purge_guest_data()', 'execute') ok`);
      expect(r[0].ok, role).toBe(false);
    }
    for (const [role, uid] of [["anon", null], ["authenticated", guest], ["authenticated", crew], ["authenticated", admin]] as const) {
      expect(await as(role, uid, "select * from public.purge_guest_data()"), `${role} ${uid}`).toMatch(/permission denied for function purge_guest_data/);
    }
    expect(await rows("messages", "vorbei")).toBe(1);
    expect(await accounts([guest])).toEqual([guest]);
  });

  const LONGEST = MAX_RACE_MS / H;
  it.each([
    ["finish 48 hours ago", { fin: -48.01 }, true],
    ["finish just under 48 hours ago", { fin: -47.99 }, false],
    ["no finish, planned start plus the longest race 48 hours ago", { plan: -48.01 - LONGEST }, true],
    ["no finish, planned start plus the longest race just under 48 hours ago", { plan: -47.99 - LONGEST }, false],
    ["no finish, started later than planned", { plan: -48.01 - LONGEST, start: -47.99 - LONGEST }, false],
    ["finish entered the day after", { plan: -48.01 - LONGEST, start: -48.01 - LONGEST, fin: -30 }, true],
    ["finish left over from a rehearsal before the race", { plan: 24, start: -101, fin: -100 }, false],
    ["start left over from a rehearsal before the race", { plan: 24, start: -100 }, false],
    ["rehearsal with a moved planned start, nobody put it back, race tomorrow", { plan: -101, start: -101, fin: -100, day: day(24) }, false],
    ["the same without finish", { plan: -101, day: day(24) }, false],
    ["race still to come", { plan: 24 }, false],
    ["finish in the future", { plan: 20, fin: 24 }, false],
    ["with the race day, like both real races: finish 48 hours ago", { plan: -52.01, fin: -48.01, day: day(-52.01) }, true],
    ["with the race day: finish just under 48 hours ago", { plan: -51.99, fin: -47.99, day: day(-51.99) }, false],
    ["with the race day: no finish, due", { plan: -48.01 - LONGEST, day: day(-48.01 - LONGEST) }, true],
    ["with the race day: no finish, not yet due", { plan: -47.99 - LONGEST, day: day(-47.99 - LONGEST) }, false],
    ["no date at all", { plan: null }, false],
    ["only the day of the race is known, long ago", { plan: null, day: day(-24 * 5) }, true],
  ] as const)("the deadline: %s", async (_, when, due) => {
    await race("rennen", when);
    const guest = await person("Wartet");
    for (const kind of ["message", "spot", "sighting", "push"] as const) await enter(guest, kind, "rennen");
    await join(guest, "rennen");
    expect(await purge()).toEqual(due ? { messages: 1, spots: 1, sightings: 1, push_subscriptions: 1, accounts: 1 } : NOTHING);
    expect(await accounts([guest])).toEqual(due ? [] : [guest]);
    expect(await rows("race_guests", "rennen")).toBe(due ? 0 : 1);
  });

  it("never touches admins, crew, race, official splits, telemetry, weather, invite link and LiveTrack link", async () => {
    await race("vorbei", { fin: -60 });
    await race("kommt", { plan: 500 });
    // No entries anywhere else: only public.admins and public.race_crew protect these accounts.
    const [admin, idle, crew, nextCrew, formerCrew] = [await person("Admin"), await person("Admin ohne Eintrag"), await person("Crew"), await person("Crew vom nächsten"), await person("Crew von früher")];
    await db.query("insert into public.admins values ($1), ($2)", [admin, idle]);
    await db.query("insert into public.race_crew values ('vorbei', $1), ('kommt', $2)", [crew, nextCrew]);
    for (const id of [admin, crew, nextCrew]) await enter(id, "message", "vorbei");
    for (const id of [admin, crew, formerCrew]) await enter(id, "official split", "vorbei");
    await db.exec(`insert into public.telemetry (race_slug, recorded_at, source, km, hr) values ('vorbei', now(), 'phone', 5, 150);
      insert into public.race_secrets (race_slug, livetrack_url) values ('vorbei', 'https://livetrack.garmin.com/session/x');
      insert into public.race_invites values ('vorbei', '${"c".repeat(32)}');
      insert into public.weather (race_slug, valid_at, model, temp) values ('vorbei', now(), 'best_match', 12)`);
    const races = async () => (await db.query("select * from public.races order by slug")).rows;
    const before = await races();

    // The former crew member is a guest again, the split stays with the name.
    expect(await purge()).toEqual({ ...NOTHING, messages: 3, accounts: 1 });
    const kept = [admin, idle, crew, nextCrew];
    expect(await accounts([...kept, formerCrew])).toEqual(kept);
    expect(await count("profiles")).toBe(4);
    expect(await count("admins")).toBe(2);
    expect(await count("race_crew")).toBe(2);
    expect((await db.query("select author_name a, created_by c from public.checkpoints order by a")).rows).toEqual([
      { a: "Admin", c: admin }, { a: "Crew", c: crew }, { a: "Crew von früher", c: null },
    ]);
    for (const t of ["telemetry", "weather", "race_secrets", "race_invites"]) expect(await rows(t, "vorbei"), t).toBe(1);
    expect(await races()).toEqual(before);
  });

  it.each(["message", "spot", "sighting", "push", "official split", "invite"] as const)("who already belongs to the next race stays, and so does that: %s", async (kind) => {
    await race("vorbei", { fin: -60 });
    await race("kommt", { plan: 500 });
    const guest = await person("Beide Rennen");
    await enter(guest, "message", "vorbei");
    await join(guest, "vorbei");
    await (kind === "invite" ? join(guest, "kommt") : enter(guest, kind, "kommt"));

    expect(await purge()).toEqual({ ...NOTHING, messages: 1 });
    expect(await accounts([guest])).toEqual([guest]);
    expect(await rows(kind === "invite" ? "race_guests" : TABLE[kind], "kommt")).toBe(1);
    expect(await rows("race_guests", "vorbei")).toBe(0);
  });

  it("entries from after the deadline stay 48 hours each, the account goes with the last one", async () => {
    await race("vorbei", { fin: -200 });
    await race("kommt", { plan: 500 });
    const [old, fresh, both] = [await person("Alt", -50), await person("Frisch", -1), await person("Zweimal", -50)];
    for (const kind of ["message", "spot", "sighting", "push"] as const) {
      for (const id of [old, both]) await enter(id, kind, "vorbei", -48.01);
      for (const id of [fresh, both]) await enter(id, kind, "vorbei", -47.9);
    }
    await join(fresh, "vorbei");

    expect(await purge()).toEqual({ messages: 2, spots: 2, sightings: 2, push_subscriptions: 2, accounts: 1 });
    expect(await accounts([old, fresh, both])).toEqual([fresh, both]);
    for (const t of ["messages", "spots", "checkpoints", "push_subscriptions"]) expect(await rows(t, "vorbei"), t).toBe(2);
    expect(await rows("race_guests", "vorbei")).toBe(1);
  });

  it("entries from between finish and deadline go at the deadline, however young they are", async () => {
    await race("vorbei", { fin: -48.5 });
    const guest = await person("Gratuliert", -49);
    for (const kind of ["message", "spot", "sighting", "push"] as const) await enter(guest, kind, "vorbei", -1);
    expect(await purge()).toEqual({ messages: 1, spots: 1, sightings: 1, push_subscriptions: 1, accounts: 1 });
  });

  it.each(["message", "spot", "sighting", "push"] as const)("one late entry is enough for the account to go with it, also with a race ahead: %s", async (kind) => {
    await race("vorbei", { fin: -200 });
    await race("kommt", { plan: 500 });
    const late = await person("Spät", -50);
    await enter(late, kind, "vorbei", -49);
    expect(await purge()).toMatchObject({ accounts: 1 });
    expect(await accounts([late])).toEqual([]);
  });

  it("an account without any entry waits for the race ahead, without one it goes after 48 hours", async () => {
    await race("vorbei", { fin: -200 });
    await race("kommt", { plan: 500 });
    const [before, later, today, unknown] = [await person("Vor der Frist", -153), await person("Danach", -151), await person("Heute", -2), await person("Ohne Zeit", null)];
    expect(await purge()).toEqual({ ...NOTHING, accounts: 1 });
    expect(await accounts([before, later, today, unknown])).toEqual([later, today, unknown]);

    await db.exec("delete from public.races where slug = 'kommt'");
    expect(await purge()).toEqual({ ...NOTHING, accounts: 1 });
    expect(await accounts([later, today, unknown])).toEqual([today, unknown]);
  });

  it("two races close together: whoever wrote in both goes with the second", async () => {
    await race("erstes", { fin: -60 });
    await race("zweites", { fin: -30 });
    const both = await person("Beide");
    for (const slug of ["erstes", "zweites"]) await enter(both, "spot", slug);
    expect(await purge()).toEqual({ ...NOTHING, spots: 1 });
    expect(await rows("spots", "zweites")).toBe(1);
    await db.query("update public.races set planned_start = $1, finished_at = $2 where slug = 'zweites'", [at(-54), at(-50)]);
    expect(await purge()).toEqual({ ...NOTHING, spots: 1, accounts: 1 });
  });

  it("the migration sets the race day of both races as in the race files", () => {
    const sql = readFileSync(new URL("../supabase/migrations/20270101000000_guest_data_48h.sql", import.meta.url), "utf8");
    const days = [...sql.matchAll(/set race_day = '([^']+)' where slug = '([^']+)'/g)].map(([, date, slug]) => ({ slug, date }));
    expect(days).toHaveLength(2);
    for (const { slug, date } of days) {
      const file = JSON.parse(readFileSync(new URL(`../src/content/races/${slug}.json`, import.meta.url), "utf8"));
      expect(date, slug).toBe(file.date);
    }
  });
});

describe("guest deletion needs pg_cron", () => {
  it("the follow-up migration fails loudly when cron.schedule is missing", async () => {
    const bare = new PGlite();
    await bare.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key, created_at timestamptz default now(), is_anonymous boolean not null default false);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      create publication supabase_realtime;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      grant usage on schema public to anon, authenticated;`);
    const dir = new URL("../supabase/migrations/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const last = files.at(-1)!;
    expect(last).toBe("20270102000000_purge_cron_invite_update.sql");
    for (const f of files.filter((f) => f !== last)) await bare.exec(readFileSync(new URL(f, dir), "utf8"));
    await expect(bare.exec(readFileSync(new URL(last, dir), "utf8"))).rejects.toThrow(/pg_cron fehlt/);
    await bare.close();
  });
});
