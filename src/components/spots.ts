// Browser side of Spots.astro (docs/tasks/025-claude-spots.md). Everything users write goes out via textContent.
import type { CourseData } from "../lib/course";
import { landmarkNear } from "../lib/course";
import { fmtClock, fmtIn, fmtKm } from "../lib/format";
import { NAME_FIRST } from "../lib/live/errors";
import { guestStore, mayWrite } from "../lib/live/page";
import type { LiveEstimate } from "../lib/live/live-estimate";
import { addSpot, checkSpotKm, checkSpotName, deleteSpot, isMine, spotEta, type RacePlan } from "../lib/live/spots";
import { emptyState, type LiveState, type SpotRow } from "../lib/live/supabase";
import { loadSupabase, supabaseStuck } from "../lib/supabase";
import { fieldErr, guestPrompt } from "./guest-prompt";
import { followRace } from "./live-estimate";
import { rangeFill } from "./range-fill";
import { rowList, setText, type Row } from "./row-list";

const ICON_X = '<svg class="ico" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"></path></svg>';
/** Same colours and order as the pins in 3D: by km, flag-1 to flag-6. */
const spotColor = (i: number) => `var(--flag-${(i % 6) + 1})`;
/** The legacy list refreshed its times every 15 s. */
const REFRESH_MS = 15_000;
/** Without rows and without an answer. */
const UNREACHABLE = "Die Spots sind gerade nicht erreichbar. Sie kommen von selbst, sobald die Verbindung wieder steht.";

