// Data layer of the race page (docs/tasks/018-claude-datenschicht.md), against a fake Supabase client.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteSplit, saveSettings, setRaceTimes, setSplit } from "../src/lib/live/admin";
import { deleteMessage, postMessage } from "../src/lib/live/guest";
import { deleteSighting, reportSeen } from "../src/lib/live/seen";
import { addSpot, deleteSpot } from "../src/lib/live/spots";
import { emptyState, onReload, onReturn, reloadRace, type LiveState } from "../src/lib/live/supabase";
import { MESSAGE_LIMIT, applyChange, subscribeRace, type Change } from "../src/lib/live/watch";
import { fakePage } from "./fixtures/page";

const SLUG = "barcelona-2027";
type Row = Record<string, unknown>;

const race = (over: Row = {}): Row => ({ slug: SLUG, runner_name: "Dima", planned_start: "2027-03-14T07:30:00Z", actual_start: null, finished_at: null, target_sec: 13500, bib: null, start_block: null, distance_km: 42.195, updated_at: "2026-11-24T10:00:00Z", ...over });
const spot = (id: string, km: number, over: Row = {}): Row => ({ id, race_slug: SLUG, name: `Spot ${id}`, km, author_name: "Anna", created_by: "u1", created_at: "2026-11-24T10:00:00Z", ...over });
const msg = (id: string, at: string, over: Row = {}): Row => ({ id, race_slug: SLUG, body: `Hallo ${id}`, km: null, author_name: "Anna", created_by: "u1", created_at: at, ...over });
const cp = (id: string, km: number, over: Row = {}): Row => ({ id, race_slug: SLUG, km, src: "official", net_sec: 1200, seen_at: null, author_name: "Dima", created_by: "u0", created_at: "2026-11-24T10:00:00Z", ...over });

