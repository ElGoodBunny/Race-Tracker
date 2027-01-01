// Checks and texts behind scripts/add-race.ts (docs/tasks/078-claude-neues-rennen.md). Pure, tested in tests/add-race.test.ts.

import { haversineKm, type LatLng } from "../../src/lib/course.ts";
import { detailsFor } from "../../src/lib/details.ts";
import { unpackScene, type PackedScene } from "../../src/lib/osm.ts";
import { areaMesh, buildingMesh, groupTiles, type Mesh } from "../../src/lib/view3d/geometry.ts";

/** Rule of the table races (supabase/migrations/20261112000000_init.sql). */
const SLUG = /^[a-z0-9-]{3,64}$/;
/** Official distance / GPX length. Known tracks: 0.9873 (Strava route) and 0.9968 (recording 2025). */
export const SCALE_MIN = 0.97;
export const SCALE_MAX = 1.02;
/** Margin of the course bounds in scripts/new-race.ts. Further out a landmark would be off the map. */
export const LANDMARK_MAX_M = 500;
// Limits of the tests: tests/scene-budget.test.ts, tests/og.test.ts, tests/geometry.test.ts.
const SCENE_MAX_KB = 800;
const TREES_MAX_KB = 200;
const OG_MAX_KB = 300;
const CITY_MAX_TRIANGLES = 380_000;
const BYTES_PER_KB = 1024;

const num = (v: number, digits: number) => v.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Calendar day in a time zone as YYYY-MM-DD, null when Intl does not know the zone. */
function dayIn(timeZone: unknown, ms: number): string | null {
  if (!isText(timeZone)) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  } catch {
    return null;
  }
}

/** Time of an ISO string in UTC, null when it has no Z or names a day that does not exist (Date.parse rolls 30 Feb over). */
function utcMs(v: unknown): number | null {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(v.slice(0, 16)) ? ms : null;
}

/** Errors in a config of scripts/new-race.ts, empty when fine. Only what would go wrong silently later, the build checks the rest. */
export function checkConfig(cfg: unknown): string[] {
  if (!isObject(cfg)) return ["Die Konfig ist kein Objekt"];
  const race = isObject(cfg.race) ? cfg.race : {};
  const e: string[] = [];

  if (typeof race.slug !== "string" || !SLUG.test(race.slug)) e.push("race.slug: 3 bis 64 Zeichen aus a-z, 0-9 und Bindestrich");
  if (typeof race.runner !== "string" || [...race.runner].length < 1 || [...race.runner].length > 40) e.push("race.runner: 1 bis 40 Zeichen");
  if (!isText(race.title)) e.push("race.title fehlt");
  if (!isText(race.city)) e.push("race.city fehlt");
  if (!isText(cfg.source)) e.push("source fehlt");
  const distance = isNum(race.distanceKm) && race.distanceKm > 0 && race.distanceKm <= 250 ? race.distanceKm : null;
  if (distance === null) e.push("race.distanceKm: Zahl über 0 und höchstens 250");
  if (!isNum(race.targetSec) || !Number.isInteger(race.targetSec) || race.targetSec < 600 || race.targetSec > 36000) e.push("race.targetSec: ganze Zahl von 600 bis 36000");
  for (const key of ["bib", "block"] as const) {
    const v = race[key];
    if (v !== undefined && (typeof v !== "string" || [...v].length > 12)) e.push(`race.${key}: Text mit höchstens 12 Zeichen`);
  }

  const start = utcMs(race.plannedStart);
  if (start === null) e.push("race.plannedStart: Zeitpunkt in UTC mit Z, zum Beispiel 2027-03-14T07:30:00Z");
  const day = dayIn(race.timezone, start ?? 0);
  if (day === null) e.push("race.timezone: unbekannte Zeitzone");
  if (start !== null && day !== null && race.date !== day) e.push(`race.date: der Start liegt in ${race.timezone} am ${day}`);

  if (!isNum(cfg.toleranceM) || cfg.toleranceM <= 0) e.push("toleranceM: Zahl über 0");
  if (!isText(cfg.gpx)) e.push("gpx: Pfad zur GPX-Datei fehlt");

  if (!Array.isArray(cfg.landmarks)) e.push("landmarks: Liste fehlt");
  else {
    cfg.landmarks.forEach((l: unknown, i) => {
      const at = isObject(l) ? l.at : undefined;
      const pair = Array.isArray(at) && at.length === 2 && at.every(isNum);
      if (at !== "start" && at !== "finish" && !pair) e.push(`landmarks: at von "${isObject(l) && isText(l.name) ? l.name : `Eintrag ${i + 1}`}" ist weder "start" noch "finish" noch ein Paar aus zwei Zahlen`);
    });
  }

  // A broken distance has its own error, then only the order is checked.
  const max = distance ?? Infinity;
  const { waterKm, seaKm } = cfg;
  if (waterKm !== undefined) {
    const ok = Array.isArray(waterKm) && waterKm.every((k, i) => isNum(k) && k >= 0 && k <= max && (i === 0 || k > waterKm[i - 1]));
    if (!ok) e.push("waterKm: Zahlen streng aufsteigend zwischen 0 und distanceKm");
  }
  if (seaKm !== undefined) {
    const ok = Array.isArray(seaKm) && seaKm.every((p) => Array.isArray(p) && p.length === 2 && p.every(isNum) && p[0] >= 0 && p[0] < p[1] && p[1] <= max);
    if (!ok) e.push("seaKm: Paare [von, bis] mit von kleiner als bis, beide zwischen 0 und distanceKm");
  }
  return e;
}

