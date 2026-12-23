// Edge Function "milestones" (Deno, docs/tasks/081-claude-gaeste-push.md). Called every minute by pg_cron during a race.
// Finds the newest milestone of every running race and sends one push message per subscribed device.
// Deploy with verify_jwt = false: the scheduler sends its own secret. Never log endpoints or keys of subscriptions.

import { createClient } from "jsr:@supabase/supabase-js@2.119.0";
import * as webpush from "npm:web-push@4.0.0";
import { newestMilestone, pushMessage, racePoints, STALE_S, type MilestoneRace, type MilestoneRow, type Split } from "../_shared/milestones.ts";
import { sameToken } from "../_shared/token.ts";
import { ROUTES } from "../phone/routes.ts";
import { RACES } from "./races.ts";

/** Same as MAX_RACE_MS in _shared/phone.ts plus the time a finish stays news. */
const WINDOW_MS = 7 * 3600_000 + STALE_S * 1000;
const PAGE = 1000;
const PARALLEL = 10;

interface Subscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("MILESTONE_CRON_SECRET");
  if (!secret || !(await sameToken(req.headers.get("x-cron-secret") ?? "", secret))) return new Response("forbidden", { status: 403 });
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  // Contact for the push services: https address of the page or mailto.
  const subject = Deno.env.get("VAPID_SUBJECT");
  if (!publicKey || !privateKey || !subject) return new Response("not configured", { status: 503 });
  const vapidDetails = { subject, publicKey, privateKey };

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const now = Date.now();
  const { data: races, error } = await db
    .from("races")
    .select("slug, runner_name, actual_start, finished_at, target_sec, distance_km")
    .gte("actual_start", new Date(now - WINDOW_MS).toISOString())
    .lte("actual_start", new Date(now).toISOString());
  if (error) return Response.json({ error: error.message }, { status: 500 });

  async function run(race: MilestoneRace) {
    const course = RACES[race.slug];
    if (!course || !ROUTES[race.slug]) throw new Error("no course");
    const rows: MilestoneRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error: e } = await db.from("telemetry").select("recorded_at, source, km, lat, lng").eq("race_slug", race.slug).gte("recorded_at", race.actual_start).order("recorded_at").order("id").range(from, from + PAGE - 1);
      if (e) throw new Error(`telemetry ${e.code}`);
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    const { data: splits, error: e1 } = await db.from("checkpoints").select("km, net_sec, created_at").eq("race_slug", race.slug).eq("src", "official");
    if (e1) throw new Error(`checkpoints ${e1.code}`);

    const points = racePoints(rows, Date.parse(race.actual_start), { route: ROUTES[race.slug].map(([a, b]) => [a, b]), km: [...course.km] }, now);
    const m = newestMilestone(race, points, splits.map((s: Split) => ({ ...s, km: Number(s.km) })), now);
    if (!m) return { slug: race.slug, milestone: null };

    // Claims the message for each device first, so two runs at the same time never send it twice.
    const passedAt = new Date(Date.parse(race.actual_start) + m.t * 1000).toISOString();
    const { data: due, error: e2 } = await db.rpc("claim_push", { slug: race.slug, start_at: race.actual_start, milestone: m.id, passed_at: passedAt });
    if (e2) throw new Error(`claim_push ${e2.code}`);

    const payload = JSON.stringify(pushMessage(race, m, course.timezone));
    const count = { sent: 0, gone: 0, failed: 0 };
    async function send(s: Subscription) {
      let status = 0;
      try {
        // The library only encrypts and signs, fetch sends. No redirects: the endpoint was checked, its target was not.
        const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails, TTL: STALE_S, urgency: "high" });
        const res = await fetch(r.endpoint, { method: "POST", headers: r.headers as Record<string, string>, body: r.body as BodyInit, redirect: "error", signal: AbortSignal.timeout(10_000) });
        status = res.status;
        await res.body?.cancel();
      } catch (e) {
        console.error(`milestones ${race.slug}: send failed (${(e as Error).name})`);
      }
      if (status >= 200 && status < 300) count.sent++;
      // The device has switched the messages off or the browser is gone.
      else if (status === 404 || status === 410) {
        count.gone++;
        await db.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        // Free again, the next run tries once more until the milestone is old news.
        count.failed++;
        if (status) console.error(`milestones ${race.slug}: push service answered ${status}`);
        await db.from("push_sent").delete().eq("subscription_id", s.id).eq("start_at", race.actual_start).eq("milestone", m!.id);
      }
    }
    const queue = [...(due as Subscription[])];
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) await send(s);
    }));
    return { slug: race.slug, milestone: m.id, ...count };
  }

  const report = [];
  for (const race of races as MilestoneRace[]) {
    try {
      report.push(await run({ ...race, distance_km: Number(race.distance_km) }));
    } catch (e) {
      console.error(`milestones ${race.slug}: ${(e as Error).message}`);
      report.push({ slug: race.slug, error: (e as Error).message });
    }
  }
  return Response.json({ at: new Date(now).toISOString(), report });
});