export async function startSpots(root: HTMLElement): Promise<void> {
  const slug = root.dataset.slug!;
  const tz = root.dataset.tz || "Europe/Berlin";
  const plan = JSON.parse(root.dataset.plan!) as RacePlan;
  const landmarks = JSON.parse(root.dataset.landmarks!) as Pick<CourseData, "km" | "landmarks">;
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const mineCard = root.querySelector<HTMLElement>(".myspot")!;
  const mineView = $("mine-view");
  const form = $<HTMLFormElement>("spot-form");
  const nameInput = $<HTMLInputElement>("spot-name");
  const nameErr = $("spot-err");
  const kmInput = $<HTMLInputElement>("spot-km");
  const kmLabel = $("spot-km-label");
  const list = $("spot-list");
  const count = $("spot-count");
  const band = document.getElementById("spots-band");
  const navItems = document.querySelectorAll<HTMLElement>("[data-nav=\"spots\"]");
  let bandShown = false;
  const listErr = $("list-err");

  const text = (tag: string, cls: string, value: string) => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = value;
    return node;
  };
  const where = (km: number) => {
    const lm = landmarkNear(landmarks as CourseData, km);
    return `km ${fmtKm(km)}${lm ? ` · ${lm}` : ""}`;
  };

  void supabaseStuck.then(() => mineView.replaceChildren(text("p", "hint body-6", UNREACHABLE)));
  const client = await loadSupabase();
  if (!client) {
    mineView.replaceChildren(text("p", "hint body-6", "Die Spots sind gerade nicht erreichbar."));
    return;
  }
  const db = client;
  const guests = guestStore(db);
  let state: LiveState = emptyState();
  const live = followRace(slug, plan);
  let busy = false;
  /** Came with the invite link, or the race needs none. null until the database has answered. */
  let invited: boolean | null = null;

  /** Time and the line under it, like the legacy list: "vorbei" or the arrival, by plan before the start. */
  function when(km: number, now: number, est: LiveEstimate) {
    const eta = spotEta(est, km);
    if (eta.passed) return { passed: true, big: "vorbei", small: est.phase === "pre" ? "" : est.live?.measured ? "gemessen" : "geschätzt" };
    if (eta.at == null) return { passed: false, big: "k. A.", small: "" };
    return { passed: false, big: fmtClock(eta.at, tz), small: est.phase === "pre" ? "nach Plan" : fmtIn(eta.at - now) };
  }

  function renderMine(mine: SpotRow[], now: number, est: LiveEstimate) {
    if (state.status === "loading" && !state.spots.length) return mineView.replaceChildren(text("p", "hint body-6", "Spots laden."));
    if (!mine.length) return mineView.replaceChildren(text("p", "hint body-6", invited === false ? "Zum Eintragen brauchst du den Einladungslink von mir." : "Wo stehst du? Setz deinen Spot, dann siehst du hier, wann ich bei dir bin."));
    // The next own spot ahead, after the last one passed the last.
    const s = mine.find((m) => !spotEta(est, m.km).passed) ?? mine[mine.length - 1];
    const w = when(s.km, now, est);
    const big = est.phase === "done" ? "Im Ziel" : w.passed ? "Vorbei" : w.big;
    const small = est.phase === "done" ? "" : w.passed ? (est.live?.measured ? "gemessen" : "laut Schätzung") : w.small;
    const eta = text("p", "eta heading-3", big);
    if (small) eta.append(text("small", "", small));
    mineView.replaceChildren(text("p", "eyebrow body-6", `${s.name} · km ${fmtKm(s.km)}`), eta);
  }

  type Item = SpotRow & { mine: boolean; when: ReturnType<typeof when> };
  function row(): Row<Item> {
    let id = "";
    const li = document.createElement("li");
    const sw = document.createElement("span");
    sw.className = "sw";
    const name = text("div", "name title-3", "");
    const sub = text("div", "sub caption-5", "");
    const mid = document.createElement("div");
    mid.append(name, sub);
    const big = document.createTextNode("");
    const small = text("small", "caption-5", "");
    const time = text("div", "when body-5", "");
    time.append(big, small);
    const right = document.createElement("div");
    right.className = "right";
    const x = document.createElement("button");
    x.type = "button";
    x.className = "x";
    x.innerHTML = ICON_X; // fixed icon, no user input
    x.title = "Spot löschen";
    let deleting = false;
    // Not x.disabled while deleting: a disabled button loses the focus.
    x.onclick = async () => {
      if (deleting) return;
      deleting = true;
      const r = await deleteSpot(db, id);
      deleting = false;
      listErr.textContent = r.error ?? "";
      listErr.hidden = !r.error;
    };
    right.append(time, x);
    li.append(sw, mid, right);
    return {
      el: li,
      update(s, i) {
        id = s.id;
        li.className = [s.mine && "mine", s.when.passed && "passed"].filter(Boolean).join(" ");
        sw.style.background = spotColor(i);
        setText(name, s.name);
        setText(sub, [where(s.km), s.mine ? "dein Spot" : s.author_name !== s.name && `von ${s.author_name}`].filter(Boolean).join(" · "));
        setText(big, s.when.big);
        setText(small, s.when.small);
        x.hidden = !s.mine;
        x.setAttribute("aria-label", `Spot ${s.name} löschen`);
      },
    };
  }
  const none = document.createElement("li");
  none.className = "empty-row";
  none.append(text("p", "empty body-6", ""));
  const drawList = rowList(list, row, none, $("list-h"));

  function render() {
    const now = Date.now();
    const me = guests.get()?.id ?? null;
    const est = live.at(now);
    const spots = state.spots;
    const mine = spots.filter((s) => isMine(s, me));
    renderMine(mine, now, est);
    // After the finish there is no spot to set any more.
    form.hidden = est.phase === "done" || !invited;
    if (form.hidden) prompt.close();
    mineCard.hidden = est.phase === "done" && !mine.length;
    // Only for those who come after the finish: with the finish itself nothing jumps under the finger.
    const gone = est.phase === "done" && !spots.length && !bandShown;
    if (state.status !== "loading" && !gone) bandShown = true;
    if (band) band.hidden = gone;
    navItems.forEach((n) => (n.hidden = gone));
    count.textContent = spots.length ? `${spots.length} ${spots.length === 1 ? "Spot" : "Spots"}` : "";
    setText(none.firstChild!, state.status === "loading" ? "Spots laden." : state.status === "offline" ? UNREACHABLE : est.phase === "done" ? "Niemand eingetragen." : "Noch niemand eingetragen. Wer an der Strecke steht, setzt hier seinen Spot und sieht, wann ich vorbeikomme.");
    drawList(spots.map((s) => ({ ...s, mine: isMine(s, me), when: when(s.km, now, est) })));
  }

  /** "km 9,0 · Landmark", only the number in Geist Mono. */
  const showKm = () => {
    rangeFill(kmInput);
    const k = checkSpotKm(kmInput.value, plan.distanceKm);
    if (!("km" in k)) return kmLabel.replaceChildren();
    const lm = landmarkNear(landmarks as CourseData, k.km);
    kmLabel.replaceChildren("km ", text("span", "mono", fmtKm(k.km)), lm ? ` · ${lm}` : "");
  };

  function setBusy(on: boolean) {
    busy = on;
    root.querySelectorAll<HTMLButtonElement>("form button").forEach((b) => (b.disabled = on));
  }

  async function save(name: string, km: number) {
    if (busy) return;
    if (!guests.get()?.name) {
      prompt.open(() => save(name, km));
      return;
    }
    setBusy(true);
    const r = await addSpot(db, slug, name, km);
    setBusy(false);
    // The page knows a name, the database does not: the account may be gone, see becomeGuest.
    if (r.error === NAME_FIRST) return prompt.open(() => save(name, km));
    if (r.error) return fieldErr(nameInput, nameErr, r.error);
    nameInput.value = "";
  }

  const prompt = guestPrompt($<HTMLFormElement>("spot-guest"), db, setBusy);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = checkSpotName(nameInput.value);
    if ("error" in name) {
      fieldErr(nameInput, nameErr, name.error);
      nameInput.focus();
      return;
    }
    const km = checkSpotKm(kmInput.value, plan.distanceKm);
    if ("error" in km) return fieldErr(nameInput, nameErr, km.error);
    fieldErr(nameInput, nameErr, "");
    save(name.name, km.km);
  });
  kmInput.addEventListener("input", showKm);
  // A tap on the route in the 3D view (docs/tasks/034-claude-karte.md): set the slider, the name comes next.
  document.addEventListener("spot-pick", (e) => {
    const detail = (e as CustomEvent<{ km: number; reply?: string }>).detail;
    if (form.hidden) {
      detail.reply = "Hier kannst du gerade keinen Spot setzen.";
      return;
    }
    kmInput.value = String(detail.km);
    showKm();
    // No focus: it would scroll away from the map and open the phone keyboard. The toast says where to go on.
    detail.reply = `km ${fmtKm(detail.km)} gewählt. Trag unten ein, wer da steht.`;
  });

  showKm();
  void mayWrite(db, slug).then((ok) => {
    invited = ok;
    render();
  });
  guests.on(render);
  guests.load().catch(() => {});
  render();
  live.watch(db, (s) => {
    state = s;
    render();
  });
  window.setInterval(render, REFRESH_MS);
}