/** A GPX of the wrong race, half or double, is far outside the limits. Null when fine. */
export function checkScale(rawKm: number, distanceKm: number): string | null {
  const scale = distanceKm / rawKm;
  if (scale >= SCALE_MIN && scale <= SCALE_MAX) return null;
  return `Skalierung ${num(scale, 4)} liegt nicht zwischen ${num(SCALE_MIN, 2)} und ${num(SCALE_MAX, 2)}: GPX ${num(rawKm, 3)} km, Distanz ${distanceKm.toLocaleString("de-DE", { maximumFractionDigits: 4 })} km`;
}

/** parseGpx joins all points of a file, so two tracks would silently give one double course. Null when fine. */
export function checkGpx(xml: string): string | null {
  const trk = [...xml.matchAll(/<trk(?=[\s/>])/g)].length;
  const rte = [...xml.matchAll(/<rte(?=[\s/>])/g)].length;
  return trk + rte === 1 ? null : `Die GPX hat ${trk} <trk> und ${rte} <rte>, erwartet ist genau eine Spur`;
}

/** Arguments for the scene and the details step. The only place that decides whether Overpass is asked. */
const overpassArgs = (script: string) => (slug: string, fetch: boolean): string[] => [script, slug, ...(fetch ? [] : ["--offline"])];
export const fetchOsmArgs = overpassArgs("scripts/fetch-osm.ts");
export const fetchDetailsArgs = overpassArgs("scripts/fetch-details.ts");

/** Null when the page shows this details.json with this scene.json, else why not. text is the file as read, null when there is none. */
export function detailsProblem(text: string | null, scene: PackedScene): string | null {
  if (text === null) return "details.json fehlt";
  let details = null;
  try {
    details = JSON.parse(text);
  } catch {}
  return detailsFor(details, unpackScene(scene).buildings) ? null : "details.json ist defekt oder gehört zu einer anderen scene.json";
}

/** Distance of every landmark with a position to its route point. */
export function landmarkOffsets(
  landmarks: { name: string; at: "start" | "finish" | LatLng }[],
  course: { route: LatLng[]; landmarks: { idx: number }[] },
): { name: string; offM: number }[] {
  return landmarks.flatMap(({ name, at }, i) => (Array.isArray(at) ? [{ name, offM: haversineKm(at, course.route[course.landmarks[i].idx]) * 1000 }] : []));
}

/** Null when the config has the measured stretches by the sea, else what to change. */
export function seaDiff(config: [number, number][], measured: [number, number][]): string | null {
  if (JSON.stringify(config) === JSON.stringify(measured)) return null;
  if (!measured.length) return `An der Strecke ist keine Küste gemessen, in der Konfig steht aber "seaKm": ${JSON.stringify(config)}. Die Zeile entfernen`;
  return `seaKm in der Konfig weicht von der Messung ab. Diese Zeile eintragen und noch einmal laufen lassen:\n"seaKm": ${JSON.stringify(measured)}`;
}

