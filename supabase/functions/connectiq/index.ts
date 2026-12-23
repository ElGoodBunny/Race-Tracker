// Edge Function "connectiq" (Deno, docs/tasks/073-claude-connectiq-datenfeld.md). The data field in watch/ posts small
// batches with position, heart rate and cadence through the Garmin Connect app, ?race=<slug> names the race.
// public.telemetry is readable by everyone, so the same filter as for the phone applies (keepPublic): only points
// inside the race window, close to the course, not in the future and with a usable GPS fix are stored.
// Deploy with verify_jwt = false: the watch sends its own token as Bearer, not a Supabase JWT.
// Never log the token or coordinates.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { THIN_MS, keepPublic, thin } from "../_shared/phone.ts";
import { batchStats, fromWatch, toWatchRows, type WatchPoint } from "../_shared/connectiq.ts";
import { ROUTES } from "../phone/routes.ts";

// The watch reads the answer as JSON (HTTP_RESPONSE_CONTENT_TYPE_JSON). "stored" is shown on the data field.
const ok = (n: number, stored: number) => Response.json({ result: "ok", in: n, stored });
const fail = (status: number, text: string) => Response.json({ result: text }, { status });

const enc = new TextEncoder();
/** Compares hashes byte by byte, so the time does not tell how much of the token was right. Same as in phone/. */
async function sameToken(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CONNECTIQ_TOKEN");
  if (!secret) return fail(503, "not configured");
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || !(await sameToken(token, secret))) return fail(401, "unauthorized");
  if (req.method !== "POST") return fail(405, "method not allowed");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400, "no json");
  }
  const points = fromWatch(body);
  if (points === "too many") return fail(413, "too many points");
  if (!points) return fail(400, "no points");

  const slug = new URL(req.url).searchParams.get("race") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: race, error } = await db.from("races").select("planned_start, actual_start, finished_at").eq("slug", slug).maybeSingle();
  if (error) {
    console.error("connectiq: races query failed");
    return fail(500, "error");
  }
  if (!race) return fail(404, "unknown race");

  const s = batchStats(points, Date.now());
  // Counters of the watch: requests tried and answered with 200 before this one. Failures show as a gap between them.
  const c = body as { tries?: unknown; ok?: unknown };
  const counter = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : "-");
  const log = (stored: number) =>
    console.log(`connectiq ${slug}: ${s.n} in, age ${s.ageS ?? "-"} s, hr ${s.hr}, fix ${s.fix}, cad ${s.cad ?? "-"}, ${stored} stored, watch ${counter(c.ok)}/${counter(c.tries)}`);
  const kept = keepPublic(points, race, ROUTES[slug] ?? null, Date.now()) as WatchPoint[];
  if (!kept.length) {
    log(0);
    return ok(s.n, 0);
  }

  // One point per THIN_MS also across requests and resends: the stored watch rows around the batch count.
  const times = kept.map((p) => p.atMs);
  const { data: stored, error: e1 } = await db
    .from("telemetry")
    .select("recorded_at")
    .eq("race_slug", slug)
    .eq("source", "connectiq")
    .gte("recorded_at", new Date(Math.min(...times) - THIN_MS).toISOString())
    .lte("recorded_at", new Date(Math.max(...times) + THIN_MS).toISOString());
  if (e1) {
    console.error("connectiq: telemetry query failed");
    return fail(500, "error");
  }
  const rows = toWatchRows(thin(kept, (stored ?? []).map((r: { recorded_at: string }) => Date.parse(r.recorded_at))) as WatchPoint[], slug);
  if (rows.length) {
    const { error: e2 } = await db.from("telemetry").upsert(rows, { onConflict: "race_slug,source,recorded_at", ignoreDuplicates: true });
    // No details: a failing row in the message would carry coordinates. 500 makes the watch keep the batch.
    if (e2) {
      console.error(`connectiq ${slug}: insert failed (${e2.code ?? "?"})`);
      return fail(500, "error");
    }
  }
  log(rows.length);
  return ok(s.n, rows.length);
});
