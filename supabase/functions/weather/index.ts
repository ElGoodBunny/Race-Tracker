// Edge Function "weather" (Deno, docs/tasks/031-claude-wetter-live.md). Called every 15 min by pg_cron.
// For every race with a weather point whose start is between two days ahead and six hours ago, it fetches the
// 15 min values of race day from Open-Meteo and upserts them into public.weather with the service role.
// Data: Open-Meteo.com, CC BY 4.0. Viewers read the table, their browser never talks to Open-Meteo.

import { createClient } from "jsr:@supabase/supabase-js@2.119.0";
import { fromOpenMeteo, inFetchWindow, toRows, weatherFetchStart } from "../_shared/weather.ts";
import { sameToken } from "../_shared/token.ts";

// Open-Meteo picks the best model for the place (ICON-D2 in Germany, AROME or ECMWF in Spain). Stored per row.
const MODEL = "best_match";
const FIELDS = "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_direction_10m,weather_code,is_day";

Deno.serve(async (req) => {
  // Only the scheduler knows the secret. Without it anyone with the public URL could make us call Open-Meteo.
  const secret = Deno.env.get("WEATHER_CRON_SECRET");
  if (!secret || !(await sameToken(req.headers.get("x-cron-secret") ?? "", secret))) return new Response("forbidden", { status: 403 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: races, error } = await db
    .from("races")
    .select("slug, planned_start, actual_start, finished_at, weather_lat, weather_lng")
    .not("weather_lat", "is", null)
    .not("weather_lng", "is", null)
    .not("planned_start", "is", null)
    .is("finished_at", null);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const now = Date.now();
  const report: { slug: string; rows?: number; error?: string }[] = [];
  for (const r of races ?? []) {
    const start = weatherFetchStart(r.planned_start, r.actual_start, now);
    if (!inFetchWindow(start, now)) continue;
    const day = new Date(start).toISOString().slice(0, 10);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${r.weather_lat}&longitude=${r.weather_lng}&start_date=${day}&end_date=${day}&minutely_15=${FIELDS}&timezone=UTC&timeformat=unixtime&models=${MODEL}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
      const rows = toRows(fromOpenMeteo(await res.json(), { model: MODEL }), r.slug, new Date().toISOString());
      const { error: e } = await db.from("weather").upsert(rows, { onConflict: "race_slug,valid_at" });
      if (e) throw new Error(e.message);
      report.push({ slug: r.slug, rows: rows.length });
    } catch (e) {
      report.push({ slug: r.slug, error: (e as Error).message });
    }
  }
  return Response.json({ at: new Date(now).toISOString(), report });
});
