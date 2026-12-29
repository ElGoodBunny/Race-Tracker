// A Supabase project for the browser checks: REST and Realtime of the placeholder host in playwright.config.ts, so the
// rows come through the real supabase-js. Barcelona has started, with a watch at 5:00 /km (the plan is slower).
import type { Page, WebSocketRoute } from "@playwright/test";

export const SLUG = "barcelona-2027";
export const START_S = 3600;
type Row = Record<string, unknown>;

export async function fakeProject(page: Page) {
  const start = Date.now() - START_S * 1000;
  const iso = (sec: number) => new Date(start + sec * 1000).toISOString();
  const spot = (n: number, name: string, km: number, by: string | null = null): Row => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, race_slug: SLUG, name, km, author_name: "Anna", created_by: by, created_at: iso(n) });
  const watchRow = (t: number) => ({ recorded_at: iso(t), source: "connectiq", km: t / 300, lat: null, lng: null, hr: 150, cadence: 170, altitude: 12, distance_m: null });
  const tables: Record<string, Row[]> = {
    races: [{ slug: SLUG, runner_name: "Dima", planned_start: iso(0), actual_start: iso(0), finished_at: null, target_sec: 13500, bib: null, start_block: null, distance_km: 42.195, updated_at: iso(0) }],
    spots: [spot(1, "Anna und Ben", 30)],
    messages: [],
    checkpoints: [],
    profiles: [],
    telemetry: Array.from({ length: START_S / 5 + 1 }, (_, i) => watchRow(i * 5)),
  };
  /** Answers of the functions, for example is_admin. */
  const functions: Record<string, unknown> = {};
  /** Per topic: how to send an event into the channel and what the page listens to there. */
  const channels = new Map<string, { send: (event: string, payload: unknown) => void; changes: { id: number; table: string; event: string; filter?: string }[] }>();
  const sockets = new Set<WebSocketRoute>();
  let blocked = false;
  const project = {
    start,
    iso,
    spot,
    tables,
    functions,
    /** The joined channels, one entry per join. */
    topics: [] as string[],
    /** true: every REST answer is an error. */
    down: false,
    /** true: REST requests get no answer at all, also not later. */
    hang: false,
    /** From now on no WebSocket: the open ones end, new ones are closed at once, as behind a network that blocks them. */
    async blockSockets() {
      blocked = true;
      channels.clear();
      await Promise.all([...sockets].map((ws) => ws.close()));
    },
    /** Ends a channel like the server does. */
    close: (topic: string) => channels.get(topic)!.send("phx_close", {}),
    /**
     * A changed row in the table and through Realtime. Like there a DELETE carries only the key and passes no filter.
     * For a channel that delivers nothing change `tables` instead.
     */
    change(table: string, type: "INSERT" | "UPDATE" | "DELETE", row: Row) {
      const key = table === "races" ? "slug" : "id";
      tables[table] = tables[table].filter((r) => r[key] !== row[key]);
      if (type !== "DELETE") tables[table].push(row);
      for (const { send, changes } of channels.values()) {
        const ids = changes.filter((c) => c.table === table && (c.event === "*" || c.event === type) && !(type === "DELETE" && c.filter)).map((c) => c.id);
        const rows = type === "DELETE" ? { old_record: { [key]: row[key] } } : { record: row, old_record: { [key]: row[key] } };
        if (ids.length) send("postgres_changes", { ids, data: { schema: "public", table, type, commit_timestamp: iso(0), columns: [], errors: null, ...rows } });
      }
    },
    /** The page opens with this person signed in. Call it before goto(). With a negative ttl the session needs a new token. */
    async signIn(id: string, user: Row = { is_anonymous: true }, ttl = 86_400) {
      const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const exp = Math.floor(Date.now() / 1000) + ttl;
      const session = { access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: id, exp, role: "authenticated" })}.x`, refresh_token: "x", token_type: "bearer", expires_in: 86_400, expires_at: exp, user: { id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: iso(0), ...user } };
      await page.addInitScript((s) => localStorage.setItem("sb-127-auth-token", s), JSON.stringify(session));
    },
  };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await page.route("http://127.0.0.1:54321/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers: cors });
    if (project.hang) return;
    if (project.down) return route.fulfill({ status: 500, headers: cors, json: { message: "down" } });
    const url = new URL(request.url());
    const name = url.pathname.split("/").pop()!;
    if (url.pathname.includes("/rpc/")) return route.fulfill({ headers: cors, json: functions[name] ?? null });
    if (request.method() === "DELETE") {
      const gone = tables[name].filter((r) => url.searchParams.get("id") === `eq.${r.id}`);
      for (const row of gone) project.change(name, "DELETE", row);
      return route.fulfill({ status: 204, headers: cors });
    }
    const ask = url.searchParams;
    const after = Number(ask.get("id")?.replace("gt.", "") ?? 0);
    const from = Number(ask.get("offset") ?? 0);
    // Telemetry has numbers as ids, in the order the rows came in.
    const rows = name === "telemetry" ? tables.telemetry.map((r, i): Row => ({ id: i + 1, ...r })).filter((r) => Number(r.id) > after) : (tables[name] ?? []);
    const single = request.headers().accept?.includes("vnd.pgrst.object");
    return route.fulfill({ headers: cors, json: single ? rows[0] : rows.slice(from, from + Math.min(1000, Number(ask.get("limit") ?? 1000))) });
  });
  await page.routeWebSocket(/127\.0\.0\.1:54321/, (ws) => {
    if (blocked) return void ws.close();
    sockets.add(ws);
    ws.onMessage((raw) => {
      // Realtime sends [join_ref, ref, topic, event, payload], older versions an object.
      const m = JSON.parse(String(raw));
      const [joinRef, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
      const send = (e: string, r: string | null, p: unknown) => ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, r, topic, e, p] : { join_ref: joinRef, ref: r, topic, event: e, payload: p }));
      if (event === "phx_join") {
        project.topics.push(topic);
        const changes = (payload.config?.postgres_changes ?? []).map((c: object, i: number) => ({ ...c, id: i + 1 }));
        channels.set(topic, { send: (e, p) => send(e, null, p), changes });
        send("phx_reply", ref, { status: "ok", response: { postgres_changes: changes } });
        send("system", null, { status: "ok", extension: "postgres_changes", message: "Subscribed to PostgreSQL", channel: topic });
      } else send("phx_reply", ref, { status: "ok", response: {} });
    });
  });
  return project;
}
