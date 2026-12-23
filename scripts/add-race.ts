// Adds a race in one fixed order: config, course, scene, map details, sea, copies for the Edge Functions, link preview, budgets.
// Usage in the repo root: node scripts/add-race.ts <config.json> [--fetch]
// Runs the existing scripts as child processes and prints a report in Markdown, exit code 1 when a step is red.
// Without --fetch no request goes to Overpass, scene and details come from the cache (OSM_CACHE, else .cache/osm).
// A details.json that fits its scene.json is never replaced, not even with --fetch.
// Can be repeated, but never twice at the same time: og-images.ts uses a fixed port and builds into dist/.
// Config example: scripts/races/barcelona-2027.json. Order and reasons: docs/tasks/078-claude-neues-rennen.md.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { kmNearLines, type CourseData, type LatLng } from "../src/lib/course.ts";
import { parseGpx, trackToCourse } from "../src/lib/track.ts";
import {
  LANDMARK_MAX_M,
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
  type BudgetLine,
  type StepResult,
} from "./lib/add-race.ts";

/** The parts of the config this script reads after checkConfig has passed. */
interface Config {
  gpx: string;
  toleranceM: number;
  race: { slug: string; distanceKm: number };
  landmarks: { name: string; at: "start" | "finish" | LatLng }[];
  waterKm?: number[];
  seaKm?: [number, number][];
}
type Race = Parameters<typeof raceRowSql>[0] & { timezone: string; course: CourseData };

const { values, positionals } = parseArgs({ options: { fetch: { type: "boolean", default: false } }, allowPositionals: true });
if (positionals.length !== 1) {
  console.error("Usage: node scripts/add-race.ts <config.json> [--fetch]");
  process.exit(2);
}
const [configPath] = positionals;

const RACES = "src/content/races";
const ROUTES = "supabase/functions/phone/routes.ts";
const MILESTONES = "supabase/functions/milestones/races.ts";
/** Same distance to the coast as the default of scripts/sea-km.ts. */
const SEA_MAX_M = 300;

const cacheDir = (slug: string) => `${process.env.OSM_CACHE || ".cache/osm"}/${slug}`;
const readJson = (file: string) => {
  if (!existsSync(file)) throw new Error(`Datei fehlt: ${file}`);
  return JSON.parse(readFileSync(file, "utf8"));
};
const fixed = (v: number, digits: number) => v.toFixed(digits).replace(".", ",");
const lines = (s: string) => s.split("\n").filter((l) => l.trim());

/** Runs a script without a shell. Throws with the end of its output, and the hint if there is one, when it fails. */
function runScript(args: string[], hint = "") {
  const r = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    const missing = lines(r.stdout).filter((l) => l.startsWith("missing:"));
    throw new Error([`${args.join(" ")} endete mit ${r.status ?? r.signal}`, ...missing, ...lines(r.stderr).slice(-15), ...(hint ? [hint] : [])].join("\n"));
  }
  return r;
}

const steps: StepResult[] = [];
/** Runs one step, an exception makes it red. Returns whether it passed. */
function step(name: string, run: () => string): boolean {
  console.error(`${name} ...`);
  try {
    steps.push({ name, state: "bestanden", detail: run() });
    return true;
  } catch (e) {
    steps.push({ name, state: "rot", detail: (e as Error).message });
    return false;
  }
}
const LATER = ["strecke", "szene", "details", "meer", "handy", "bild", "budget"];
const skipFrom = (name: string, why: string) => {
  for (const later of LATER.slice(LATER.indexOf(name))) steps.push({ name: later, state: "ausgelassen", detail: `${why} rot` });
};

/** The config as read, unchecked until konfig has passed. */
let raw: any;
let trackPoints = 0;
let scale = 0;
let overwrites = false;
let budget: BudgetLine[] = [];
let routesChanged = false;
let racesChanged = false;