/** Whole text of supabase/functions/phone/routes.ts. */
export function routesModule(races: { slug: string; route: LatLng[] }[]): string {
  const sorted = [...races].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return `// Copy of course.route of every race in src/content/races/*.json, [lat, lng]. Supabase deploys only what is under
// supabase/functions, so the function cannot read src/. tests/phone-ingest.test.ts fails when the copy is out of date.
// Generated by scripts/add-race.ts from src/content/races/*.json. Do not edit by hand.

export const ROUTES: Record<string, readonly (readonly [number, number])[]> = {
${sorted.map((r) => `  ${JSON.stringify(r.slug)}: ${JSON.stringify(r.route)},\n`).join("")}};
`;
}

/** Whole text of supabase/functions/milestones/races.ts. */
export function milestonesModule(races: { slug: string; timezone: string; km: number[] }[]): string {
  const sorted = [...races].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return `// Course km next to ROUTES (../phone/routes.ts) and time zone of every race in src/content/races/*.json.
// Supabase deploys only what is under supabase/functions. tests/milestones.test.ts fails when the copy is out of date.
// Generated by scripts/add-race.ts from src/content/races/*.json. Do not edit by hand.

export const RACES: Record<string, { timezone: string; km: readonly number[] }> = {
${sorted.map((r) => `  ${JSON.stringify(r.slug)}: { timezone: ${JSON.stringify(r.timezone)}, km: ${JSON.stringify(r.km)} },\n`).join("")}};
`;
}

/** Triangles of buildings, water and green, counted like the budget in tests/geometry.test.ts. */
export function cityTriangles(packed: PackedScene): number {
  const scene = unpackScene(packed);
  const tris = (m: Mesh) => m.indices.length / 3;
  const buildings = groupTiles(scene.buildings).reduce((n, t) => n + tris(buildingMesh(t.buildings)), 0);
  return buildings + tris(areaMesh(scene.water)) + tris(areaMesh(scene.parks.map((ring) => ({ ring }))));
}

export interface BudgetLine {
  name: string;
  value: string;
  limit: string;
  ok: boolean;
}

/** null means the file is missing. */
export function budgetLines(m: { sceneGzip: number | null; treesGzip: number | null; ogBytes: number | null; cityTriangles: number | null }): BudgetLine[] {
  const kb = (bytes: number) => `${num(bytes / BYTES_PER_KB, 1)} kB`;
  const line = (name: string, v: number | null, text: (v: number) => string, limit: string, ok: (v: number) => boolean) => ({
    name,
    value: v === null ? "fehlt" : text(v),
    limit,
    ok: v !== null && ok(v),
  });
  return [
    line("scene.json (gzip)", m.sceneGzip, kb, `höchstens ${SCENE_MAX_KB} kB`, (v) => v <= SCENE_MAX_KB * BYTES_PER_KB),
    line("trees.json (gzip)", m.treesGzip, kb, `höchstens ${TREES_MAX_KB} kB`, (v) => v <= TREES_MAX_KB * BYTES_PER_KB),
    line("Vorschaubild", m.ogBytes, kb, `unter ${OG_MAX_KB} kB`, (v) => v < OG_MAX_KB * BYTES_PER_KB),
    line("Stadt, Dreiecke", m.cityTriangles, (v) => num(v, 0), `unter ${num(CITY_MAX_TRIANGLES, 0)}`, (v) => v < CITY_MAX_TRIANGLES),
  ];
}

/**
 * SQL for the row in public.races and its weather point. Throws instead of writing an unchecked value.
 * Run again it corrects only the planned start and the race day: the page, the server and the settings count from them,
 * and an old one stays unnoticed. Name, bib, block and target keep what Dima has set.
 */
