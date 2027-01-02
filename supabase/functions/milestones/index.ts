// Edge Function "milestones" (Deno, docs/tasks/081-claude-gaeste-push.md). Called every minute by pg_cron during a race.
// Finds the newest milestone of every running race and sends one push message per subscribed device.
// Deploy with verify_jwt = false: the scheduler sends its own secret. Never log endpoints or keys of subscriptions.

import { createClient } from "jsr:@supabase/supabase-js@2.119.0";
import * as webpush from "npm:web-push@4.0.0";
import { newestMilestone, pushMessage, racePoints, STALE_S, type MilestoneRace, type MilestoneRow, type Split } from "../_shared/milestones.ts";
import { START_SLACK_MS } from "../_shared/phone.ts";
import { startPass } from "../_shared/start.ts";
import { sameToken } from "../_shared/token.ts";
import { ROUTES } from "../phone/routes.ts";
import { RACES } from "./races.ts";

/** Same as MAX_RACE_MS in _shared/phone.ts plus the time a finish stays news. */
const WINDOW_MS = 7 * 3600_000 + STALE_S * 1000;
/** So far (km) the watch must have shown him on the course before the start is set without the button. */
const START_RUN_KM = 1;
/** Without a row this fresh he is no longer running: a reset after a rehearsal or the finish has to last. */
const START_FRESH_MS = 2 * 60_000;
const PAGE = 1000;
const PARALLEL = 10;

/** A race nobody has started yet. */
type OpenRace = Omit<MilestoneRace, "actual_start"> & { actual_start: null; planned_start: string };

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
  const COLUMNS = "slug, runner_name, planned_start, actual_start, finished_at, target_sec, distance_km";
  const since = new Date(now - WINDOW_MS).toISOString();
  const [started, open] = await Promise.all([
    db.from("races").select(COLUMNS).gte("actual_start", since).lte("actual_start", new Date(now).toISOString()),
    // Nobody has pressed the start: the watch can show it.
    db.from("races").select(COLUMNS).is("actual_start", null).is("finished_at", null).gte("planned_start", since).lte("planned_start", new Date(now + START_SLACK_MS).toISOString()),
  ]);
  const error = started.error ?? open.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const lineOf = (slug: string) => {
    if (!RACES[slug] || !ROUTES[slug]) throw new Error("no course");
    return { route: ROUTES[slug].map(([a, b]): [number, number] => [a, b]), km: [...RACES[slug].km] };
  };

  async function telemetry(slug: string, fromIso: string): Promise<MilestoneRow[]> {
    const rows: MilestoneRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error: e } = await db.from("telemetry").select("recorded_at, source, km, lat, lng").eq("race_slug", slug).gte("recorded_at", fromIso).order("recorded_at").order("id").range(from, from + PAGE - 1);
      if (e) throw new Error(`telemetry ${e.code}`);
      rows.push(...data);
      if (data.length < PAGE) return rows;
    }
  }

  /** Sets the start the watch measured, as if the button had been pressed on the mat. Null: not over it yet. */
  async function setStart(race: OpenRace): Promise<MilestoneRace | null> {
    const fromMs = Date.parse(race.planned_start) - START_SLACK_MS;
    const rows = await telemetry(race.slug, new Date(fromMs).toISOString());
    if (!rows.length || now - Date.parse(rows[rows.length - 1].recorded_at) > START_FRESH_MS) return null;
    const at = startPass(rows, lineOf(race.slug), fromMs, START_RUN_KM);
    if (at == null) return null;
    // Only while it is still open: a button pressed in the meantime wins.
    const { data, error: e } = await db.from("races").update({ actual_start: new Date(at).toISOString() }).eq("slug", race.slug).is("actual_start", null).is("finished_at", null).select(COLUMNS);
    if (e) throw new Error(`races ${e.code}`);
    return data.length ? data[0] : null;
  }

  async function run(race: MilestoneRace) {
    const course = RACES[race.slug];
    const line = lineOf(race.slug);
    const rows = await telemetry(race.slug, race.actual_start);
    const { data: splits, error: e1 } = await db.from("checkpoints").select("km, net_sec, created_at").eq("race_slug", race.slug).eq("src", "official");
    if (e1) throw new Error(`checkpoints ${e1.code}`);

    const points = racePoints(rows, Date.parse(race.actual_start), line, now);
    const m = newestMilestone(race, points, splits.map((s: Split) => ({ ...s, km: Number(s.km) })), now);
    if (!m) return { slug: race.slug, milestone: null };
    // A finish entered by mistake and taken back again: the real one must still go out.
    if (m.id !== "finish") {
      // Only this race: another race with the same actual_start must keep its finish claims.
      const { data: subs } = await db.from("push_subscriptions").select("id").eq("race_slug", race.slug);
      const ids = (subs ?? []).map((s: { id: string }) => s.id);
      if (ids.length) await db.from("push_sent").delete().eq("start_at", race.actual_start).eq("milestone", "finish").in("subscription_id", ids);
    }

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
  for (const race of [...(started.data ?? []), ...(open.data ?? [])] as (MilestoneRace | OpenRace)[]) {
    try {
      const running = race.actual_start == null ? await setStart(race) : race;
      report.push(running ? await run({ ...running, distance_km: Number(running.distance_km) }) : { slug: race.slug, milestone: null });
    } catch (e) {
      console.error(`milestones ${race.slug}: ${(e as Error).message}`);
      report.push({ slug: race.slug, error: (e as Error).message });
    }
  }
  return Response.json({ at: new Date(now).toISOString(), report });
});
