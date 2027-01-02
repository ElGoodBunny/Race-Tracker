// Writes a recording into public.telemetry in real time, like the poller (docs/tasks/052-claude-replay-schreiber.md).
// Rehearses the whole live chain including an outage without a real run.
//
// Usage: node scripts/replay-to-telemetry.ts --race <slug> [options]
//   --recording <file>  replay.json, default public/data/hamburg-2026/replay.json
//   --start <iso>       race start, default now. Same start again writes the same keys, nothing twice
//   --speed <n>         1, 10 or 60, default 1. Above 1 the rows carry the course km, see withKm
//   --tick <s>          seconds between writes, default 5
//   --outage <a-b>      no writes from a to b seconds after the start (wall time)
//   --backfill          rows held back in the outage arrive together afterwards, else they are lost
//   --set-start         set races.actual_start to the start (and finished_at to empty)
//   --cleanup           delete the replay rows of this race and reset the start of an unfinished race, then end
//   --dry-run           only print what would be written when, no key needed
// Access: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment, never from the repo.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ON_CONFLICT, parseOutage, parseRecording, planTicks, type ReplayRow } from "./lib/replay-telemetry.ts";

const { values: a } = parseArgs({
  options: {
    race: { type: "string" },
    recording: { type: "string", default: "public/data/hamburg-2026/replay.json" },
    start: { type: "string" },
    speed: { type: "string", default: "1" },
    tick: { type: "string", default: "5" },
    outage: { type: "string" },
    backfill: { type: "boolean", default: false },
    "set-start": { type: "boolean", default: false },
    cleanup: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  },
});

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const slug = a.race ?? fail("Rennen fehlt: --race <slug>, zum Beispiel --race barcelona-2027");
if (!/^[a-z0-9-]+$/.test(slug)) fail(`Ungültiger Slug "${slug}"`);
const speed = Number(a.speed);
const tickS = Number(a.tick);
if (!(speed >= 1)) fail("--speed muss eine Zahl ab 1 sein");
if (!(tickS > 0)) fail("--tick muss eine Zahl größer als 0 sein");
const startMs = a.start ? Date.parse(a.start) : Date.now();
if (!Number.isFinite(startMs)) fail(`Startzeit "${a.start}" verstehe ich nicht, erwartet ISO wie 2027-03-14T08:30:00Z`);
let outage;
try {
  outage = a.outage ? parseOutage(a.outage, a.backfill) : undefined;
} catch (e) {
  fail((e as Error).message);
}
if (a.backfill && !outage) fail("--backfill braucht --outage");