export function raceRowSql(race: {
  slug: string;
  runner: string;
  date: string;
  plannedStart: string;
  targetSec: number;
  bib?: string;
  block?: string;
  distanceKm: number;
  course: { bounds: { n: number; s: number; w: number; e: number } };
}): string {
  if (!SLUG.test(race.slug)) throw new Error(`Slug nicht erlaubt: ${race.slug}`);
  const { n, s, w, e } = race.course.bounds;
  for (const [name, v] of Object.entries({ targetSec: race.targetSec, distanceKm: race.distanceKm, n, s, w, e })) {
    if (!isNum(v)) throw new Error(`${name} ist keine endliche Zahl`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(race.date)) throw new Error(`date ist kein Tag: ${race.date}`);
  const text = (v: string | undefined) => (v === undefined ? "null" : `'${v.replaceAll("'", "''")}'`);
  const mid = (a: number, b: number) => Math.round(((a + b) / 2) * 1e4) / 1e4;
  return `insert into public.races (slug, runner_name, planned_start, race_day, target_sec, bib, start_block, distance_km)
values (${text(race.slug)}, ${text(race.runner)}, ${text(race.plannedStart)}, ${text(race.date)}, ${race.targetSec}, ${text(race.bib)}, ${text(race.block)}, ${race.distanceKm})
on conflict (slug) do update set planned_start = excluded.planned_start, race_day = excluded.race_day;
update public.races set weather_lat = ${mid(n, s)}, weather_lng = ${mid(w, e)} where slug = ${text(race.slug)};`;
}

export interface StepResult {
  name: string;
  state: "bestanden" | "rot" | "ausgelassen";
  detail: string;
}

/** The report in Markdown, goes into the package of the race. */
export function reportText(r: {
  slug: string;
  steps: StepResult[];
  overwrites: boolean;
  files: { path: string; exists: boolean }[];
  budget: BudgetLine[];
  /** null when the course is not checked, then there is nothing to enter. */
  sql: string | null;
  /** The copy differs from the last commit, so the deployed functions that read it are out of date. */
  routesChanged: boolean;
  racesChanged: boolean;
  waterCount: number;
}): string {
  const steps = r.steps.map((s) => {
    if (s.state === "rot") return `- ${s.name}: rot\n\`\`\`\n${s.detail}\n\`\`\``;
    return `- ${s.name}: ${s.state}${s.detail ? ` (${s.detail})` : ""}`;
  });
  const files = r.files.map((f) => `- \`${f.path}\`${f.exists ? "" : " fehlt"}`);
  const budget = r.budget.map((b) => `- ${b.name}: ${b.value} (${b.limit}), ${b.ok ? "in Ordnung" : "rot"}`);
  const red = r.steps.find((s) => (s.name === "konfig" || s.name === "strecke") && s.state === "rot");
  const dima = [
    r.sql === null
      ? `- kein SQL: ${red?.name ?? "strecke"} rot`
      : `- Zeile in \`public.races\` anlegen. Die erste Anweisung braucht die Migration \`20270101000000_guest_data_48h.sql\`, die zweite \`20261125000000_weather.sql\`:\n\`\`\`sql\n${r.sql}\n\`\`\``,
    ...(r.routesChanged ? ["- Edge Function `phone` neu deployen, ohne JWT-Prüfung (`docs/decisions/2026-12-02-handy-quelle.md`). Die Streckenkopie hat sich geändert"] : []),
    ...(r.routesChanged || r.racesChanged
      ? ["- Edge Function `milestones` neu deployen, ohne JWT-Prüfung (`docs/tasks/081-claude-gaeste-push.md`). Sie liest die Streckenkopie und `supabase/functions/milestones/races.ts`"]
      : []),
    `- Der Receiver Endpoint in Overland muss auf \`?race=${r.slug}\` enden (\`docs/decisions/2026-12-02-handy-quelle.md\`, Einrichten, Schritt 5)`,
    ...(r.waterCount === 0 ? ["- Wasserstellen: keine in der Konfig"] : []),
  ];
  const open = [
    "- Dreiecke im Folgemodus (Grenze 120.000, `e2e/follow-budget.e2e.ts` kennt nur Barcelona)",
    "- 60 Bilder pro Sekunde auf Dimas Handy",
    "- Sichtprüfung von `/dev/scene` und der Rennseite",
    "- Vorschau in WhatsApp nach dem Deploy",
  ];
  const section = (title: string, lines: string[]) => [`### ${title}`, "", ...lines, ...(lines.length ? [""] : [])];
  return [
    `## Bericht ${r.slug}`,
    "",
    ...(r.overwrites ? ["überschreibt vorhandenes Rennen", ""] : []),
    ...section("Schritte", steps),
    ...section("Erzeugt", files),
    ...section("Budgets", budget),
    ...section("Für Dima", dima),
    ...section("Nicht geprüft", open),
  ].join("\n");
}
