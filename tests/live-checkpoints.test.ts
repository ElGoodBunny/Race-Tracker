// Checkpoints as anchors of the 3D view (docs/tasks/058-claude-live-checkpoints.md): without fresh telemetry the view
// shows the km of the status card, with fresh telemetry the measured one, and the change never steps back.
import { describe, expect, it } from "vitest";
import hamburgJson from "../src/content/races/hamburg-2026.json";
import type { CourseData } from "../src/lib/course";
import type { ReplaySample } from "../src/lib/replay";
import type { Sample } from "../src/lib/live/source";
import { raceEstimate, raceInputs, type RacePlan } from "../src/lib/live/spots";
import type { CheckpointRow, RaceRow } from "../src/lib/live/supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, createLiveSource, liveTime } from "../src/lib/live/telemetry";

const hamburg = hamburgJson.course as unknown as CourseData;
const START = Date.parse("2026-04-26T07:30:00Z");
const iso = (t: number) => new Date(START + t * 1000).toISOString();
const plan: RacePlan = { plannedStart: iso(0), targetSec: 12600, distanceKm: hamburgJson.distanceKm };
/** The database has another target time than the race file: the card takes the database one, the view must too. */
const raceRow: RaceRow = {
  slug: "hamburg-2026",
  runner_name: "Dima",
  planned_start: iso(0),
  actual_start: iso(0),
  finished_at: null,
  target_sec: 6600,
  bib: null,
  start_block: null,
  distance_km: hamburgJson.distanceKm,
  updated_at: iso(0),
};
let n = 0;
const official = (km: number, netSec: number): CheckpointRow => ({ id: `c${++n}`, race_slug: "hamburg-2026", km, src: "official", net_sec: netSec, seen_at: null, author_name: "Dima", created_by: null, created_at: iso(netSec + 5) });
const seen = (km: number, t: number): CheckpointRow => ({ id: `c${++n}`, race_slug: "hamburg-2026", km, src: "seen", net_sec: null, seen_at: iso(t), author_name: "Anna", created_by: null, created_at: iso(t + 2) });
/** When a checkpoint is known on the page: a split after it was run, a sighting when it was entered. */
const knownAt = (c: CheckpointRow) => (c.net_sec != null ? START + c.net_sec * 1000 : Date.parse(c.created_at));

const card = (rows: CheckpointRow[], now: number) => ({ ...raceInputs(raceRow, rows, plan, now), leadS: LIVE_DELAY_S });
const newSource = (rows: CheckpointRow[], now: number) => createLiveSource({ staleS: LIVE_STALE_S, course: hamburg, targetSec: plan.targetSec, card: card(rows, now) });
/** What the status card shows at wall time now, and what the 3D view shows at the same moment. */
const cardKm = (rows: CheckpointRow[], now: number) => raceEstimate(raceRow, rows, plan, now).km;
const shownT = (now: number) => liveTime(now, START, null);

/**
 * Plays wall time from a to b (s after the start) in steps of 1 s like the page: checkpoints and telemetry points reach
 * the source when they are known, the view samples at the shown time. Returns the samples and the card km per step.
 */
function play(a: number, b: number, rows: CheckpointRow[], points: (wall: number) => ReplaySample[]) {
  const now = (wall: number) => START + wall * 1000;
  const cps = (wall: number) => rows.filter((c) => knownAt(c) <= now(wall));
  const live = newSource(cps(a), now(a));
  const out: Sample[] = [];
  const cards: number[] = [];
  let cpCount = cps(a).length;
  let ptCount = -1;
  for (let wall = a; wall <= b; wall++) {
    const t = shownT(now(wall));
    const c = cps(wall);
    if (c.length !== cpCount) {
      cpCount = c.length;
      live.setCard(card(c, now(wall)), t);
    }
    const p = points(wall);
    if (p.length !== ptCount) {
      // Like the page: the first points fade in only when an empty load showed the estimate before them.
      live.setPoints(p, t, ptCount === 0);
      ptCount = p.length;
    }
    out.push(live.sampleAt(t));
    cards.push(cardKm(c, now(wall)));
  }
  return { out, cards };
}

/**
 * km never goes back, and never moves faster than 1.5 times the runner. The fastest pace in these cases is about
 * 4:30 min/km (3.7 m/s after the sighting at km 11), so 5.6 m/s.
 */
function expectSmooth(samples: Sample[]) {
  for (let i = 1; i < samples.length; i++) {
    const dkm = samples[i].km - samples[i - 1].km;
    expect(dkm, `at t=${samples[i].t}`).toBeGreaterThanOrEqual(-1e-9);
    expect(dkm / (samples[i].t - samples[i - 1].t || 1), `at t=${samples[i].t}`).toBeLessThanOrEqual(0.0056);
  }
}

