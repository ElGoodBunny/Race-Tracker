// Client side of LiveStage.astro: clock, source, view, HUD and controls (docs/tasks/017-claude-einbau-rennseite.md).
// Used by /dev/live and, loaded on demand, by the race page. Everything about 3D lives in src/lib/view3d.
import { nearestKm, type CourseData } from "../lib/course";
import { countedCheckpoints, liveRun, raceEstimate, raceInputs, tapSpotKm, type LiveRun } from "../lib/live/spots";
import { fmtAgo, fmtDur, fmtIn, fmtKm, fmtPace } from "../lib/format";
import { createClock, type Speed } from "../lib/live/clock";
import { createSpotTracker, type Spot } from "../lib/live/events";
import { upcomingSpots } from "../lib/live/upcoming";
import { mixedSource, replaySource, rescaleSource, type CardAnchors, type ReplayFile, type Sample, timeAtKm } from "../lib/live/source";
import { createStats, finishForecast, passedLandmark } from "../lib/live/stats";
import { withoutStalls } from "../lib/replay";
import { detailsFor, type PackedDetails } from "../lib/details";
import { unpackScene, type PackedScene } from "../lib/osm";
import type { Mode } from "../lib/view3d/camera";
import { createLabels, type Labels } from "../lib/view3d/labels";
import { watchRace, watchRows } from "../lib/live/page";
import { describeWeather, liveWeather, weatherAt, weatherLine, type Weather, type WeatherRow, type WeatherSeries } from "../lib/live/weather";
import { loadSupabase } from "../lib/supabase";
import { LIVE_DELAY_S, LIVE_STALE_S, createLiveSource, liveSample, liveTime, pickNewest, rowsToPoints, showsLive, statsPoints, type TelemetryRow } from "../lib/live/telemetry";
import { forecastPace } from "../lib/live/live-estimate";
import type { CheckpointRow, RaceRow } from "../lib/live/supabase";
import { BIB_FONT, hudWho, raceBib } from "../lib/view3d/bib";
import { headLine, lastOfficialSplit, liveDot, splitText, startText } from "../lib/live/hud";
import { VIEW_TOKENS, createView } from "../lib/view3d/view";
import { makeLocal, makeTrack } from "../lib/view3d/world";
import { rangeFill } from "./range-fill";