const configOk = step("konfig", () => {
  if (!existsSync(RACES)) throw new Error(`Kein ${RACES} im Arbeitsordner. Im Repo-Root starten`);
  const cfg = readJson(configPath);
  raw = cfg;
  const errors = checkConfig(cfg);
  const gpx: unknown = cfg?.gpx;
  if (typeof gpx === "string" && gpx) {
    if (!existsSync(gpx)) errors.push(`GPX fehlt: ${gpx}`);
    else {
      const xml = readFileSync(gpx, "utf8");
      const tracks = checkGpx(xml);
      if (tracks) errors.push(tracks);
      const track = parseGpx(xml);
      trackPoints = track.length;
      const distance: unknown = cfg.race?.distanceKm;
      if (track.length < 2) errors.push(`Die GPX hat ${track.length} Punkte, nötig sind mindestens 2`);
      else if (typeof distance === "number" && distance > 0) {
        const course = trackToCourse(track, cfg.toleranceM, distance);
        scale = course.scale;
        const wrong = checkScale(course.rawKm, distance);
        if (wrong) errors.push(wrong);
      }
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
  overwrites = existsSync(`${RACES}/${cfg.race.slug}.json`);
  return configPath;
});

const slug = String(raw?.race?.slug ?? "ohne Slug");
const raceFile = `${RACES}/${slug}.json`;
const dataDir = `public/data/${slug}`;
const ogFile = `public/og/${slug}.png`;
let courseOk = false;

if (!configOk) skipFrom("strecke", "konfig");
else {
  const cfg: Config = raw;
  courseOk = step("strecke", () => {
    runScript(["scripts/new-race.ts", configPath]);
    const { course }: Race = readJson(raceFile);
    const offsets = landmarkOffsets(cfg.landmarks, course);
    const list = (o: typeof offsets) => o.map((l) => `${l.name} ${Math.round(l.offM)} m`).join(", ");
    const far = offsets.filter((o) => o.offM > LANDMARK_MAX_M);
    const facts = `${trackPoints} auf ${course.route.length} Punkte, Skalierung ${fixed(scale, 4)}`;
    if (far.length) {
      throw new Error(`Mehr als ${LANDMARK_MAX_M} m neben der Strecke: ${list(far)}\n${facts}\n${raceFile} ist schon geschrieben, mit git zurücknehmen oder nach der Korrektur neu erzeugen`);
    }
    return `${facts}${offsets.length ? `, neben der Strecke: ${list(offsets)}` : ""}`;
  });
  if (!courseOk) skipFrom("szene", "strecke");
}

if (courseOk) {
  const cfg: Config = raw;

  const cacheHint = `Cache: ${cacheDir(slug)}${values.fetch ? "" : ", ohne --fetch wird nichts nachgeladen"}`;
  const sceneOk = step("szene", () => {
    const r = runScript(fetchOsmArgs(slug, values.fetch), cacheHint);
    // fetch-osm.ts indents its warnings by two spaces on stderr
    const warnings = lines(r.stderr).filter((l) => l.startsWith("  ")).length;
    return `${lines(r.stdout).at(-1)}, Warnungen: ${warnings}`;
  });

  step("details", () => {
    const [scene, details] = [readJson(`${dataDir}/scene.json`), `${dataDir}/details.json`];
    const problem = detailsProblem(existsSync(details) ? readFileSync(details, "utf8") : null, scene);
    if (!problem) return "passt zur Szene, nicht neu erzeugt";
    // The scene.json on disk is an old one then, details for it would be out of date after the next run.
    if (!sceneOk) throw new Error(`${problem}. Neu erzeugt wird sie erst, wenn szene bestanden ist`);
    const r = runScript(fetchDetailsArgs(slug, values.fetch), `${problem}\n${cacheHint}`);
    return `${problem}. Neu erzeugt: ${lines(r.stdout).at(-1)}`;
  });

  step("meer", () => {
    const osm = readJson(`${cacheDir(slug)}/coastline.json`);
    const coast: LatLng[][] = osm.elements.map((w: { geometry: { lat: number; lon: number }[] }) => w.geometry.map((p) => [p.lat, p.lon]));
    const { course }: Race = readJson(raceFile);
    const measured = kmNearLines(course, coast, SEA_MAX_M);
    const diff = seaDiff(cfg.seaKm ?? [], measured);
    if (diff) throw new Error(diff);
    return measured.length ? `seaKm stimmt, Abschnitte: ${measured.length}` : "keine Küste an der Strecke";
  });

  step("handy", () => {
    const races = readdirSync(RACES)
      .filter((f) => f.endsWith(".json"))
      .map((f) => readJson(`${RACES}/${f}`) as Race);
    const written: string[] = [];
    /** Writes the copy when it is out of date and returns whether it differs from what is deployed. */
    const update = (file: string, text: string) => {
      const same = existsSync(file) && readFileSync(file, "utf8") === text;
      if (!same) {
        writeFileSync(file, text);
        written.push(file);
      }
      // Against the last commit, not this run: a race by the sea needs two runs, and the report of the second one counts.
      return !same || spawnSync("git", ["diff", "--quiet", "HEAD", "--", file]).status === 1;
    };
    routesChanged = update(ROUTES, routesModule(races.map((r) => ({ slug: r.slug, route: r.course.route }))));
    racesChanged = update(MILESTONES, milestonesModule(races.map((r) => ({ slug: r.slug, timezone: r.timezone, km: r.course.km }))));
    return written.length ? `neu geschrieben: ${written.join(", ")}` : "unverändert";
  });

  step("bild", () => {
    runScript(["scripts/og-images.ts", slug]);
    return ogFile;
  });

  step("budget", () => {
    const [scene, trees] = [`${dataDir}/scene.json`, `${dataDir}/trees.json`];
    const gzip = (file: string) => (existsSync(file) ? gzipSync(readFileSync(file)).byteLength : null);
    budget = budgetLines({
      sceneGzip: gzip(scene),
      treesGzip: gzip(trees),
      ogBytes: existsSync(ogFile) ? statSync(ogFile).size : null,
      cityTriangles: existsSync(scene) ? cityTriangles(readJson(scene)) : null,
    });
    const over = budget.filter((b) => !b.ok);
    const missing = [scene, trees, ogFile].filter((f) => !existsSync(f));
    if (over.length) throw new Error([...over.map((b) => `${b.name}: ${b.value}, Grenze ${b.limit}`), ...missing.map((f) => `Datei fehlt: ${f}`)].join("\n"));
    return "alle Grenzen eingehalten";
  });
}

// The config first: the package of the race has to allow it too.
const files = [`scripts/races/${slug}.json`, raceFile, `${dataDir}/scene.json`, `${dataDir}/trees.json`, `${dataDir}/details.json`, ogFile, ROUTES, MILESTONES];
process.stdout.write(
  reportText({
    slug,
    steps,
    overwrites,
    files: configOk ? files.map((path) => ({ path, exists: existsSync(path) })) : [],
    budget,
    sql: courseOk ? raceRowSql(readJson(raceFile)) : null,
    routesChanged,
    racesChanged,
    waterCount: Array.isArray(raw?.waterKm) ? raw.waterKm.length : 0,
  }),
);
process.exitCode = steps.some((s) => s.state === "rot") ? 1 : 0;