/** Synthetic watch at 5:00 /km, offset km ahead of the 5:00 /km of the splits below. */
const watch = (from: number, to: number, offset: number): ReplaySample[] => {
  const pts: ReplaySample[] = [];
  for (let t = from; t <= to; t += 10) pts.push({ t, km: t / 300 + offset, lat: 0, lng: 0, hr: 150, cad: 170, alt: 10 });
  return pts;
};
const rows = [official(5, 1500), seen(10.2, 3050)];

describe("3D view without telemetry (058)", () => {
  it("shows the km of the status card for the same checkpoints, within 50 m", () => {
    for (const wall of [120, 900, 1600, 2500, 3060, 3400, 4800, 6000]) {
      const now = START + wall * 1000;
      const known = rows.filter((c) => knownAt(c) <= now);
      const live = newSource(known, now);
      live.setPoints([], shownT(now));
      expect(Math.abs(live.sampleAt(shownT(now)).km - cardKm(known, now)), `at ${wall} s`).toBeLessThanOrEqual(0.05);
    }
  });

  it("shows the plan km of the card without checkpoints, with the target time from the database", () => {
    for (const wall of [300, 2000, 5000]) {
      const now = START + wall * 1000;
      const live = newSource([], now);
      live.setPoints([], shownT(now));
      expect(Math.abs(live.sampleAt(shownT(now)).km - cardKm([], now)), `at ${wall} s`).toBeLessThanOrEqual(0.05);
    }
    // 6600 s for the database, the file would be 12600 s: at 2000 s that is 6.4 against 3.3 km.
    expect(cardKm([], START + 2000_000)).toBeGreaterThan(6);
  });

  it("a new checkpoint fades in without a step back and catches up with the card", () => {
    const ahead = [official(5, 1500), seen(11, 3100)];
    const behind = [official(5, 1500), seen(9.9, 3100)];
    for (const list of [ahead, behind]) {
      const { out, cards } = play(2000, 4200, list, () => []);
      expectSmooth(out);
      expect(Math.abs(out.at(-1)!.km - cards.at(-1)!)).toBeLessThanOrEqual(0.05);
      expect(out.every((s) => s.quality === "estimated")).toBe(true);
    }
  });
});

describe("change between checkpoints and telemetry (058)", () => {
  it("telemetry after checkpoints wins without a jump", () => {
    // The watch starts at 3000 s, 400 m ahead of the splits. Each point is known 10 s after it was recorded.
    const pts = watch(3000, 6000, 0.4);
    const { out } = play(2400, 4600, rows, (wall) => pts.filter((p) => p.t <= wall - 10));
    expectSmooth(out);
    const last = out.at(-1)!;
    expect(last.quality).toBe("measured");
    expect(last.km).toBeCloseTo(last.t / 300 + 0.4, 2);
  });

  it("opening the page with telemetry there shows the measured km at once, not the card", () => {
    const pts = watch(0, 3600, 0.4);
    const { out } = play(3400, 3420, rows, (wall) => pts.filter((p) => p.t <= wall - 10));
    expect(out[0].quality).toBe("measured");
    expect(out[0].km).toBeCloseTo(out[0].t / 300 + 0.4, 3);
  });

  it("after the telemetry stops it runs on from the last measurement, a newer checkpoint takes over without a step back", () => {
    const pts = watch(0, 3600, 0.4);
    const later = [...rows, seen(14, 4300)];
    const { out, cards } = play(3400, 5600, later, (wall) => pts.filter((p) => p.t <= wall - 10));
    expectSmooth(out);
    // Before the new checkpoint: the measured pace goes on, not back to the card (10.2 km at 3050 s, 70 m behind).
    const before = out.find((s) => s.t === 4200)!;
    expect(before.quality).toBe("estimated");
    expect(Math.abs(before.km - (4200 / 300 + 0.4))).toBeLessThan(0.1);
    // After it: the card again.
    expect(Math.abs(out.at(-1)!.km - cards.at(-1)!)).toBeLessThanOrEqual(0.05);
  });

  it("older checkpoints do not replace a stale measurement", () => {
    const pts = watch(0, 3600, 0.4);
    const { out, cards } = play(3400, 5000, rows, (wall) => pts.filter((p) => p.t <= wall - 10));
    expectSmooth(out);
    const last = out.at(-1)!;
    expect(Math.abs(last.km - (last.t / 300 + 0.4))).toBeLessThan(0.1);
    expect(last.km - cards.at(-1)!).toBeGreaterThan(0.2);
  });
});