/** Minimal stand-in for the parts of supabase-js the layer uses: select chains and one realtime channel. */
function fakeClient(tables: Record<string, Row[]>) {
  const queries: { table: string; columns: string; eq: [string, unknown][]; order: [string, boolean][]; limit?: number }[] = [];
  const handlers: { table: string; event: string; filter?: string; fn: (p: unknown) => void }[] = [];
  /** One per channel. */
  const statuses: ((s: string) => void)[] = [];
  let channels = 0;
  let removed = false;
  let fail = false;
  let held: (() => void)[] | null = null;
  const client = {
    from(table: string) {
      const q = { table, columns: "", eq: [] as [string, unknown][], order: [] as [string, boolean][], limit: undefined as number | undefined };
      queries.push(q);
      const chain = {
        select(columns: string) {
          q.columns = columns;
          return chain;
        },
        eq(col: string, val: unknown) {
          q.eq.push([col, val]);
          return chain;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          q.order.push([col, opts?.ascending ?? true]);
          return chain;
        },
        limit(n: number) {
          q.limit = n;
          return chain;
        },
        maybeSingle() {
          return chain;
        },
        then(resolve: (r: { data: unknown; error: unknown }) => void) {
          // The answer is fixed when the query starts, a held one only arrives later.
          let rows = tables[table].filter((r) => q.eq.every(([c, v]) => r[c] === v));
          if (q.limit != null) rows = rows.slice(0, q.limit);
          const answer = fail ? { data: null, error: { message: "offline" } } : { data: table === "races" ? (rows[0] ?? null) : rows, error: null };
          if (held) held.push(() => resolve(answer));
          else resolve(answer);
        },
      };
      return chain;
    },
    channel() {
      channels++;
      const ch = {
        on(_type: string, opts: { table: string; event: string; filter?: string }, fn: (p: unknown) => void) {
          handlers.push({ table: opts.table, event: opts.event, filter: opts.filter, fn });
          return ch;
        },
        subscribe(cb: (s: string) => void) {
          statuses.push(cb);
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      removed = true;
      return Promise.resolve("ok");
    },
  };
  // Like Realtime: a DELETE carries only the key, so a filter on another column never matches it.
  const emit = (table: string, eventType: string, n: Row, o: Row = {}) => {
    const hits = handlers.filter((h) => h.table === table && (h.event === "*" || h.event === eventType) && !(eventType === "DELETE" && h.filter));
    for (const h of hits) h.fn({ table, eventType, new: n, old: o });
  };
  return {
    client: client as unknown as SupabaseClient,
    queries,
    handlers,
    emit,
    statuses,
    status: (s: string) => statuses.at(-1)!(s),
    get removed() {
      return removed;
    },
    get channels() {
      return channels;
    },
    /** How often the race was loaded, one load is one query per table. */
    get loads() {
      return queries.filter((q) => q.table === "races").length;
    },
    setFail(on: boolean) {
      fail = on;
    },
    /** From now on answers wait until the returned function lets them through. */
    hold() {
      const mine: (() => void)[] = (held = []);
      return () => {
        if (held === mine) held = null;
        for (const answer of mine) answer();
      };
    },
    /** New answers come at once again, the held ones stay held. */
    answerAgain() {
      held = null;
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function start(tables: Record<string, Row[]>) {
  const fake = fakeClient(tables);
  const states: LiveState[] = [];
  const stop = subscribeRace(fake.client, SLUG, (s) => states.push(s));
  return { fake, states, stop, last: () => states[states.length - 1] };
}

describe("applyChange", () => {
  const base = (): LiveState => ({ ...emptyState(), spots: [spot("a", 10) as never], status: "live" });
  const change = (c: Partial<Change> & Pick<Change, "table" | "eventType">): Change => ({ new: {}, old: {}, ...c });

  it("fügt ein, sortiert Spots nach km", () => {
    const s = applyChange(base(), SLUG, change({ table: "spots", eventType: "INSERT", new: spot("b", 5) }));
    expect(s.spots.map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("ein Insert, das schon da ist, wird nicht doppelt", () => {
    const s = applyChange(base(), SLUG, change({ table: "spots", eventType: "INSERT", new: spot("a", 10) }));
    expect(s.spots).toHaveLength(1);
  });

  it("ändert und löscht über die id, auch wenn beim Löschen nur die id kommt", () => {
    let s = applyChange(base(), SLUG, change({ table: "spots", eventType: "UPDATE", new: spot("a", 12, { name: "Neu" }) }));
    expect(s.spots[0]).toMatchObject({ name: "Neu", km: 12 });
    s = applyChange(s, SLUG, change({ table: "spots", eventType: "DELETE", old: { id: "a" } }));
    expect(s.spots).toEqual([]);
  });

  it("ignoriert Zeilen eines anderen Rennens", () => {
    const s = applyChange(base(), SLUG, change({ table: "spots", eventType: "INSERT", new: spot("x", 3, { race_slug: "hamburg-2026" }) }));
    expect(s.spots.map((x) => x.id)).toEqual(["a"]);
  });

  it("macht aus numeric als Text eine Zahl", () => {
    const s = applyChange(base(), SLUG, change({ table: "spots", eventType: "INSERT", new: spot("b", "7.50" as never) }));
    expect(s.spots[0].km).toBe(7.5);
  });

  it("Nachrichten: neueste zuerst, höchstens 120", () => {
    const many = Array.from({ length: MESSAGE_LIMIT }, (_, i) => msg(`m${i}`, `2026-11-24T10:${String(i % 60).padStart(2, "0")}:00Z`) as never);
    const s = applyChange({ ...emptyState(), messages: many }, SLUG, change({ table: "messages", eventType: "INSERT", new: msg("neu", "2026-11-24T12:00:00Z") }));
    expect(s.messages).toHaveLength(MESSAGE_LIMIT);
    expect(s.messages[0].id).toBe("neu");
  });

  it("Rennzeile wird ersetzt", () => {
    const s = applyChange(base(), SLUG, change({ table: "races", eventType: "UPDATE", new: race({ actual_start: "2027-03-14T07:31:00Z" }) }));
    expect(s.race?.actual_start).toBe("2027-03-14T07:31:00Z");
  });
});

describe("subscribeRace", () => {
  const tables = () => ({
    races: [race(), race({ slug: "hamburg-2026" })],
    spots: [spot("a", 20), spot("b", 5), spot("x", 1, { race_slug: "hamburg-2026" })],
    messages: [msg("m1", "2026-11-24T10:00:00Z")],
    checkpoints: [cp("c1", 10)],
  });

  it("lädt beim Abonnieren sofort, nur dieses Rennen, mit ausgewählten Spalten", async () => {
    const { fake, last } = start(tables());
    expect(fake.queries).toHaveLength(0);
    expect(last().status).toBe("loading");
    fake.status("SUBSCRIBED");
    await flush();
    expect(last()).toMatchObject({ status: "live", race: { slug: SLUG } });
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
    for (const q of fake.queries) {
      expect(q.columns).not.toContain("*");
      expect(q.eq).toEqual([[q.table === "races" ? "slug" : "race_slug", SLUG]]);
    }
    expect(fake.queries.find((q) => q.table === "messages")?.limit).toBe(MESSAGE_LIMIT);
    expect(fake.handlers.filter((h) => h.event === "*").map((h) => h.filter)).toEqual([`slug=eq.${SLUG}`, `race_slug=eq.${SLUG}`, `race_slug=eq.${SLUG}`, `race_slug=eq.${SLUG}`]);
  });

  it("Änderungen während des Ladens gehen nicht verloren", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    fake.emit("spots", "INSERT", spot("c", 7));
    await flush();
    expect(last().spots.map((s) => s.id)).toEqual(["b", "c", "a"]);
  });

  it("ein Abbruch ändert den Status nicht, beim neuen Abonnieren wird alles neu geladen", async () => {
    const t = tables();
    const { fake, last } = start(t);
    fake.status("SUBSCRIBED");
    await flush();
    fake.status("CHANNEL_ERROR");
    expect(last().status).toBe("live");
    expect(last().spots).toHaveLength(2);
    // Without the channel a spot was added and missed.
    t.spots.push(spot("d", 30));
    fake.status("SUBSCRIBED");
    await flush();
    expect(last().status).toBe("live");
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a", "d"]);
  });

  it("Ladefehler: offline, die Daten bleiben", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await flush();
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await flush();
    expect(last().status).toBe("offline");
    expect(last().spots).toHaveLength(2);
  });

  it("Löschen kommt an, obwohl Realtime DELETE nicht nach Rennen filtern kann", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await flush();
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
    fake.emit("spots", "DELETE", {}, { id: "a" });
    fake.emit("spots", "DELETE", {}, { id: "fremd" });
    expect(last().spots.map((s) => s.id)).toEqual(["b"]);
  });

  it("Abbestellen entfernt den Kanal, danach kommt nichts mehr", async () => {
    const { fake, states, stop } = start(tables());
    fake.status("SUBSCRIBED");
    await flush();
    stop();
    const n = states.length;
    fake.emit("spots", "INSERT", spot("z", 2));
    expect(fake.removed).toBe(true);
    expect(states).toHaveLength(n);
  });
});

describe("subscribeRace: lädt nach einem Fehler von selbst nach", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const tables = () => ({ races: [race()], spots: [spot("a", 20)], messages: [msg("m1", "2026-11-24T10:00:00Z")], checkpoints: [cp("c1", 10)] });

  it("holt alles nach, ohne dass die Seite neu geladen wird", async () => {
    const { fake, last } = start(tables());
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(0);
    expect(last()).toMatchObject({ status: "offline", race: null, spots: [] });
    fake.setFail(false);
    await wait(3000);
    expect(last()).toMatchObject({ status: "live", race: { slug: SLUG } });
    expect([last().spots, last().messages, last().checkpoints].map((l) => l.length)).toEqual([1, 1, 1]);
    await wait(119_999);
    expect(fake.loads).toBe(2);
  });

  it("wartet jedes Mal länger, nach einem Erfolg wieder kurz", async () => {
    const { fake } = start(tables());
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(0);
    for (const ms of [3000, 10_000, 30_000, 30_000]) {
      const before = fake.loads;
      await wait(ms - 1);
      expect(fake.loads).toBe(before);
      await wait(1);
      expect(fake.loads).toBe(before + 1);
    }
    fake.setFail(false);
    await wait(30_000);
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(0);
    const before = fake.loads;
    await wait(3000);
    expect(fake.loads).toBe(before + 1);
  });

  it("ein neues Abonnieren ersetzt den geplanten Versuch, es gibt keinen Doppelabruf", async () => {
    const { fake, last } = start(tables());
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(1000);
    fake.setFail(false);
    fake.status("SUBSCRIBED");
    await wait(60_000);
    expect(fake.loads).toBe(2);
    expect(last().status).toBe("live");
  });

  it("nach einem gescheiterten Laden kommt der nächste Versuch auch ohne Kanal", async () => {
    const { fake, last } = start(tables());
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.setFail(false);
    fake.status("CHANNEL_ERROR");
    await wait(2999);
    expect(fake.loads).toBe(1);
    await wait(1);
    expect(last()).toMatchObject({ status: "live", race: { slug: SLUG } });
  });

  it("nach dem Abbestellen kommt kein Versuch mehr", async () => {
    const { fake, stop } = start(tables());
    fake.setFail(true);
    fake.status("SUBSCRIBED");
    await wait(0);
    stop();
    await wait(120_000);
    expect(fake.loads).toBe(1);
  });

  it("Änderungen während eines gescheiterten Ladens bleiben stehen", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.setFail(true);
    const release = fake.hold();
    fake.status("SUBSCRIBED");
    fake.emit("spots", "INSERT", spot("b", 7));
    release();
    await wait(0);
    expect(last().status).toBe("offline");
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
  });

  it("die späte Antwort eines alten Laufs überschreibt nichts, auch nicht während eines neuen", async () => {
    const t = tables();
    const { fake, last } = start(t);
    const releaseOld = fake.hold();
    fake.status("SUBSCRIBED");
    await wait(0);
    // The second run overtakes the first one and brings a spot the first did not see.
    const releaseSecond = fake.hold();
    t.spots.push(spot("neu", 30));
    fake.status("SUBSCRIBED");
    await wait(0);
    releaseSecond();
    await wait(0);
    expect(last().spots.map((s) => s.id)).toEqual(["a", "neu"]);
    // A third run is on its way when the first one finally answers.
    const releaseThird = fake.hold();
    fake.status("SUBSCRIBED");
    await wait(0);
    releaseOld();
    await wait(0);
    expect(last().spots.map((s) => s.id)).toEqual(["a", "neu"]);
    releaseThird();
    await wait(0);
    expect(last().spots.map((s) => s.id)).toEqual(["a", "neu"]);
  });

  it("fällt der Kanal während des Ladens aus, kommen die Daten trotzdem als live an, und es geht ohne ihn weiter", async () => {
    const { fake, last } = start(tables());
    const release = fake.hold();
    fake.status("SUBSCRIBED");
    fake.status("CHANNEL_ERROR");
    release();
    await wait(0);
    expect(last().spots).toHaveLength(1);
    expect(last().status).toBe("live");
    await wait(15_000);
    expect(fake.loads).toBe(2);
  });

  it("einen vom Server geschlossenen Kanal verbindet supabase-js nicht neu, also kommt ein neuer", async () => {
    const { fake, last, stop } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CLOSED");
    expect(last()).toMatchObject({ status: "live", spots: [{ id: "a" }] });
    await wait(9999);
    expect(fake.channels).toBe(1);
    await wait(1);
    expect(fake.channels).toBe(2);
    fake.status("SUBSCRIBED");
    await wait(0);
    expect(last().status).toBe("live");
    // Closed again and stopped while waiting: no third channel.
    fake.status("CLOSED");
    stop();
    await wait(60_000);
    expect(fake.channels).toBe(2);
  });

  it("nach CHANNEL_ERROR und TIMED_OUT bleibt es bei einem Kanal, den verbindet supabase-js selbst neu", async () => {
    const { fake } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CHANNEL_ERROR");
    fake.status("TIMED_OUT");
    await wait(60_000);
    expect(fake.channels).toBe(1);
  });

  it("ein geschlossener Kanal hat nichts mehr zu melden: sein spätes TIMED_OUT hält den neuen nicht auf", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.statuses[0]("CLOSED");
    fake.statuses[0]("TIMED_OUT");
    await wait(10_000);
    expect(fake.channels).toBe(2);
    fake.statuses[1]("SUBSCRIBED");
    await wait(0);
    fake.statuses[0]("TIMED_OUT");
    expect(last().status).toBe("live");
    // The new channel still counts as joined: the safety wait, not the short one.
    const before = fake.loads;
    await wait(119_999);
    expect(fake.loads).toBe(before);
  });
});

describe("Tab wieder sichtbar oder Gerät wieder online", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it("onReturn meldet beides zusammen einmal, verdeckt gar nicht, nach dem Ende nichts mehr", async () => {
    const page = fakePage();
    let n = 0;
    const off = onReturn(() => n++);
    page.hide();
    page.online();
    expect(n).toBe(0);
    page.show();
    page.online();
    expect(n).toBe(1);
    await wait(60_000);
    page.online();
    expect(n).toBe(2);
    off();
    await wait(60_000);
    page.show();
    page.online();
    expect(n).toBe(2);
  });

  it("subscribeRace lädt sofort nach, mit und ohne Kanal, nach dem Abbestellen nicht", async () => {
    const page = fakePage();
    const t = { races: [race()], spots: [spot("a", 20)], messages: [], checkpoints: [] };
    const { fake, last, stop } = start(t);
    page.show();
    await wait(0);
    expect(fake.loads).toBe(1);
    fake.status("SUBSCRIBED");
    await wait(60_000);
    expect(fake.loads).toBe(2);
    // Missed while the phone slept, the channel has not noticed yet.
    t.races[0] = race({ actual_start: "2027-03-14T07:34:00Z" });
    page.show();
    page.online();
    await wait(0);
    expect(fake.loads).toBe(3);
    expect(last()).toMatchObject({ status: "live", race: { actual_start: "2027-03-14T07:34:00Z" } });
    fake.status("CHANNEL_ERROR");
    await wait(6000);
    page.online();
    await wait(0);
    expect(fake.loads).toBe(4);
    stop();
    await wait(60_000);
    page.show();
    await wait(0);
    expect(fake.loads).toBe(4);
  });

  it("hängt gerade ein Laden, ersetzt es das neue", async () => {
    const page = fakePage();
    const { fake, last } = start({ races: [race()], spots: [spot("a", 20)], messages: [], checkpoints: [] });
    fake.hold();
    fake.status("SUBSCRIBED");
    await wait(6000);
    expect(last().status).toBe("loading");
    fake.answerAgain();
    page.show();
    await wait(0);
    expect(fake.loads).toBe(2);
    expect(last()).toMatchObject({ status: "live", spots: [{ id: "a" }] });
  });

  it("im verdeckten Tab lädt der Takt nicht, beim Zurückkommen sofort", async () => {
    const page = fakePage();
    const { fake } = start({ races: [race()], spots: [], messages: [], checkpoints: [] });
    fake.status("CHANNEL_ERROR");
    await wait(3000);
    expect(fake.loads).toBe(1);
    page.hide();
    await wait(3600_000);
    expect(fake.loads).toBe(1);
    page.show();
    await wait(0);
    expect(fake.loads).toBe(2);
    await wait(15_000);
    expect(fake.loads).toBe(3);
  });
});

describe("subscribeRace: ohne einen Kanal, der liefert", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const tables = () => ({ races: [race()], spots: [spot("a", 20)], messages: [msg("m1", "2026-11-24T10:00:00Z")], checkpoints: [cp("c1", 10)] });

  it("meldet sich der Kanal nicht, lädt die Seite nach 3 s und dann alle 15 s", async () => {
    const t = tables();
    const { fake, last } = start(t);
    fake.status("CHANNEL_ERROR");
    await wait(2999);
    expect(fake.loads).toBe(0);
    expect(last().status).toBe("loading");
    await wait(1);
    expect(last()).toMatchObject({ status: "live", race: { slug: SLUG }, spots: [{ id: "a" }] });
    t.spots.push(spot("b", 5));
    // supabase-js goes on trying and reports every failure, that moves nothing.
    for (const s of ["CHANNEL_ERROR", "TIMED_OUT", "CHANNEL_ERROR"]) {
      await wait(4900);
      fake.status(s);
    }
    expect(fake.loads).toBe(1);
    await wait(300);
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
    await wait(15_000);
    expect(fake.loads).toBe(3);
  });

  it("steht der Kanal und liefert nichts, lädt die Seite alle 120 s", async () => {
    const t = tables();
    const { fake, last } = start(t);
    fake.status("SUBSCRIBED");
    await wait(0);
    t.checkpoints.push(cp("c2", 15));
    await wait(119_999);
    expect(last().checkpoints).toHaveLength(1);
    await wait(1);
    expect(last().checkpoints).toHaveLength(2);
    expect(fake.loads).toBe(2);
  });

  it("jedes Warten ist um bis zu 20 % länger, damit nicht alle Seiten zugleich laden", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { fake } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(131_999);
    expect(fake.loads).toBe(1);
    await wait(1);
    expect(fake.loads).toBe(2);
  });

  it("bricht der Kanal ab, entscheidet erst das nächste Laden nach 15 s, ob die Seite offline ist", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(60_000);
    fake.setFail(true);
    fake.status("CHANNEL_ERROR");
    await wait(10_000);
    fake.status("TIMED_OUT");
    await wait(4999);
    expect(fake.loads).toBe(1);
    expect(last().status).toBe("live");
    await wait(1);
    expect(fake.loads).toBe(2);
    expect(last()).toMatchObject({ status: "offline", spots: [{ id: "a" }] });
  });

  it("schließt der Server den Kanal, laufen Laden und neuer Kanal nebeneinander", async () => {
    const { fake } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.status("CLOSED");
    await wait(10_000);
    expect(fake.channels).toBe(2);
    expect(fake.loads).toBe(1);
    await wait(5000);
    expect(fake.loads).toBe(2);
  });

  it("eine Anfrage ohne Antwort gilt nach 10 s als gescheitert, ihre späte Antwort zählt nicht mehr", async () => {
    const t = tables();
    const { fake, last } = start(t);
    const release = fake.hold();
    fake.status("SUBSCRIBED");
    await wait(9999);
    expect(last().status).toBe("loading");
    await wait(1);
    expect(last().status).toBe("offline");
    release();
    await wait(0);
    expect(last()).toMatchObject({ status: "offline", spots: [] });
    t.spots.push(spot("b", 5));
    await wait(3000);
    expect(last()).toMatchObject({ status: "live" });
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
  });

  it("während eine Anfrage hängt, kommen Änderungen über den Kanal weiter an", async () => {
    const { fake, last } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    fake.hold();
    fake.status("SUBSCRIBED");
    fake.emit("spots", "INSERT", spot("b", 5));
    expect(last().spots.map((s) => s.id)).toEqual(["b", "a"]);
    await wait(10_000);
    expect(last()).toMatchObject({ status: "offline", spots: [{ id: "b" }, { id: "a" }] });
  });

  it("ein Laden ohne Neues meldet nichts", async () => {
    const { fake, states, last } = start(tables());
    fake.status("SUBSCRIBED");
    await wait(0);
    const n = states.length;
    await wait(240_000);
    expect(fake.loads).toBe(3);
    expect(states).toHaveLength(n);
    // The status alone counts as new.
    fake.setFail(true);
    await wait(120_000);
    expect(states).toHaveLength(n + 1);
    expect(last().status).toBe("offline");
  });

  it("nach dem Abbestellen lädt nichts mehr, auch ohne Kanal", async () => {
    const { fake, states, stop } = start(tables());
    fake.status("CHANNEL_ERROR");
    await wait(3000);
    fake.hold();
    await wait(15_000);
    const n = states.length;
    stop();
    await wait(600_000);
    expect(fake.loads).toBe(2);
    expect(states).toHaveLength(n);
  });
});