type Race = { slug: string; city: string; note: string; targetSec: number; netSec?: number; plannedStart?: string; timezone?: string; bib?: string; block?: string; course: Pick<CourseData, "route" | "km" | "landmarks"> & { seaKm?: [number, number][]; waterKm?: number[] }; spots: Spot[] };
const el = (id: string) => document.getElementById(id)!;
const json = async <T,>(url: string) => (await (await fetch(url)).json()) as T;
/** Like json, but null when the file is missing or broken: optional data must not stop the view. */
const maybeJson = async <T,>(url: string, signal?: AbortSignal) => {
  try {
    const res = await fetch(url, { signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
};
/** Safari before 16 has no AbortSignal.timeout, and a missing details.json must not keep the 3D view from starting. */
const timeoutSignal = (ms: number) => {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const limit = new AbortController();
  setTimeout(() => limit.abort(), ms);
  return limit.signal;
};

/**
 * Starts the live view in the stage of LiveStage.astro. False when WebGL is missing: the page keeps what it has under the canvas.
 * More than one race in the stage (only /dev/live): ?race=<slug> picks one, the first is the default.
 */
export async function startLive(stage: HTMLElement): Promise<boolean> {
  const canvas = document.getElementById("view") as HTMLCanvasElement;
  const root = document.documentElement;
  const races = JSON.parse(stage.dataset.races!) as Race[];
  const race = races.find((r) => r.slug === new URLSearchParams(location.search).get("race")) ?? races[0];
  for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-race-link]")) if (a.dataset.raceLink === race.slug) a.setAttribute("aria-current", "page");

  const [packed, trees, details, replay] = await Promise.all([
    json<PackedScene>(`/data/${race.slug}/scene.json`),
    json<number[]>(`/data/${race.slug}/trees.json`),
    // Only decoration: a race without the file, a failed or a stuck load still gets its city.
    maybeJson<PackedDetails>(`/data/${race.slug}/details.json`, timeoutSignal(10_000)),
    json<ReplayFile>(`/data/${stage.dataset.recording}/replay.json`),
  ]);
  // Replay on its own course: race-day values at replay time from the file (030). A test run elsewhere gets no file;
  // on the race page it shows the real forecast for its own start or live values from Supabase instead (031).
  const ownReplay = race.slug === stage.dataset.recording && race.plannedStart;
  const weather = ownReplay ? await maybeJson<WeatherSeries>(`/data/${race.slug}/weather.json`) : null;
  const startMs = race.plannedStart ? Date.parse(race.plannedStart) : NaN;
  for (const c of document.querySelectorAll<HTMLElement>(".wx-credit")) c.hidden = !weather;
  // The recording runs on its own course as it is. On another course it is a demo, stretched by share of the distance.
  const recorded = replaySource(replay);
  const demo = race.slug === stage.dataset.recording ? recorded : rescaleSource(recorded, replay.km[replay.km.length - 1], race.course);
  // The demo as telemetry points in race time, then the mixed source on top (step 13). "Ausfall 60 s" drops points.
  const stretch = demo.duration / recorded.duration;
  const points = replay.t.map((t) => {
    const { pace: _p, quality: _q, ...p } = demo.sampleAt(t * stretch);
    return p;
  });
  /** Threshold of the demo. Live it is set after the LiveTrack measurement (phase 2b), proposal 90 s. */
  const STALE_S = 30;
  const outages: [number, number][] = [];
  const known = () => points.filter((p) => !outages.some(([a, b]) => p.t >= a && p.t < b));
  // The statistics keep every point, so the splits stay the ones of the result.
  const build = () => mixedSource(withoutStalls(known(), stretch), { staleS: STALE_S, course: race.course, targetSec: race.targetSec });
  let source = build();
  let stats = createStats(known());
  const clock = createClock(source.duration);
  /**
   * Race page after the start (docs/tasks/048-claude-live-client.md): the real clock and the rows of public.telemetry
   * instead of the demo. Null while the demo runs: before the start, without Supabase and on /dev/live (liveRun).
   */
  let live: LiveRun | null = null;
  let telemetry: TelemetryRow[] = [];
  /** Race time of the newest known point, for the real age of the data in the HUD. */
  let newestT: number | null = null;
  /** The telemetry has been loaded at least once (watchRows or the hook). */
  let rowsLoaded = false;
  /** Source and freshness of pickNewest at the last applyTelemetry, so a stale watch yields to the phone without a new row. */
  let telemetryPick: { source: string | null; fresh: boolean } = { source: null, fresh: false };
  /** Live with loaded telemetry and no point in it: the estimate was on screen (058). */
  let shownEmpty = false;
  /** Inputs of the status card from the race row and checkpoints: without fresh telemetry the view shows its km (058). */
  let card: CardAnchors | undefined;
  const newLiveSource = () => createLiveSource({ staleS: LIVE_STALE_S, course: race.course, targetSec: race.targetSec, card });
  let liveSource = newLiveSource();
  /** Live on the view, see showsLive. */
  const liveOn = () =>
    showsLive({ started: !!live, finished: live?.finishedMs != null, hasRows: newestT != null, rowsLoaded, anchors: !!card?.checkpoints.length });
  const timeAt = (now: number) => (live && liveOn() ? liveTime(Date.now(), live.startMs, live.finishedMs) : clock.time(now));
  const liveAt = (t: number) => liveSample(liveSource, t, live?.finishedMs != null, race.course);
  /** Points of the live telemetry for the statistics: all sources of the race, not only the one the view follows (074). */
  let livePts: ReturnType<typeof statsPoints> = [];
  /** The points the view follows, for the forecast: the same pace as status card and spots. */
  let followPts: ReturnType<typeof rowsToPoints> = [];
  const livePace = (s: Sample) => forecastPace(followPts, s.t, s.km, (card?.state.targetSec || race.targetSec) / total);
  /** Clock and "Probelauf" belong to the recording. The camera buttons stay, live the view needs a way back too. */
  const showReplay = (on: boolean) => stage.parentElement!.querySelectorAll<HTMLElement>("[data-replay]").forEach((n) => (n.hidden = !on));
  /**
   * Live or recording decides the controls and which points the statistics take. Rows, start and finish, and since the
   * revision also checkpoints (showsLive) change it, so everything that changes them calls this.
   */
  function refreshMode() {
    showReplay(!liveOn());
    stats = createStats(liveOn() ? livePts : known());
    splitCount = -1;
  }
  /** Rows or start changed: new points for the live source and the statistics, the shown km goes on without a step. */
  function applyTelemetry() {
    if (!live) return;
    const chosen = telemetry.length ? pickNewest(telemetry, Date.now()) : null;
    telemetryPick = { source: chosen?.source ?? null, fresh: !!chosen && Date.now() - Date.parse(chosen.recorded_at) <= (LIVE_DELAY_S + LIVE_STALE_S) * 1000 };
    const pts = rowsToPoints(telemetry, live.startMs, race.course as CourseData);
    followPts = pts;
    livePts = statsPoints(telemetry, live.startMs, race.course as CourseData);
    const first = newestT == null && pts.length > 0;
    newestT = pts.length ? pts[pts.length - 1].t : null;
    const t = timeAt(performance.now());
    // The first points jump to the measured km: on opening the page with telemetry there, and after the plan.
    // When the checkpoint estimate was on screen before them, they fade in like a new checkpoint (058).
    const fadeIn = first && shownEmpty && !!card?.checkpoints.length;
    liveSource.setPoints(pts, t, fadeIn);
    shownEmpty = rowsLoaded && !pts.length;
    // After a jump spots in between count as passed without confetti, when fading in they get their confetti on the way.
    if (first && !fadeIn) tracker.reset(liveAt(t).km);
    refreshMode();
  }
  /** Start, finish or reset, from liveRun. With null the demo runs as before. */
  function setLive(next: LiveRun | null) {
    if (next?.startMs === live?.startMs && next?.finishedMs === live?.finishedMs && next?.pressed === live?.pressed) return;
    const entering = !!next !== !!live || next?.startMs !== live?.startMs;
    live = next;
    if (entering) {
      // A new start (or a reset) counts from scratch, without fading from the old position.
      liveSource = newLiveSource();
      newestT = null;
      shownEmpty = false;
    }
    showReplay(!liveOn());
    showWho();
    if (live) {
      applyTelemetry();
      // Spots behind the runner count as passed without confetti, as after a seek.
      if (entering) tracker.reset(liveAt(timeAt(performance.now())).km);
    } else {
      stats = createStats(known());
      splitCount = -1;
      tracker.reset(source.sampleAt(clock.time(performance.now())).km);
    }
  }
  const tracker = createSpotTracker();
  /** The static spots of the page, or on the race page the rows from Supabase, replaced on every change (see below). */
  let spots: Spot[] = race.spots;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);

  /** Text with words in Geist and numbers in Geist Mono: each number, with a time unit behind it, gets its own span. */
  const putMixed = (id: string, text: string) => setMixed(el(id), text);
  const setMixed = (node: HTMLElement, text: string) => {
    if (node.dataset.text === text) return;
    node.dataset.text = text;
    node.replaceChildren(
      ...text.split(/(\d+(?:[:,.]\d+)*(?: (?:s|min|h)\b)?)/).map((part, i) => {
        if (i % 2 === 0) return part;
        const span = document.createElement("span");
        span.className = "mono";
        span.textContent = part;
        return span;
      }),
    );
  };
  const total = race.course.km[race.course.km.length - 1];
  el("hud-total").textContent = `/ ${fmtKm(total)} km`;
  /** Last race row and checkpoints from Supabase or the hook, for bib, block, planned start and liveRun. */
  let raceRow: RaceRow | null = null;
  let raceCheckpoints: CheckpointRow[] = [];
  /** Text of the last official split, "" without one (065). */
  let splitLine = "";
  /**
   * Bib and block like hero and shirt: from Supabase once set there, else from the race file (058).
   * Then the start in the race's time zone: the actual one once pressed, else the planned one, also in the replay (065).
   */
  function showWho() {
    const who = hudWho(raceBib(race.bib, raceRow?.bib), raceBib(race.block, raceRow?.start_block));
    const text = headLine(who, startText(live?.pressed ? live.startMs : null, raceRow?.planned_start ?? race.plannedStart, race.timezone ?? "Europe/Berlin"));
    putMixed("hud-who", text);
    el("hud-who").hidden = !text;
  }
  showWho();
  /** Text of a node, set only when it changed: the HUD runs every frame, the DOM changes a few times per second. */
  const put = (id: string, text: string) => {
    const node = el(id);
    if (node.textContent !== text) node.textContent = text;
  };
  const ago = (age: number) => (age < 60 ? `vor ${Math.round(age)} s` : fmtAgo(age * 1000));
  let splitCount = -1;
  let trailAt = -Infinity;
  let weatherAtStep = NaN;
  /** Rows of public.weather for the race page outside the own replay, filled below (031). */
  let liveRows: WeatherRow[] = [];
  /** New rows: forget the shown step, a newer forecast for the same step must replace the old one. */
  const setWeatherRows = (rows: WeatherRow[]) => {
    liveRows = rows;
    weatherAtStep = NaN;
    for (const c of document.querySelectorAll<HTMLElement>(".wx-credit")) c.hidden = !rows.length;
  };
  function showWeather(t: number) {
    let w: Weather | null = null;
    let caption = "Wetter";
    if (weather) w = weatherAt(weather, startMs + Math.max(0, t) * 1000);
    else if (liveRows.length) {
      // Real clock, not replay time: the forecast and the live values belong to the real race day.
      const live = liveWeather(liveRows, Date.now(), startMs, null);
      w = live?.weather ?? null;
      if (live?.mode === "start") caption = "Zum Start";
    }
    el("hud-weather").hidden = !w;
    put("hud-wx-caption", caption);
    if (!w || w.at === weatherAtStep) return;
    weatherAtStep = w.at;
    const { temp, label, wind } = weatherLine(w);
    put("hud-wx-temp", temp);
    put("hud-wx-label", label);
    put("hud-wx-wind", wind ? `, ${wind}` : "");
    el("hud-wx-icon").setAttribute("href", `#wx-${describeWeather(w.code, w.day).icon}`);
  }
  const scrub = el("scrub") as HTMLInputElement;
  // On /dev/live the race comes from the address, the page only knows the first one.
  scrub.max = String(Math.ceil(total * 10) / 10);
  /** A finger is on the slider: then it leads, and the running replay must not pull it away. */
  let scrubbing = false;
  function showScrub(km: number) {
    const text = `km ${fmtKm(km)}`;
    if (el("scrub-km").textContent === text) return;
    el("scrub-km").textContent = text;
    scrub.setAttribute("aria-valuetext", text);
    if (!scrubbing) scrub.value = km.toFixed(1);
    rangeFill(scrub);
  }

  function showHud(s: Sample) {
    showScrub(s.km);
    const done = s.km >= total - 0.05;
    put("hud-km", fmtKm(s.km));
    el("hud-progress").style.transform = `scaleX(${Math.min(1, s.km / total)})`;
    const place = passedLandmark(race.course, s.km);
    // On the race page the recording must not read like the race: no "läuft" and no "gemessen, vor 1 s" (docs/decisions/2026-12-24-taste-engine.md).
    const replaying = !!stage.dataset.live && !liveOn();
    put("hud-place", [done ? "im Ziel" : s.t <= 0 ? "vor dem Start" : replaying ? "" : "läuft", !done && s.t > 0 && place ? `hinter ${place}` : ""].filter(Boolean).join(", "));
    put("hud-pace", s.pace ? `${fmtPace(s.pace)} /km` : "k. A.");
    put("hud-avg", s.km >= 0.2 ? `${fmtPace(s.t / s.km)} /km` : "k. A.");
    put("hud-cad", s.cad ? `${Math.round(s.cad)} spm` : "k. A.");
    put("hud-alt", s.alt != null ? `${Math.round(s.alt)} m` : "k. A.");
    // Some recordings have no height at all, a row that only says "k. A." helps nobody.
    if (el("hud-alt-row").hidden !== (s.alt == null)) el("hud-alt-row").hidden = s.alt == null;
    put("hud-hr", s.hr ? `${Math.round(s.hr)} bpm` : "k. A.");
    // The shown pulse runs between two measurements, so it can be ahead of the highest one so far. "80 bpm, max 77" would be a contradiction.
    const hr = stats.hr(s.t);
    // Next to the weather card the line needs two rows on a phone: no-break spaces, so it breaks between the two values and not before a number.
    put("hud-hr-stats", hr ? `Ø\u00a0${Math.round(hr.avg)}, max\u00a0${Math.max(hr.max, Math.round(s.hr ?? 0))}` : "");
    put("hud-time", fmtDur(s.t));
    showWeather(s.t);
    const finish = done ? null : liveOn() ? s.t + (total - s.km) * livePace(s) : finishForecast(s.t, s.km, total);
    putMixed("hud-finish", finish ? `Ziel etwa ${fmtDur(finish)}` : done ? "" : `Plan ${fmtDur(race.targetSec)}`);
    const measured = s.quality === "measured";
    // Live the view runs LIVE_DELAY_S behind the clock, so the age of the shown point is not the age of the data:
    // the HUD counts from the newest known point to now (048).
    const age = live && live.finishedMs == null ? (newestT == null ? undefined : Math.max(0, (Date.now() - live.startMs) / 1000 - newestT)) : s.age;
    putMixed("hud-quality-text", replaying ? (ownReplay ? "Aufzeichnung" : "Probelauf") : measured ? (age != null ? `gemessen, ${ago(age)}` : "gemessen") : age != null ? `geschätzt, letzte Messung ${ago(age)}` : "geschätzt");
    if (el("hud-dot").hidden !== replaying) el("hud-dot").hidden = replaying;
    el("hud-dot").classList.toggle("estimated", !measured);
    // Set only on a change, a new hidden would restart the pulse every frame.
    const dot = liveDot({ live: liveOn(), finished: live?.finishedMs != null, done, measured });
    if (el("hud-live").hidden === dot) el("hud-live").hidden = !dot;
    // The real split only next to real data: in the replay or demo it would stand beside other km. No row without one.
    const split = liveOn() ? splitLine : "";
    put("hud-split", split);
    if (el("hud-split-row").hidden === !!split) el("hud-split-row").hidden = !split;
    // Pulse curve of the last 10 minutes, redrawn once per 2 s of race time.
    if (Math.abs(s.t - trailAt) >= 2) {
      trailAt = s.t;
      const values = stats.hrTrail(s.t, 600);
      const lo = Math.min(...values) - 2;
      const hi = Math.max(...values) + 2;
      el("hud-trail").setAttribute("points", values.length > 1 ? values.map((v, i) => `${((i / (values.length - 1)) * 120).toFixed(1)},${(30 - ((v - lo) / (hi - lo)) * 28).toFixed(1)}`).join(" ") : "");
    }
    const splits = stats.splits(s.t);
    if (splits.length !== splitCount) showSplits(splits);
    showNext(s);
  }
  /**
   * Spots still ahead, nearest first (docs/tasks/012-claude-als-naechstes-panel.md). "Passed" comes from the tracker.
   * The arrival uses the average pace so far, live the forecast of card and spots: the pace of the moment jumps between samples and the minutes would flicker.
   */
  let nextText = "";
  function showNext(s: Sample) {
    const avg = liveOn() ? livePace(s) : s.km >= 0.2 ? s.t / s.km : null;
    const next = upcomingSpots(s.km, avg, spots, tracker.passed).map((u) => ({
      name: u.spot.name,
      when: [`${fmtKm(u.distKm)} km`, u.etaSec != null ? fmtIn(u.etaSec * 1000) : ""].filter(Boolean).join(" · "),
    }));
    const text = JSON.stringify(next);
    if (text === nextText) return;
    nextText = text;
    const items = next.map(({ name, when }) => {
      const li = document.createElement("li");
      const n = document.createElement("span");
      n.className = "body-6 next-name";
      n.textContent = name;
      const w = document.createElement("span");
      w.className = "body-6 muted next-when";
      setMixed(w, when);
      li.append(n, w);
      return li;
    });
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "body-6 muted";
      li.textContent = "Alle Spots passiert";
      items.push(li);
    }
    el("hud-next").replaceChildren(...items);
  }
  /**
   * The last 8 km as bars: the fastest full length, 20 s slower or the slowest at 30 %.
   * Proportional to speed, all bars would be 90 to 100 % long and look the same.
   * The 20 s floor keeps a 1 s difference from looking like a big one.
   */
  function showSplits(splits: number[]) {
    splitCount = splits.length;
    const list = el("hud-splits");
    const last = splits.slice(-8);
    const fastest = Math.min(...last);
    const range = Math.max(Math.max(...last) - fastest, 20);
    const length = (sec: number) => 1 - (0.7 * (sec - fastest)) / range;
    const items = last.map((sec, i) => {
      const li = document.createElement("li");
      const k = document.createElement("span");
      k.className = "caption-5 muted mono";
      k.textContent = String(splits.length - last.length + i + 1);
      const bar = document.createElement("span");
      bar.className = "split-bar";
      bar.style.transform = `scaleX(${length(sec)})`;
      const v = document.createElement("span");
      v.className = "caption-5 mono";
      v.textContent = fmtPace(sec);
      li.append(k, bar, v);
      return li;
    });
    list.replaceChildren(...items);
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "caption-5 muted empty";
      li.textContent = "Nach dem ersten km";
      list.replaceChildren(li);
    }
  }

  const toast = el("toast");
  let toastTimer = 0;
  function say(text: string) {
    toast.textContent = text;
    toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("on"), 4000);
  }
  function announce(spots: Spot[]) {
    if (spots.length) say(`${spots.map((s) => s.name).join(", ")} passiert`);
  }

  let labels: Labels | null = null;
  /**
   * A tap on the route chooses the km for the own spot (docs/tasks/034-claude-karte.md). Only on the race page and
   * only looking down, like the legacy map. The spot form answers through `reply`; nothing is saved here.
   */
  function onTap(cx: number, cy: number) {
    // A pin shows its name (docs/tasks/038-claude-spots.md). Looking down on the race page the tap sets the own spot
    // at the pin's km, so a friend can join a group by tapping its pin. Otherwise the pin wins over the course below it.
    const r = canvas.getBoundingClientRect();
    const pinId = labels?.tap(cx - r.left, cy - r.top) ?? null;
    if (!stage.dataset.live || (pinId && !view.flat)) return;
    const pin = pinId ? spots.find((s) => s.id === pinId) : undefined;
    let hit: { km: number } | null;
    if (pin) hit = tapSpotKm({ km: pin.km, px: 0 }, total);
    else {
      const g = view.groundAt(cx, cy);
      const n = g && nearestKm(race.course as CourseData, track.xy, g[0], g[1]);
      if (!n) return;
      const p = track.at(n.km);
      const [sx, sy] = view.screenOf(p.x, p.y);
      hit = tapSpotKm({ km: n.km, px: Math.hypot(sx - cx, sy - cy) }, total);
    }
    if (!hit) return;
    if (!view.flat) return say("Zum Setzen in die Draufsicht wechseln.");
    const detail: { km: number; reply?: string } = { km: hit.km };
    document.dispatchEvent(new CustomEvent("spot-pick", { detail }));
    if (detail.reply) say(detail.reply);
  }

  /** Number on the shirt: race file, on the race page Supabase wins once set (054). Drawn only once Geist Mono is there. */
  let bib = raceBib(race.bib);
  let bibFont = false;
  const sceneData = unpackScene(packed, trees);
  const track = makeTrack(race.course, makeLocal(sceneData.origin));
  const extras = detailsFor(details, sceneData.buildings);
  const mount = () => {
    const v = createView(canvas, {
      scene: sceneData,
      details: extras,
      course: race.course,
      tokens: () => {
        const cs = getComputedStyle(root);
        return Object.fromEntries(VIEW_TOKENS.map((t) => [t, cs.getPropertyValue(`--${t}`).trim()]));
      },
      dark: isDark,
      reducedMotion: reduced,
      insets: coveredEdges,
      onTap,
      // One measurement per frame: clock, source, events, then the view and the HUD get the same sample.
      tick(now) {
        const sample = liveOn() ? liveAt(timeAt(now)) : source.sampleAt(timeAt(now));
        const passed = tracker.update(sample.km, spots);
        announce(passed);
        view.update(sample, spots.map((s) => ({ ...s, passed: tracker.passed(s.id), passedNow: passed.includes(s) })));
        showHud(sample);
        if (!liveOn() && clock.playing && sample.t >= source.duration) setPlaying(false, now);
      },
      onState({ mode, free }) {
        // A drag takes the camera: the opening flight must not pull it back to the runner.
        if (free) clearTimeout(opening);
        for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) b.setAttribute("aria-pressed", String(!free && b.dataset.mode === mode));
        el("center").classList.toggle("on", free);
      },
    });
    labels = createLabels(el("labels"), track, { name: "Dima", distanceKm: total });
    v?.add(labels);
    if (bibFont) v?.setBib(bib);
    return v;
  };
  /**
   * What HUD, camera bar and panel cover of the view, so the camera aims at the rest (docs/tasks/013-claude-freie-flaeche.md).
   * Desktop: HUD on top, bar and panel on the right. Phone: HUD on top, the collapsed sheet at the bottom.
   * On the phone the bar covers a corner on the right: the overview keeps clear of it, the runner stays in the middle.
   * An open sheet keeps the last value, it is only pulled up for a moment.
   */
  let edges = { top: 0, right: 0, bottom: 0, left: 0, overviewRight: 0 };
  function coveredEdges() {
    const panel = el("panel");
    if (panel.hidden || panel.classList.contains("open")) return edges;
    const c = canvas.getBoundingClientRect();
    const hud = el("hud").getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    const phone = p.width >= c.width - 1;
    const gap = 8;
    const top = Math.max(0, Math.round(hud.bottom - c.top + gap));
    const bar = el("bar").getBoundingClientRect().left;
    const covered = Math.max(0, Math.round(c.right - (phone ? bar : Math.min(p.left, bar)) + gap));
    const bottom = phone ? Math.max(0, Math.round(c.bottom - p.top + gap)) : 0;
    edges = { top, right: phone ? 0 : covered, bottom, left: 0, overviewRight: phone ? covered : 0 };
    return edges;
  }
  let opening = 0;
  const first = mount();
  if (!first) {
    canvas.hidden = true;
    document.getElementById("fallback")?.removeAttribute("hidden");
    return false;
  }
  let view = first;
  // The bib is drawn on a canvas, so the font has to be there first. Without it the system mono is better than nothing.
  const showBib = () => {
    bibFont = true;
    view.setBib(bib);
  };
  document.fonts.load(BIB_FONT).then(showBib, showBib);
  // Dev server only, for checking taps and picking from the browser console (docs/tasks/034-claude-karte.md).
  // Fixed keys, no user input.
  // nosemgrep: javascript.lang.security.insecure-object-assign.insecure-object-assign
  if (import.meta.env.DEV) Object.assign(stage, { debug: { view: () => view, track } });
  el("hud").hidden = false;
  el("panel").hidden = false;
  // A phone short of memory takes the graphics away and gives them back later, three.js then draws everything again.
  // Until then the 2D map below shows through, and the name of the runner would stand at a wrong place on it.
  canvas.addEventListener("webglcontextlost", () => (el("labels").hidden = true));
  canvas.addEventListener("webglcontextrestored", () => {
    el("labels").hidden = false;
    // With reduced motion the view draws only on a change. With the runner in the finish the canvas would stay empty.
    requestAnimationFrame((now) => view.render(now));
  });
  el("note").textContent = race.note;
  // The view fills the width of the race page, so a plain mouse wheel over it scrolls the page, like one finger on the
  // phone. Zoom has its buttons, two fingers, and the wheel with Ctrl or Cmd (a pinch on the trackpad sends Ctrl).
  if (stage.classList.contains("scrollable")) {
    stage.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
    }, { capture: true, passive: true });
  }
  el("grip").addEventListener("click", () => {
    const open = el("panel").classList.toggle("open");
    el("grip").setAttribute("aria-expanded", String(open));
    el("grip").setAttribute("aria-label", open ? "Details ausblenden" : "Details zeigen");
  });
  el("bar").hidden = false;
  el("controls").hidden = false;
  // Without spots there is nothing to list.
  el("next-block").hidden = !spots.length;
  // Race page: spots from the connection the spots section shares (docs/tasks/025-claude-spots.md). New ones get a pin,
  // deleted ones lose it, a new spot behind the runner counts as passed without confetti (events.ts).
  const supabase = stage.dataset.live === "spots" ? loadSupabase() : null;
  /** Values of the race file where the database has none, as the status card takes them (status.ts). */
  const plan = { plannedStart: race.plannedStart ?? "", targetSec: race.targetSec, distanceKm: total, netSec: race.netSec };
  /** Live or recording, by the clock too: without a pressed start the planned one counts, and no row changes then. */
  const followClock = () => {
    if (raceRow) setLive(liveRun(raceRow, raceEstimate(raceRow, raceCheckpoints, plan, Date.now()), plan));
    if (!live || !telemetry.length) return;
    const chosen = pickNewest(telemetry, Date.now());
    const fresh = !!chosen && Date.now() - Date.parse(chosen.recorded_at) <= (LIVE_DELAY_S + LIVE_STALE_S) * 1000;
    if ((chosen?.source ?? null) !== telemetryPick.source || fresh !== telemetryPick.fresh) applyTelemetry();
  };
  /** Race row and checkpoints from watchRace: start and finish, the anchors of the view, bib and block. */
  function applyRace(row: RaceRow | null, checkpoints: CheckpointRow[]) {
    const next = row ? { ...raceInputs(row, checkpoints, plan, Date.now()), leadS: LIVE_DELAY_S } : undefined;
    const changed = JSON.stringify(next) !== JSON.stringify(card);
    card = next;
    raceRow = row;
    raceCheckpoints = checkpoints;
    // A new start builds the live source with the new card, otherwise the shown km fades over to it.
    followClock();
    if (changed && live) liveSource.setCard(card, timeAt(performance.now()));
    bib = raceBib(race.bib, row?.bib);
    if (bibFont) view.setBib(bib);
    showWho();
    // Last official split, shown by showHud (065).
    const split = lastOfficialSplit(countedCheckpoints(row, checkpoints, plan));
    splitLine = split ? splitText(split) : "";
    if (changed) refreshMode();
  }
  void supabase?.then((db) => {
    if (!db) return;
    watchRace(db, race.slug, (s) => {
      spots = s.spots.map(({ id, name, km }) => ({ id, name, km }));
      el("next-block").hidden = !spots.length;
      applyRace(s.race, s.checkpoints);
    });
    setInterval(followClock, 1000);
    // Own channel for the rows of the watch, a row every few seconds (048), shared with the status card and the spots.
    watchRows(db, race.slug, (rows) => {
      telemetry = rows;
      rowsLoaded = true;
      applyTelemetry();
    });
    // Weather rows change every 15 min (Edge Function "weather"), so a load every 5 min is enough, no Realtime (031).
    if (!weather && race.plannedStart) {
      const loadWeather = async () => {
        const { data } = await db.from("weather").select("race_slug, valid_at, model, temp, feels, precip, wind, dir, code, is_day, fetched_at").eq("race_slug", race.slug);
        if (data) setWeatherRows(data as WeatherRow[]);
      };
      void loadWeather();
      setInterval(loadWeather, 5 * 60_000);
    }
  });

  const play = el("play");
  function setPlaying(on: boolean, now = performance.now()) {
    if (on && clock.time(now) >= source.duration) {
      // "Noch einmal": back to the start, all spots armed again.
      clock.seek(0, now);
      tracker.reset(0);
    }
    if (on) clock.play(now);
    else clock.pause(now);
    play.textContent = on ? "Pause" : clock.time(now) >= source.duration ? "Noch einmal" : "Weiter";
  }
  play.addEventListener("click", () => setPlaying(!clock.playing));
  /** Jump to race time t (seconds), spots behind count as passed without an event. */
  const seekTo = (t: number) => {
    clock.seek(t, performance.now());
    tracker.reset(source.sampleAt(t).km);
    // From the end back into the race "Noch einmal" becomes "Weiter" again.
    if (!clock.playing) setPlaying(false);
  };
  scrub.addEventListener("input", () => {
    rangeFill(scrub);
    if (!liveOn()) seekTo(timeAtKm(source, Number(scrub.value)));
  });
  for (const type of ["pointerdown", "touchstart"]) scrub.addEventListener(type, () => (scrubbing = true), { passive: true });
  for (const type of ["pointerup", "touchend", "touchcancel", "change", "blur"]) scrub.addEventListener(type, () => (scrubbing = false));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    b.addEventListener("click", () => {
      clock.setSpeed(Number(b.dataset.speed) as Speed, performance.now());
      for (const x of document.querySelectorAll("[data-speed]")) x.setAttribute("aria-pressed", String(x === b));
    });
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) {
    b.addEventListener("click", () => {
      clearTimeout(opening);
      view.setMode(b.dataset.mode as Mode);
    });
  }
  // Always to the runner, also from the overview: there it used to stay in the overview and nothing seemed to happen.
  el("center").addEventListener("click", () => view.setMode("follow"));
  el("zoom-in").addEventListener("click", () => view.zoom(1 / 1.6));
  el("zoom-out").addEventListener("click", () => view.zoom(1.6));
  el("flat").addEventListener("click", () => {
    view.setFlat(!view.flat);
    el("flat").setAttribute("aria-pressed", String(view.flat));
  });
  document.getElementById("outage")?.addEventListener("click", () => {
    const t = clock.time(performance.now());
    outages.push([t, t + 60]);
    source = build();
    stats = createStats(known());
    splitCount = -1;
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => view.setColors());

  clock.setSpeed(10, performance.now());
  setPlaying(true);
  // Opening: a moment of overview, then the flight to the runner. Once per session, after that straight to the runner.
  let opened = false;
  try {
    opened = sessionStorage.getItem("live-opened") === "1";
    sessionStorage.setItem("live-opened", "1");
  } catch {
    // Storage blocked: every visit opens with the overview.
  }
  // A finger on the map during the overview holds it, even before the drag is far enough to free the camera.
  // CDP and some browsers fire pointerdown only after the first move, so touchstart counts too.
  for (const type of ["pointerdown", "touchstart"]) canvas.addEventListener(type, () => clearTimeout(opening), { passive: true });
  opening = window.setTimeout(() => {
    // Whoever has moved the map in the meantime keeps the camera.
    if (!view.free) view.setMode("follow");
  }, opened ? 0 : 1500);

  // Hooks for measurement and screenshots, like /dev/view3d.
  // Fixed keys, no user input.
  // nosemgrep: javascript.lang.security.insecure-object-assign.insecure-object-assign
  Object.assign(window, {
    __live: {
      get view() {
        return view;
      },
      clock,
      get source() {
        return source;
      },
      /** The course in scene metres, as the view has it (checks compute anchors from it). */
      track,
      /** Drop the telemetry from race time a to b, like the button. */
      outage(a: number, b: number) {
        outages.push([a, b]);
        source = build();
        stats = createStats(known());
        splitCount = -1;
      },
      /** Throw the view away and build it again, to check that dispose() frees everything. */
      remount() {
        view.dispose();
        view = mount()!;
      },
      /** Replace the spots, to measure the budget with many of them (038). */
      setSpots(list: Spot[]) {
        spots = list;
        el("next-block").hidden = !spots.length;
      },
      /** Start, finish and telemetry rows as if loaded from Supabase, to check live mode without a project (048). */
      telemetry(startIso: string | null, rows: TelemetryRow[], finishedIso: string | null = null) {
        telemetry = rows;
        rowsLoaded = true;
        if (raceRow) raceRow = { ...raceRow, actual_start: startIso, finished_at: finishedIso };
        setLive(startIso ? { startMs: Date.parse(startIso), finishedMs: finishedIso ? Date.parse(finishedIso) : null, pressed: true } : null);
        applyTelemetry();
      },
      /**
       * Race row and checkpoints as if loaded from Supabase (058). Missing fields stay empty, start and finish default to
       * those of the last telemetry() call, so __live.telemetry(start, []) and then race({}, checkpoints) show the card km.
       */
      race(row: Partial<RaceRow>, checkpoints: CheckpointRow[] = []) {
        const iso = (ms: number | null | undefined) => (ms == null ? null : new Date(ms).toISOString());
        const base: RaceRow = { slug: race.slug, runner_name: "", planned_start: race.plannedStart ?? null, actual_start: iso(live?.pressed ? live.startMs : null), finished_at: iso(live?.finishedMs), target_sec: null, bib: null, start_block: null, distance_km: total, updated_at: "" };
        applyRace({ ...base, ...row }, checkpoints);
      },
      /** Weather rows as if loaded from Supabase, to check the live card without a project (031). */
      weatherRows: (rows: WeatherRow[]) => setWeatherRows(rows),
      /** Jump to race time t (seconds), spots behind count as passed without an event. */
      seek(t: number) {
        seekTo(t);
      },
      pause: () => setPlaying(false),
      play: () => setPlaying(true),
    },
  });
  stage.dataset.ready = "true";
  return true;
}
