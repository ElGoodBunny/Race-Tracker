// Pure functions behind scripts/add-race.ts (docs/tasks/078-claude-neues-rennen.md).
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  budgetLines,
  checkConfig,
  checkGpx,
  checkScale,
  cityTriangles,
  detailsProblem,
  fetchDetailsArgs,
  fetchOsmArgs,
  landmarkOffsets,
  milestonesModule,
  raceRowSql,
  reportText,
  routesModule,
  seaDiff,
} from "../scripts/lib/add-race.ts";

const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const config = () => json("scripts/races/barcelona-2027.json");
const barcelona = json("src/content/races/barcelona-2027.json");
const hamburg = json("src/content/races/hamburg-2026.json");

describe("checkConfig", () => {
  /** Barcelona config with some race fields and some top level fields replaced. undefined removes a field. */
  const errors = (race: Record<string, unknown>, top: Record<string, unknown> = {}) => {
    const c = config();
    return checkConfig({ ...c, ...top, race: { ...c.race, ...race } });
  };

  it("accepts the Barcelona config", () => {
    expect(checkConfig(config())).toEqual([]);
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>?]>([
    ["race.slug", { slug: "Barcelona 2027" }],
    ["race.slug", { slug: "ab" }],
    ["race.runner", { runner: undefined }],
    ["race.runner", { runner: "x".repeat(41) }],
    ["race.title", { title: " " }],
    ["race.city", { city: 7 }],
    ["source", {}, { source: "" }],
    ["race.distanceKm", { distanceKm: "42.195" }],
    ["race.distanceKm", { distanceKm: NaN }],
    ["race.targetSec", { targetSec: 300 }],
    ["race.targetSec", { targetSec: 13500.5 }],
    ["race.targetSec", { targetSec: Infinity }],
    ["race.bib", { bib: "1234567890123" }],
    ["race.bib", { bib: 14821 }],
    ["race.block", { block: 2 }],
    ["race.plannedStart", { plannedStart: "2027-03-14T08:30:00+01:00" }],
    ["race.plannedStart", { plannedStart: "2027-02-30T07:30:00Z", date: "2027-03-02" }],
    ["race.timezone", { timezone: "Europe/Barcelona" }],
    ["race.date", { date: "2027-03-15" }],
    ["toleranceM", {}, { toleranceM: 0 }],
    ["gpx", {}, { gpx: "" }],
    ["waterKm", {}, { waterKm: [5, 4] }],
    ["waterKm", {}, { waterKm: [5, 5] }],
    ["waterKm", {}, { waterKm: [43] }],
    ["seaKm", {}, { seaKm: [[24, 23]] }],
    ["seaKm", {}, { seaKm: [[41, 43]] }],
    ["Mitte", {}, { landmarks: [{ name: "Mitte", at: "mitte" }] }],
    ["Text", {}, { landmarks: [{ name: "Text", at: [41.4, "2.17"] }] }],
  ])("one error that names %s: %j %j", (field, race, top) => {
    const e = errors(race, top);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain(field);
  });

  it("takes the race day in the time zone of the race, not in UTC", () => {
    expect(errors({ plannedStart: "2027-03-13T23:30:00Z", date: "2027-03-14" })).toEqual([]);
  });

  it("collects several errors", () => {
    expect(errors({ slug: "X", targetSec: 1 })).toHaveLength(2);
  });

  it("never throws", () => {
    for (const bad of [null, undefined, 5, "x", [], {}, { race: null }, { race: {}, landmarks: [null], waterKm: 3, seaKm: [null, 4] }]) {
      expect(checkConfig(bad).length).toBeGreaterThan(0);
    }
  });
});

describe("checkScale", () => {
  it("accepts the two known tracks", () => {
    expect(checkScale(42.737, 42.195)).toBeNull();
    expect(checkScale(42.329, 42.195)).toBeNull();
  });

  it("rejects a half course and names scale, length and distance", () => {
    const e = checkScale(21.1, 42.195);
    expect(e).toContain("1,9998");
    expect(e).toContain("21,1");
    expect(e).toContain("42,195");
  });

  it("includes the limit itself", () => {
    expect(checkScale(100, 97)).toBeNull();
    expect(checkScale(100, 96.9)).toContain("0,9690");
    expect(checkScale(100, 102)).toBeNull();
    expect(checkScale(100, 102.1)).toContain("1,0210");
  });

  it("rejects a track without length", () => {
    expect(checkScale(0, 42.195)).not.toBeNull();
    expect(checkScale(NaN, 42.195)).not.toBeNull();
  });
});

describe("checkGpx", () => {
  const mini = readFileSync("tests/fixtures/mini.gpx", "utf8");
  const trk = /<trk>[\s\S]*<\/trk>/.exec(mini)![0];
  const rte = `<rte><rtept lat="41.38" lon="2.17"/><rtept lat="41.39" lon="2.17"/></rte>`;

  it("accepts one track, also with two segments, and one route", () => {
    expect(checkGpx(mini)).toBeNull();
    expect(checkGpx(mini.replace("</trkseg>", "</trkseg><trkseg></trkseg>"))).toBeNull();
    expect(checkGpx(mini.replace(trk, rte))).toBeNull();
  });

  it("rejects two tracks, a track with a route, and neither", () => {
    expect(checkGpx(mini.replace(trk, trk + trk))).toMatch(/2 .*0 /);
    expect(checkGpx(mini.replace(trk, trk + rte))).toMatch(/1 .*1 /);
    expect(checkGpx(mini.replace(trk, ""))).toMatch(/0 .*0 /);
  });
});

describe("fetchOsmArgs and fetchDetailsArgs", () => {
  it("ask Overpass only with fetch", () => {
    expect(fetchOsmArgs("barcelona-2027", false)).toEqual(["scripts/fetch-osm.ts", "barcelona-2027", "--offline"]);
    expect(fetchOsmArgs("barcelona-2027", true)).toEqual(["scripts/fetch-osm.ts", "barcelona-2027"]);
    expect(fetchDetailsArgs("barcelona-2027", false)).toEqual(["scripts/fetch-details.ts", "barcelona-2027", "--offline"]);
    expect(fetchDetailsArgs("barcelona-2027", true)).toEqual(["scripts/fetch-details.ts", "barcelona-2027"]);
  });
});

describe("detailsProblem", () => {
  const scene = json("public/data/hamburg-2026/scene.json");
  const text = readFileSync("public/data/hamburg-2026/details.json", "utf8");

  it.each(readdirSync("public/data"))("%s: the file in the repo fits its scene and stays", (slug) => {
    expect(detailsProblem(readFileSync(`public/data/${slug}/details.json`, "utf8"), json(`public/data/${slug}/scene.json`))).toBeNull();
  });

  it("notices a missing file, a new scene and a broken file", () => {
    expect(detailsProblem(null, scene)).toContain("fehlt");
    expect(detailsProblem(text, json("public/data/barcelona-2027/scene.json"))).toContain("anderen scene.json");
    expect(detailsProblem(text, { ...scene, buildings: scene.buildings.slice(1) })).toContain("anderen scene.json");
    for (const broken of ["", text.slice(0, 1000), "null", "[]", "{}"]) expect(detailsProblem(broken, scene), broken.slice(0, 9)).not.toBeNull();
  });
});

describe("landmarkOffsets", () => {
  it("measures the landmarks with a position, not start and finish", () => {
    const off = landmarkOffsets(config().landmarks, barcelona.course);
    expect(off.map((o) => o.name)).toEqual(["Sagrada Família", "Fòrum am Meer"]);
    expect(Math.abs(off[0].offM - 59)).toBeLessThanOrEqual(1);
    expect(Math.abs(off[1].offM - 146)).toBeLessThanOrEqual(1);
  });
});

describe("seaDiff", () => {
  const sea: [number, number][] = [[23.38, 24.75], [26.93, 30.1], [38.57, 39.12]];

  it("is null for the same stretches and for a race without sea", () => {
    expect(seaDiff(sea, sea)).toBeNull();
    expect(seaDiff([], [])).toBeNull();
  });

  it("gives the line for the config", () => {
    const line = `"seaKm": [[23.38,24.75],[26.93,30.1],[38.57,39.12]]`;
    expect(seaDiff([], sea)).toContain(line);
    expect(seaDiff([[1, 2]], sea)).toContain(line);
  });

  it("says when the config has stretches but none are measured", () => {
    const e = seaDiff(sea, []);
    expect(e).toContain("keine");
    expect(e).toContain("[[23.38,24.75],[26.93,30.1],[38.57,39.12]]");
  });
});

describe("routesModule", () => {
  const races = [barcelona, hamburg].map((r) => ({ slug: r.slug, route: r.course.route }));

  it("writes supabase/functions/phone/routes.ts, whatever the order", () => {
    const file = readFileSync("supabase/functions/phone/routes.ts", "utf8");
    expect(routesModule(races)).toBe(file);
    expect(routesModule([...races].reverse())).toBe(file);
  });

  it("escapes the key", () => {
    expect(routesModule([{ slug: 'a"b', route: [[1, 2]] }])).toContain(`  "a\\"b": [[1,2]],\n`);
  });
});

describe("milestonesModule", () => {
  it("writes supabase/functions/milestones/races.ts, whatever the order", () => {
    const file = readFileSync("supabase/functions/milestones/races.ts", "utf8");
    const races = readdirSync("src/content/races").filter((f) => f.endsWith(".json")).map((f) => json(`src/content/races/${f}`)).map((r) => ({ slug: r.slug, timezone: r.timezone, km: r.course.km }));
    expect(milestonesModule(races)).toBe(file);
    expect(milestonesModule([...races].reverse())).toBe(file);
  });

  it("escapes key and time zone", () => {
    expect(milestonesModule([{ slug: 'a"b', timezone: 'c"d', km: [0, 1.5] }])).toContain(`  "a\\"b": { timezone: "c\\"d", km: [0,1.5] },\n`);
  });
});

describe("cityTriangles", () => {
  const triangles = (slug: string) => cityTriangles(json(`public/data/${slug}/scene.json`));

  it("counts the city like tests/geometry.test.ts", () => {
    expect(triangles("barcelona-2027")).toBe(378_236);
    expect(triangles("hamburg-2026")).toBe(201_256);
  });

  it.each(readdirSync("public/data"))("%s stays under 380,000", (slug) => {
    expect(triangles(slug)).toBeLessThan(380_000);
  });
});

describe("budgetLines", () => {
  const ok = { sceneGzip: 449_966, treesGzip: 139_223, ogBytes: 58_000, cityTriangles: 378_236 };
  const states = (m: Partial<Parameters<typeof budgetLines>[0]>) => budgetLines({ ...ok, ...m }).map((l) => l.ok);

  it("formats the values", () => {
    const lines = budgetLines(ok);
    expect(lines.map((l) => l.value)).toEqual(["439,4 kB", "136,0 kB", "56,6 kB", "378.236"]);
    expect(lines.every((l) => l.ok)).toBe(true);
    expect(lines[3].limit).toContain("380.000");
  });

  it("has the limits of the tests", () => {
    expect(states({ sceneGzip: 800 * 1024 })[0]).toBe(true);
    expect(states({ sceneGzip: 800 * 1024 + 1 })[0]).toBe(false);
    expect(states({ treesGzip: 200 * 1024 })[1]).toBe(true);
    expect(states({ treesGzip: 200 * 1024 + 1 })[1]).toBe(false);
    expect(states({ ogBytes: 300 * 1024 - 1 })[2]).toBe(true);
    expect(states({ ogBytes: 300 * 1024 })[2]).toBe(false);
    expect(states({ cityTriangles: 379_999 })[3]).toBe(true);
    expect(states({ cityTriangles: 380_000 })[3]).toBe(false);
  });

  it("is not ok when a file is missing", () => {
    for (const l of budgetLines({ sceneGzip: null, treesGzip: null, ogBytes: null, cityTriangles: null })) {
      expect(l).toMatchObject({ value: "fehlt", ok: false });
    }
  });
});

describe("raceRowSql", () => {
  it("writes the row and the weather point for Barcelona", () => {
    expect(raceRowSql(barcelona)).toBe(
      `insert into public.races (slug, runner_name, planned_start, race_day, target_sec, bib, start_block, distance_km)
values ('barcelona-2027', 'Dima', '2027-03-14T07:30:00Z', '2027-03-14', 13500, null, null, 42.195)
on conflict (slug) do update set planned_start = excluded.planned_start, race_day = excluded.race_day;
update public.races set weather_lat = 41.3986, weather_lng = 2.1843 where slug = 'barcelona-2027';`,
    );
  });

  it("doubles single quotes", () => {
    expect(raceRowSql({ ...barcelona, runner: "O'Brien" })).toContain("'O''Brien'");
  });

  it("writes bib, block and a rounded weather point for Hamburg", () => {
    const sql = raceRowSql(hamburg);
    expect(sql).toContain("'14821', 'B'");
    expect(sql).toContain("weather_lat = 53.5645, weather_lng = 9.969 ");
  });

  it("throws instead of writing an unchecked value", () => {
    expect(() => raceRowSql({ ...barcelona, slug: "x'; drop table races; --" })).toThrow();
    expect(() => raceRowSql({ ...barcelona, date: "14.03.2027" })).toThrow();
    expect(() => raceRowSql({ ...barcelona, distanceKm: NaN })).toThrow();
    expect(() => raceRowSql({ ...barcelona, targetSec: Infinity })).toThrow();
    expect(() => raceRowSql({ ...barcelona, course: { bounds: { ...barcelona.course.bounds, n: undefined } } })).toThrow();
  });
});

describe("reportText", () => {
  type Report = Parameters<typeof reportText>[0];
  const report = (r: Partial<Report> = {}) =>
    reportText({
      slug: "barcelona-2027",
      steps: [{ name: "konfig", state: "bestanden", detail: "Skalierung 0,9873" }],
      overwrites: false,
      files: [{ path: "public/og/barcelona-2027.png", exists: true }],
      budget: budgetLines({ sceneGzip: 1, treesGzip: 1, ogBytes: 1, cityTriangles: 1 }),
      sql: raceRowSql(barcelona),
      routesChanged: true,
      racesChanged: false,
      waterCount: 15,
      ...r,
    });

  it("has all sections in order", () => {
    expect(report().match(/^##+ .*/gm)).toEqual([
      "## Bericht barcelona-2027",
      "### Schritte",
      "### Erzeugt",
      "### Budgets",
      "### Für Dima",
      "### Nicht geprüft",
    ]);
  });

  it("shows the detail of a red step as a code block", () => {
    const text = report({ steps: [{ name: "szene", state: "rot", detail: "missing: coastline" }] });
    expect(text).toContain("szene: rot\n```\nmissing: coastline\n```");
  });

  it("marks a missing file", () => {
    const text = report({ files: [{ path: "a.json", exists: true }, { path: "b.json", exists: false }] });
    expect(text).toMatch(/a\.json`?$/m);
    expect(text).toMatch(/b\.json.*fehlt$/m);
  });

  it("asks for a deploy only when a copy changed", () => {
    expect(report()).toMatch(/`phone`.*deploy.*2026-12-02-handy-quelle\.md/);
    // milestones reads the same copy and a second one with km and time zone.
    expect(report()).toMatch(/`milestones`.*deploy.*milestones\/races\.ts/);
    expect(report()).not.toContain("von Hand");
    expect(report({ routesChanged: false })).not.toContain("deploy");
    const onlyRaces = report({ routesChanged: false, racesChanged: true });
    expect(onlyRaces).toMatch(/`milestones`.*deploy/);
    expect(onlyRaces).not.toContain("`phone` neu");
  });

  it("always names the address for Overland", () => {
    expect(report({ routesChanged: false })).toContain("?race=barcelona-2027");
  });

  it("says when the config has no water stations", () => {
    expect(report({ waterCount: 0 })).toContain("Wasserstellen: keine in der Konfig");
    expect(report()).not.toContain("Wasserstellen: keine");
  });

  it("always lists the four open checks", () => {
    for (const text of [report(), report({ sql: null, files: [], budget: [] })]) {
      const open = text.split("### Nicht geprüft")[1];
      expect(open.match(/^- /gm)).toHaveLength(4);
      for (const word of ["120.000", "60 Bilder", "/dev/scene", "WhatsApp"]) expect(open).toContain(word);
    }
  });

  it("shows the SQL and the migration it needs", () => {
    expect(report()).toContain(raceRowSql(barcelona));
    expect(report()).toContain("20261125000000_weather.sql");
    expect(report()).toContain("20270101000000_guest_data_48h.sql");
  });

  it("gives no SQL after a red strecke", () => {
    const text = report({
      sql: null,
      steps: [
        { name: "konfig", state: "bestanden", detail: "" },
        { name: "strecke", state: "rot", detail: "x" },
        { name: "szene", state: "ausgelassen", detail: "strecke rot" },
      ],
    });
    expect(text).toContain("kein SQL: strecke rot");
    expect(text).not.toContain("insert");
  });

  it("says when it overwrites a race, right under the heading", () => {
    expect(report({ overwrites: true })).toMatch(/^## Bericht barcelona-2027\n+überschreibt vorhandenes Rennen\n/);
    expect(report()).not.toContain("überschreibt");
  });
});
