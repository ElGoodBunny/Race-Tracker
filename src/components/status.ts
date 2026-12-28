// Browser side of Status.astro (docs/tasks/027-claude-statuskarte.md). Same connection as spots and pinboard.
import { fmtClock, fmtDay } from "../lib/format";
import type { RacePlan } from "../lib/live/spots";
import { nextStop, stripMarks } from "../lib/live/next-stop";
import { guestStore } from "../lib/live/page";
import { statusView } from "../lib/live/status";
import { emptyState, type LiveState } from "../lib/live/supabase";
import { loadSupabase } from "../lib/supabase";
import type { LiveEstimate } from "../lib/live/live-estimate";
import { followRace } from "./live-estimate";

/** The legacy card ticked every second, the countdown needs it. */
const TICK_MS = 1000;

export function startStatus(root: HTMLElement): void {
  const slug = root.dataset.slug!;
  const tz = root.dataset.tz || "Europe/Berlin";
  const plan = JSON.parse(root.dataset.plan!) as RacePlan;
  const $ = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;
  const clock = $("status-clock");
  const pill = $("status-pill");
  const phase = $("status-phase");
  const big = $("status-big");
  const unit = $("status-unit");
  const fill = $("status-fill");
  const stats = $("status-stats");
  const basis = $("status-basis");
  const title = $("status-h");
  const runner = $("status-runner");
  const marks = $("status-marks");
  const next = $("status-next");
  let state: LiveState = emptyState();
  /** Id of the guest in this browser, for the own spot. */
  let me: string | null = null;
  /** Session read, or none to read: before that the line would change from the finish to a spot to the own spot. */
  let guestKnown = false;
  let markText = "";
  const live = followRace(slug, plan);

  function showNext(est: LiveEstimate, now: number, distanceKm: number) {
    const n = nextStop(est, state.spots, me, { now, tz, distanceKm });
    next.hidden = !n;
    next.classList.toggle("wait", state.status === "loading" || !guestKnown);
    $("next-who").textContent = n?.who ?? "";
    $("next-where").textContent = n?.where ?? "";
    $("next-big").textContent = n?.big ?? "";
    $("next-small").textContent = n?.small ?? "";
    const list = stripMarks(est, state.spots, me, distanceKm);
    const text = JSON.stringify(list);
    if (text === markText) return;
    markText = text;
    marks.replaceChildren(
      ...list.map((m) => {
        const i = document.createElement("i");
        if (m.mine) i.className = "mine";
        i.style.left = `${(m.at * 100).toFixed(2)}%`;
        return i;
      }),
    );
  }

  function render() {
    const now = Date.now();
    const distanceKm = state.race?.distance_km || plan.distanceKm;
    const est = live.at(now);
    const v = statusView(est, { now, tz, targetSec: state.race?.target_sec || plan.targetSec, distanceKm, runner: state.race?.runner_name || root.dataset.runner! });
    clock.textContent = `${fmtDay(now, tz)} ${fmtClock(now, tz)}`;
    pill.className = `pill caption-4 ${v.tone}`.trim();
    phase.textContent = v.phaseText;
    // Before the start the big number is the countdown already.
    pill.hidden = est.phase === "pre";
    title.textContent = v.title;
    big.textContent = v.big;
    unit.textContent = v.unit;
    // "km" and "Tage" always fit next to the number, only the countdown and the net time need their own line.
    big.parentElement!.classList.toggle("short", /^(km|Tage?)$/.test(v.unit));
    fill.style.transform = `scaleX(${v.progress.toFixed(4)})`;
    runner.style.transform = `translateX(${(v.progress * 100).toFixed(2)}%)`;
    runner.hidden = est.phase === "stale";
    $("status-strip").hidden = est.phase === "done";
    showNext(est, now, distanceKm);
    stats.replaceChildren(
      ...v.stats.map(([k, val]) => {
        const div = document.createElement("div");
        const dt = document.createElement("dt");
        dt.className = "caption-4";
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.className = "title-1";
        dd.textContent = val;
        div.append(dt, dd);
        return div;
      }),
    );
    const chip = document.createElement("span");
    chip.className = `chip caption-4 ${v.chip.kind}`;
    chip.textContent = v.chip.text;
    const line = document.createElement("span");
    line.append(...v.basis.map((b) => (b.bold ? Object.assign(document.createElement("b"), { textContent: b.text }) : b.text)));
    basis.replaceChildren(chip, line);
  }

  render();
  void loadSupabase().then((client) => {
    if (!client) return;
    const guests = guestStore(client);
    guests.on((g) => {
      me = g?.id ?? null;
      render();
    });
    const known = () => {
      guestKnown = true;
      render();
    };
    guests.load().then(known, known);
    live.watch(client, (s) => {
      state = s;
      render();
    });
  });
  window.setInterval(render, TICK_MS);
}
