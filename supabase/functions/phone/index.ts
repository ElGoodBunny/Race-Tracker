// Edge Function "phone" (Deno, docs/tasks/072-claude-handy-quelle.md). Backup source when LiveTrack fails: the Overland
// app on Dima's iPhone posts batches of positions here, ?race=<slug> names the race. public.telemetry is readable by
// everyone, so only points inside the race window, close to the course, not in the future and accurate are stored
// (keepPublic). Deploy with verify_jwt = false: Overland sends its own token as Bearer, not a Supabase JWT.
// Never log the token or coordinates.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { THIN_MS, fromOverland, keepPublic, thin, toRows } from "../_shared/phone.ts";
import { ROUTES } from "./routes.ts";

// Overland counts a request as done only with exactly this answer. Otherwise it keeps the points and sends them again.
const OK = () => Response.json({ result: "ok" });
const fail = (status: number, text: string) => new Response(text, { status });

const enc = new TextEncoder();
/** Compares hashes byte by byte, so the time does not tell how much of the token was right. */
async function sameToken(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("PHONE_TOKEN");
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
  const points = fromOverland(body);
  if (points === "too many") return fail(413, "too many locations");
  if (!points) return fail(400, "no locations");

  const slug = new URL(req.url).searchParams.get("race") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: race, error } = await db.from("races").select("planned_start, actual_start, finished_at").eq("slug", slug).maybeSingle();
  if (error) {
    console.error("phone: races query failed");
    return fail(500, "error");
  }
  if (!race) return fail(404, "unknown race");

  const kept = keepPublic(points, race, ROUTES[slug] ?? null, Date.now());
  if (!kept.length) {
    console.log(`phone ${slug}: ${points.length} in, 0 stored`);
    return OK();
  }

  // One point per THIN_MS also across requests and resends: the stored phone rows around the batch count.
  const times = kept.map((p) => p.atMs);
  const { data: stored, error: e1 } = await db
    .from("telemetry")
    .select("recorded_at")
    .eq("race_slug", slug)
    .eq("source", "phone")
    .gte("recorded_at", new Date(Math.min(...times) - THIN_MS).toISOString())
    .lte("recorded_at", new Date(Math.max(...times) + THIN_MS).toISOString());
  if (e1) {
    console.error("phone: telemetry query failed");
    return fail(500, "error");
  }
  const rows = toRows(thin(kept, (stored ?? []).map((r: { recorded_at: string }) => Date.parse(r.recorded_at))), slug);
  if (rows.length) {
    const { error: e2 } = await db.from("telemetry").upsert(rows, { onConflict: "race_slug,source,recorded_at", ignoreDuplicates: true });
    // No details: a failing row in the message would carry coordinates. 500 makes the app send the batch again.
    if (e2) {
      console.error(`phone ${slug}: insert failed (${e2.code ?? "?"})`);
      return fail(500, "error");
    }
  }
  console.log(`phone ${slug}: ${points.length} in, ${rows.length} stored`);
  return OK();
});