function connect(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) fail("SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY fehlen in der Umgebung. Den Service-Role-Key gibt Dima frei, er gehört nie ins Repo. Ohne Key geht nur --dry-run.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const stamp = (ms: number) => new Date(ms).toISOString();

if (a.cleanup) {
  const db = connect();
  const del = await db.from("telemetry").delete({ count: "exact" }).eq("race_slug", slug).eq("source", "replay");
  if (del.error) fail(`Löschen fehlgeschlagen: ${del.error.message}`);
  console.log(`${del.count ?? 0} Replay-Zeilen von ${slug} gelöscht`);
  // Never reset a real start: if another source wrote rows, the start belongs to a real run.
  const other = await db.from("telemetry").select("id", { count: "exact", head: true }).eq("race_slug", slug).neq("source", "replay");
  if (other.error) fail(`Prüfen fehlgeschlagen: ${other.error.message}`);
  if (other.count) {
    console.log(`Start bleibt: ${other.count} Zeilen aus anderen Quellen gehören zu einem echten Lauf`);
  } else {
    // A race with a finish is over: its start stays, also when no telemetry was kept.
    const up = await db.from("races").update({ actual_start: null }).eq("slug", slug).is("finished_at", null).select("slug");
    if (up.error) fail(`Start zurücksetzen fehlgeschlagen: ${up.error.message}`);
    console.log(up.data?.length ? "Start zurückgesetzt" : `Start bleibt: ${slug} hat ein Ziel oder gibt es in Supabase nicht`);
  }
  process.exit(0);
}

let race;
try {
  race = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8"));
} catch {
  fail(`src/content/races/${slug}.json nicht gefunden`);
}
const db = a["dry-run"] ? null : connect();
const rec = parseRecording(JSON.parse(readFileSync(a.recording!, "utf8")));
const withKm = speed > 1;
const plan = planTicks(rec, { slug, course: race.course, startMs, speed, tickS, outage, withKm });
const rows = plan.ticks.reduce((n, t) => n + t.rows.length, 0);
const endS = plan.ticks.at(-1)?.atS ?? 0;

console.log(`Rennen ${slug}, Aufzeichnung ${rec.slug ?? a.recording}, Start ${stamp(startMs)}`);
console.log(`${speed}x, Takt ${tickS} s, ${rows} Zeilen in ${plan.ticks.length} Takten, Ende nach ${Math.round(endS)} s (${stamp(startMs + endS * 1000)})`);
console.log(withKm ? "Mit Strecken-km, weil die Projektion im Client schneller als 8 m/s nicht folgt" : "Rohwerte ohne km, der Client projiziert");
if (outage) console.log(`Ausfall ${outage.fromS} bis ${outage.toS} s, ${outage.backfill ? "danach gesammelt nachgeliefert" : `${plan.dropped} Zeilen gehen verloren`}`);
if (plan.beyondCourse) console.log(`${plan.beyondCourse} Punkte liegen hinter dem Ziel der Strecke und bleiben weg`);
console.log("Erneuter Lauf: dieselbe Startzeit mit --start angeben, sonst entsteht eine zweite Spur. Vorher sonst --cleanup.");

if (a["dry-run"]) {
  const show = (r: ReplayRow) =>
    `  ${r.recorded_at}  ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}  ${r.distance_m} m  hr ${r.hr ?? "-"}  cad ${r.cadence ?? "-"}  km ${r.km ?? "-"}`;
  for (const [i, t] of plan.ticks.entries()) {
    const near = outage && t.atS >= outage.toS && plan.ticks[i - 1]?.atS < outage.fromS;
    if (i < 3 || i >= plan.ticks.length - 2 || near) {
      console.log(`+${t.atS} s: ${t.rows.length} Zeilen${near ? " (erster Takt nach dem Ausfall)" : ""}`);
      console.log(show(t.rows[0]));
      if (t.rows.length > 1) console.log(show(t.rows.at(-1)!));
    } else if (i === 3) console.log("  …");
  }
  console.log("Trockenlauf, nichts geschrieben");
  process.exit(0);
}

if (a["set-start"]) {
  const cur = await db!.from("races").select("finished_at").eq("slug", slug).maybeSingle();
  if (cur.error) fail(`Rennen lesen fehlgeschlagen: ${cur.error.message}`);
  if (cur.data?.finished_at) fail(`Rennen ${slug} ist im Ziel, --set-start würde das Ziel löschen`);
  const up = await db!.from("races").update({ actual_start: stamp(startMs), finished_at: null }).eq("slug", slug).select("slug");
  if (up.error) fail(`Start setzen fehlgeschlagen: ${up.error.message}`);
  if (!up.data?.length) fail(`Rennen ${slug} gibt es in Supabase nicht`);
  console.log(`Start gesetzt: ${stamp(startMs)}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let carry: ReplayRow[] = [];
let written = 0;
for (const tick of plan.ticks) {
  const wait = startMs + tick.atS * 1000 - Date.now();
  if (wait > 0) await sleep(wait);
  const batch = [...carry, ...tick.rows];
  // Like a poller: a failed write is tried again with the next tick, the key keeps it from counting twice.
  const { error } = await db!.from("telemetry").upsert(batch, { onConflict: ON_CONFLICT });
  if (error) {
    carry = batch;
    console.error(`+${tick.atS} s: Schreiben fehlgeschlagen (${error.message}), nächster Versuch im nächsten Takt`);
    continue;
  }
  carry = [];
  written += batch.length;
  const last = batch.at(-1)!;
  console.log(`+${tick.atS} s: ${batch.length} Zeilen, zuletzt ${last.recorded_at}, ${(last.distance_m / 1000).toFixed(2)} km`);
}
if (carry.length) {
  const { error } = await db!.from("telemetry").upsert(carry, { onConflict: ON_CONFLICT });
  if (error) fail(`${carry.length} Zeilen nicht geschrieben: ${error.message}`);
  written += carry.length;
}
console.log(`Fertig, ${written} Zeilen geschrieben. Aufräumen: node scripts/replay-to-telemetry.ts --race ${slug} --cleanup`);
