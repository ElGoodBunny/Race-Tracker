// Milestones for the push messages (docs/tasks/081-claude-gaeste-push.md), checked with the recording from Hamburg.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRecording, planTicks } from "../scripts/lib/replay-telemetry";
import barcelona from "../src/content/races/barcelona-2027.json";
import hamburg from "../src/content/races/hamburg-2026.json";
import { latLngAt, type CourseData } from "../src/lib/course";
import { milestones, newestMilestone, pushMessage, racePoints, type MilestoneRace, type MilestoneRow, type Reached } from "../supabase/functions/_shared/milestones";
import { RACES } from "../supabase/functions/milestones/races";
import { ROUTES } from "../supabase/functions/phone/routes";

const START = Date.parse("2027-03-14T07:30:00Z");
const race = (r: Partial<MilestoneRace> = {}): MilestoneRace => ({ slug: "barcelona-2027", runner_name: "Dima", actual_start: new Date(START).toISOString(), finished_at: null, target_sec: 13500, distance_km: 42.195, ...r });
const course = (slug: string) => ({ route: ROUTES[slug].map(([a, b]) => [a, b] as [number, number]), km: [...RACES[slug].km] });
const at = (sec: number) => START + sec * 1000;
/** A watch at 5:20 per km with a course km in every row. */
const watch = (to: number, from = 0, source = "connectiq"): MilestoneRow[] =>
  Array.from({ length: Math.floor((to - from) / 5) + 1 }, (_, i) => from + i * 5).map((t) => ({ recorded_at: new Date(at(t)).toISOString(), source, km: Math.min(42.195, t / 320), lat: null, lng: null }));
const points = (rows: MilestoneRow[], nowS = 14000) => racePoints(rows, START, course("barcelona-2027"), at(nowS));
const c = barcelona.course as unknown as CourseData;
const gps = (r: MilestoneRow, km = r.km!) => ({ ...r, km: null, lat: latLngAt(c, km)[0], lng: latLngAt(c, km)[1] });
const split = (km: number, net_sec: number, enteredS = net_sec + 20) => ({ km, net_sec, created_at: new Date(at(enteredS)).toISOString() });

describe("copy of the races", () => {
  it("has every race in src/content/races, no other, and matches the content files", () => {
    const races = readdirSync("src/content/races").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`src/content/races/${f}`, "utf8")));
    for (const r of races) expect(RACES[r.slug], r.slug).toEqual({ timezone: r.timezone, km: r.course.km });
    expect(Object.keys(RACES).sort()).toEqual(races.map((r) => r.slug).sort());
  });
});