describe("reloadRace: nach einem eigenen Eintrag", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it("lädt sofort, und ein Laden von davor bringt den gelöschten Spot nicht zurück", async () => {
    const t = { races: [race()], spots: [spot("a", 20), spot("b", 5)], messages: [], checkpoints: [] };
    const { fake, last, stop } = start(t);
    fake.status("CHANNEL_ERROR");
    await wait(3000);
    const releaseOld = fake.hold();
    // At most 18 s, the wait is stretched by up to 20 %.
    await wait(18_000);
    fake.answerAgain();
    t.spots = [t.spots[1]];
    reloadRace();
    await wait(0);
    expect(last().spots.map((s) => s.id)).toEqual(["b"]);
    releaseOld();
    await wait(0);
    expect(last().spots.map((s) => s.id)).toEqual(["b"]);
    const loads = fake.loads;
    stop();
    reloadRace();
    await wait(0);
    expect(fake.loads).toBe(loads);
  });

  const settings = { runner_name: "Dima", bib: null, start_block: null, planned_start: "2027-03-14T07:30:00Z", target_sec: 13500 };
  const writes: [string, (c: SupabaseClient) => Promise<{ error?: string }>][] = [
    ["postMessage", (c) => postMessage(c, SLUG, "Lauf!")],
    ["deleteMessage", (c) => deleteMessage(c, "m1")],
    ["addSpot", (c) => addSpot(c, SLUG, "Port Vell", 23.7)],
    ["deleteSpot", (c) => deleteSpot(c, "a")],
    ["reportSeen", (c) => reportSeen(c, SLUG, 12.3)],
    ["deleteSighting", (c) => deleteSighting(c, "c1")],
    ["saveSettings", (c) => saveSettings(c, SLUG, settings)],
    ["setRaceTimes", (c) => setRaceTimes(c, SLUG, null, null)],
    ["setSplit", (c) => setSplit(c, SLUG, 21.097, 6067)],
    ["deleteSplit", (c) => deleteSplit(c, "c1")],
  ];
  it.each(writes)("%s lädt nach, wenn es geklappt hat, sonst nicht", async (_name, write) => {
    /** Every write ends with the same answer. */
    const client = (error: unknown) => {
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : [{}], error }).then(ok) };
      for (const m of ["insert", "delete", "update", "eq", "select"]) q[m] = () => q;
      return { from: () => q, rpc: () => q } as unknown as SupabaseClient;
    };
    let loads = 0;
    const off = onReload(() => loads++);
    expect(await write(client({ message: "nein" }))).toEqual({ error: expect.any(String) });
    expect(loads).toBe(0);
    expect(await write(client(null))).toEqual({});
    expect(loads).toBe(1);
    off();
  });
});