describe("milestones", () => {
  it("marathon: every 5 km with the half instead of km 20", () => {
    expect(milestones(42.195).map((m) => m.id)).toEqual(["start", "km5", "km10", "km15", "half", "km25", "km30", "km35", "km40", "finish"]);
    expect(milestones(21.0975).map((m) => m.id)).toEqual(["start", "km5", "km10", "km15", "km20", "finish"]);
  });

  it("recording from Hamburg, asked every minute: each milestone once, in order, at the recorded time", () => {
    const rec = parseRecording(JSON.parse(readFileSync("public/data/hamburg-2026/replay.json", "utf8")));
    const { ticks } = planTicks(rec, { slug: "hamburg-2026", course: hamburg.course as unknown as CourseData, startMs: START, speed: 1, tickS: 5 });
    const h = race({ slug: "hamburg-2026", distance_km: 21.0975, target_sec: 6000 });
    const seen: { id: string; atS: number; t: number }[] = [];
    for (let s = 0; s <= 7200; s += 60) {
      const rows = ticks.filter((x) => x.atS <= s).flatMap((x) => x.rows);
      const m = newestMilestone(h, racePoints(rows, START, course("hamburg-2026"), at(s)), [], at(s));
      if (m && seen.at(-1)?.id !== m.id) seen.push({ id: m.id, atS: s, t: m.t });
    }
    expect(seen.map((x) => x.id)).toEqual(["start", "km5", "km10", "km15", "km20", "finish"]);
    for (const x of seen.slice(1, -1)) {
      const km = Number(x.id.slice(2));
      expect(Math.abs(x.t - rec.t[rec.km.findIndex((k) => k >= km)]), x.id).toBeLessThan(15);
      expect(x.atS - x.t, x.id).toBeLessThan(75);
    }
    expect(Math.abs(seen.at(-1)!.t - hamburg.result.netSec)).toBeLessThan(60);
  });

  it("after a hole only the newest one, and nothing once it is old", () => {
    expect(newestMilestone(race(), points([...watch(1000), ...watch(5100, 5000)]), [], at(5100))).toMatchObject({ id: "km15" });
    expect(newestMilestone(race(), points(watch(1700)), [], at(1700 + 3600))).toBeNull();
  });

  it("official splits count, before the start nothing does", () => {
    expect(newestMilestone(race(), [], [split(10, 3200)], at(3300))).toMatchObject({ id: "km10", t: 3200 });
    // numeric(6,3) in the database, see splitKm
    expect(newestMilestone(race(), [], [split(21.097, 6750)], at(6800))).toMatchObject({ id: "half" });
    expect(newestMilestone(race(), [], [], at(-5))).toBeNull();
  });

  it("a wrong GPS point far ahead is not announced", () => {
    const rows = [...watch(3300).map((r) => gps(r)), gps(watch(3305, 3305)[0], 35.2)];
    expect(newestMilestone(race(), points(rows), [], at(3310))).toMatchObject({ id: "km10" });
  });

  it("finish from the button, else from the watch", () => {
    expect(newestMilestone(race({ finished_at: new Date(at(13400)).toISOString() }), points(watch(13000)), [], at(13420))).toMatchObject({ id: "finish", t: 13400 });
    expect(newestMilestone(race(), points(watch(13510)), [], at(13520))).toMatchObject({ id: "finish" });
  });

  it("a test replay counts only without a real source", () => {
    expect(points([...watch(1700), ...watch(3300, 0, "replay")]).at(-1)!.km).toBeCloseTo(1700 / 320, 3);
  });

  it("the watch dies, the phone goes on", () => {
    const rows = [...watch(2560), ...watch(8010, 0, "phone").map((r) => gps(r))];
    expect(newestMilestone(race(), points(rows, 8010), [], at(8010))).toMatchObject({ id: "km25" });
    expect(newestMilestone(race(), points([...watch(5), ...watch(3210, 0, "phone")], 3210), [], at(3210))).toMatchObject({ id: "km10" });
  });

  it("a first position off the line or in the middle of the race keeps the time from the start", () => {
    for (let deg = 0; deg < 360; deg += 5) {
      const [lat, lng] = latLngAt(c, 0);
      const rad = (deg * Math.PI) / 180;
      const off = { ...watch(5, 5)[0], km: null, lat: lat + (90 * Math.cos(rad)) / 111320, lng: lng + (90 * Math.sin(rad)) / (111320 * Math.cos((lat * Math.PI) / 180)) };
      expect(newestMilestone(race(), points([off], 60), [], at(60)), `${deg}`).toMatchObject({ id: "start" });
    }
    const late = newestMilestone(race(), points(watch(4490, 4480).map((r) => gps(r)), 4490), [], at(4490))!;
    expect(late.id).toBe("km10");
    expect(Math.abs(late.t - 3200)).toBeLessThan(15);
  });

  it("waiting behind the line, where the course comes past again at km 19, announces nothing", () => {
    const [[lat, lng], [lat1, lng1]] = c.route;
    const f = 250 / 111320 / Math.hypot((lng1 - lng) * Math.cos((lat * Math.PI) / 180), lat1 - lat);
    const block = watch(400, 5, "phone").map((r) => ({ ...r, km: null, lat: lat - (lat1 - lat) * f, lng: lng - (lng1 - lng) * f }));
    expect(points(block, 400).at(-1)!.km).toBe(0);
    expect(newestMilestone(race(), points(block, 400), [], at(400))).toMatchObject({ id: "start" });
  });

  it("start pressed 5 min after the mat: km 5 at the right moment, the finish not half an hour early", () => {
    const rows = watch(1400, 5, "phone").map((r) => gps(r, r.km! + 300 / 320));
    const m = newestMilestone(race(), points(rows, 1400), [], at(1400))!;
    expect(m).toMatchObject({ id: "km5" });
    expect(Math.abs(m.t - 1300)).toBeLessThan(15);
    // Real finish 13500 s after the mat, so 13200 s after the button.
    expect(Math.abs(m.t + (42.195 - 5) * m.pace - 13200)).toBeLessThan(120);
  });

  it("start pressed 7 min before the mat and the watch writes only from there: the finish not half an hour late", () => {
    const rows = watch(2100, 450).map((r) => ({ ...r, km: ((Date.parse(r.recorded_at) - START) / 1000 - 420) / 320 }));
    const m = newestMilestone(race(), points(rows, 2100), [], at(2100))!;
    expect(m).toMatchObject({ id: "km5" });
    expect(Math.abs(m.t + (42.195 - 5) * m.pace - 13920)).toBeLessThan(60);
  });

  it("splits left over from a rehearsal and typos do not count", () => {
    expect(newestMilestone(race(), points(watch(6010), 6010), [split(5, 1500, -90000), split(40, 6000, -86000)], at(6010))).toMatchObject({ id: "km15" });
    expect(newestMilestone(race(), points(watch(9610), 9610), [split(40, 600, 9000)], at(9610))).toMatchObject({ id: "km30" });
  });

  it("official finish time without the button", () => {
    expect(newestMilestone(race(), [], [split(42.195, 13400)], at(13430))).toMatchObject({ id: "finish", t: 13400 });
  });

  it("a test replay alone", () => {
    expect(points(watch(3300, 0, "replay")).at(-1)!.km).toBeCloseTo(3300 / 320, 3);
  });
});

describe("message", () => {
  const say = (sec: number, r = race()) => pushMessage(r, newestMilestone(r, points(watch(Math.min(sec, 13510))), [], at(sec)) as Reached, "Europe/Madrid");
  it("start, km, half, hard km and finish", () => {
    expect(say(20)).toEqual({ title: "Dima ist gestartet", body: "Ziel voraussichtlich um 12:15 Uhr.", url: "/barcelona-2027#live", tag: `barcelona-2027-start-${START}` });
    expect(say(3210)).toMatchObject({ title: "Dima ist bei km 10", body: "53:20 unterwegs, im Schnitt 5:20 pro km. Ziel voraussichtlich um 12:15 Uhr." });
    expect(say(6760).title).toBe("Dima hat die Hälfte geschafft");
    expect(say(8010).url).toBe("/barcelona-2027#live");
    expect(say(9610)).toEqual({ title: "Dima ist bei km 30", body: "Jetzt wird es hart. Schreib Dima was auf die Pinnwand. Ziel voraussichtlich um 12:15 Uhr.", url: "/barcelona-2027#pinnwand", tag: `barcelona-2027-km30-${START}` });
    expect(say(13520).title).toBe("Dima ist im Ziel");
    expect(say(13520).body).toMatch(/^Zeit 3:4\d:\d\d, noch nicht offiziell\./);
  });
});
