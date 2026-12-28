// Browser side of Settings.astro (docs/tasks/032-claude-einstellungen.md). Everything users write goes out via textContent.
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { START_SLACK_MS } from "../../supabase/functions/_shared/phone.ts";
import { startPass } from "../../supabase/functions/_shared/start.ts";
import { fmtClock, fmtClockSec, fmtDur, fmtKm } from "../lib/format";
import {
  canFinish,
  checkEmail,
  checkSettings,
  checkSplit,
  deletableCheckpoints,
  deleteSplit,
  isoToLocal,
  loadRaceTimes,
  loadRole,
  loginRedirect,
  saveSettings,
  sendMagicLink,
  setRaceTimes,
  setSplit,
  startExpired,
  type Role,
  type SettingsInput,
} from "../lib/live/admin";
import { captchaHint, loadGuest } from "../lib/live/guest";
import { inviteLink, loadInvite, newInvite } from "../lib/live/invite";
import { guestStore, watchRows } from "../lib/live/page";
import { plannedMs, type RacePlan } from "../lib/live/spots";
import { emptyState, type CheckpointRow, type LiveState } from "../lib/live/supabase";
import type { TelemetryRow } from "../lib/live/telemetry";
import { fieldErr } from "./guest-prompt";
import { followRace, pageCourse } from "./live-estimate";
import { rowList, setText, type Row } from "./row-list";
import { turnstileWidget } from "./turnstile";

const ICON_X = '<svg class="ico" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"></path></svg>';
const HASH = "#einstellungen";
const CLOCK_MS = 60_000;
/** Reset and delete ask twice, like the legacy reset button. */
const ARM_MS = 4000;
/** The finish shows a time to read before the second tap. */
const FINISH_ARM_MS = 12_000;
/** Same tolerance as splitRows: a split this close to a point belongs to it. */
const MATCH_KM = 0.06;

/** So far (km) the measurements must show him on the course before the start button takes the mat from them. */
const START_RUN_KM = 0.1;

interface Defaults extends RacePlan {
  bib: string;
  block: string;
}

/** fromLink: the page was opened from the mail link. */
export async function startSettings(root: HTMLElement, db: SupabaseClient, fromLink: boolean): Promise<void> {
  const slug = root.dataset.slug!;
  const tz = root.dataset.tz || "Europe/Berlin";
  const defaults = JSON.parse(root.dataset.defaults!) as Defaults;
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;

  const loginForm = $<HTMLFormElement>("login-form");
  const mail = $<HTMLInputElement>("login-mail");
  const loginErr = $("login-err");
  const loginHint = $("login-hint");
  const captchaBox = $("login-captcha");
  const signedIn = $("signed-in");
  const who = $("who");
  const runBlock = $("run-block");
  const goBtn = $<HTMLButtonElement>("go-btn");
  const finBtn = $<HTMLButtonElement>("fin-btn");
  const undoBtn = $<HTMLButtonElement>("undo-btn");
  const resetBtn = $<HTMLButtonElement>("reset-btn");
  const runHint = $("run-hint");
  const runOld = $("run-old");
  const splitBlock = $("split-block");
  const splitForm = $<HTMLFormElement>("split-form");
  const splitKmSel = $<HTMLSelectElement>("split-km");
  const splitTime = $<HTMLInputElement>("split-time");
  const splitErr = $("split-err");
  const cpList = $("cp-list");
  const adminBlock = $("admin-block");
  const cfgForm = $<HTMLFormElement>("cfg-form");
  const cfgHint = $("cfg-hint");
  const cfgFields: Record<keyof SettingsInput, HTMLInputElement> = {
    runner: $("cfg-runner"),
    bib: $("cfg-bib"),
    block: $("cfg-block"),
    start: $("cfg-start"),
    target: $("cfg-target"),
  };
  const points = [...splitKmSel.options].map((o) => ({ km: Number(o.value), name: o.textContent ?? "" }));

  const live = followRace(slug, defaults);
  let state: LiveState = emptyState();
  let rows: TelemetryRow[] = [];
  let role: Role | null = null;
  let busy = false;
  let cfgDirty = false;

  let scrolled = false;
  function show(focus = false) {
    root.hidden = false;
    // SIGNED_IN comes again when the tab gets focus back, scroll only the first time.
    if (focus && !scrolled) {
      scrolled = true;
      root.scrollIntoView({ block: "start" });
    }
  }

  /** Hint or error in the same line, errors in the error colour. */
  function say(el: HTMLElement, text: string, error = false) {
    el.textContent = text;
    el.className = `${error ? "err" : "hint"} body-6`;
  }

  // ---------- sign-in ----------

  const siteKey = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined;
  // A magic link is always a new sign-in, so it needs a token whenever a site key is set (docs/tasks/057-claude-magiclink-captcha.md).
  const captcha = turnstileWidget(captchaBox, siteKey, (text) => fieldErr(mail, loginErr, text));
  // The script loads when Dima is about to log in, not when the page opens.
  mail.addEventListener("focus", () => captcha.mount());

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const email = checkEmail(mail.value);
    if ("error" in email) {
      fieldErr(mail, loginErr, email.error);
      mail.focus();
      return;
    }
    const hint = captchaHint({ siteKey, signedIn: false, widget: captcha.mounted(), token: captcha.token() });
    if (hint) {
      fieldErr(mail, loginErr, hint);
      // Covers a script that failed to load: the next tap tries again.
      captcha.mount();
      return;
    }
    busy = true;
    fieldErr(mail, loginErr, "");
    loginHint.hidden = true;
    const r = await sendMagicLink(db, email.email, loginRedirect(location), captcha.token());
    busy = false;
    // A token is good for one sign-in only.
    captcha.reset();
    if (r.error) {
      fieldErr(mail, loginErr, r.error);
      mail.focus();
      return;
    }
    loginHint.textContent = "Wenn die Adresse freigeschaltet ist, kommt gleich eine Mail mit dem Link.";
    loginHint.hidden = false;
  });

  $("logout").addEventListener("click", async () => {
    await db.auth.signOut();
    // Pinboard and spots hold the signed-in user too, a fresh page is the clean way back to guest.
    location.reload();
  });

  async function onSession(session: Session | null) {
    const user = session?.user;
    if (!user || user.is_anonymous) {
      role = null;
      signedIn.hidden = true;
      loginForm.hidden = false;
      return;
    }
    loginForm.hidden = true;
    signedIn.hidden = false;
    role = await loadRole(db, slug);
    // Guests with a Google account have a session too, the section is not for them (docs/tasks/081-claude-gaeste-push.md).
    if (role.admin || role.crew) show(fromLink);
    // Pinboard and spots show the same person.
    loadGuest(db).then((g) => g && guestStore(db).set(g));
    const email = user.email ?? "";
    who.textContent = role.admin
      ? `Angemeldet als ${email}, Admin.`
      : role.crew
        ? `Angemeldet als ${email}, Crew.`
        : `Angemeldet als ${email}. Diese Adresse darf bei diesem Rennen nichts ändern.`;
    const can = role.admin || role.crew;
    runBlock.hidden = !can;
    splitBlock.hidden = !can;
    adminBlock.hidden = !role.admin;
    if (role.admin) void showInvite();
    render();
  }

  function openFromHash() {
    if (location.hash !== HASH) return;
    // The section was hidden when the browser looked for the anchor, so scroll here.
    show(true);
    if (!loginForm.hidden) mail.focus();
  }
  window.addEventListener("hashchange", openFromHash);

  db.auth.getSession().then(({ data }) => {
    onSession(data.session);
    openFromHash();
  });
  // supabase-js warns against awaiting its own calls inside this callback, so the work runs a tick later.
  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(() => onSession(session), 0);
  });

  // ---------- start, finish, reset ----------

  function setBusy(on: boolean) {
    busy = on;
    render();
  }

  interface Times {
    start: string | null;
    finish: string | null;
    /** What the hint says once they are saved. */
    done: string;
  }
  const iso = (ms: number) => new Date(ms).toISOString();

  /** set_race_times replaces both values, so the new ones come from what the database has now. */
  async function run(next: (now: Omit<Times, "done">) => Times) {
    if (busy) return;
    setBusy(true);
    // Without a network the error takes some seconds: supabase-js tries the read again first.
    say(runHint, "Wird gespeichert.");
    const now = await loadRaceTimes(db, slug);
    const to = next(now);
    const r = now.error ? now : await setRaceTimes(db, slug, to.start, to.finish);
    setBusy(false);
    say(runHint, r.error ?? to.done, !!r.error);
  }

  /** Wall time in ms of the start mat according to watch or phone, null while they do not show it. */
  function startedAt(): number | null {
    const course = pageCourse();
    return course && startPass(rows, course, plannedMs(state.race, defaults) - START_SLACK_MS, START_RUN_KM);
  }

  // Pressed late the tap would move the start behind him: what watch or phone measured at the mat wins
  // (docs/decisions/2026-12-28-start-ziel-gemessen.md).
  goBtn.addEventListener("click", () => {
    const tap = Date.now();
    run((now) => {
      if (now.start) return { ...now, done: `Die Startzeit stand schon fest: ${fmtClockSec(Date.parse(now.start), tz)} Uhr.` };
      // Not before the read: a page that has just woken up is still loading the rows that show the mat.
      const measured = startedAt();
      return { start: iso(measured ?? tap), finish: null, done: measured ? `Startzeit aus den Messdaten übernommen: ${fmtClockSec(measured, tz)} Uhr.` : "Startzeit gesetzt. Viel Erfolg." };
    });
  });
  /** The first tap only asks, a second one within armMs runs it. `show` draws the button, asking or not. Returns what asks. */
  function askTwice(btn: HTMLButtonElement, show: (asking: boolean) => void, run: () => void, armMs = ARM_MS) {
    let timer = 0;
    const ask = (on: boolean) => {
      window.clearTimeout(timer);
      btn.toggleAttribute("data-armed", on);
      show(on);
      if (on) timer = window.setTimeout(() => ask(false), armMs);
    };
    btn.addEventListener("click", () => {
      const sure = btn.hasAttribute("data-armed");
      ask(!sure);
      if (sure) run();
    });
    return ask;
  }
  const measuredArrival = () => live.at(Date.now()).live?.arrivedAt ?? null;
  /** The arrival the first tap has shown, the second one saves it. */
  let arrivedAt: number | null = null;
  const askFinish = askTwice(
    finBtn,
    (asking) => {
      finBtn.textContent = asking ? "Wirklich im Ziel?" : "Ich bin im Ziel";
      if (!asking) return say(runHint, "");
      arrivedAt = measuredArrival();
      const start = state.race?.actual_start ? Date.parse(state.race.actual_start) : startedAt();
      const net = arrivedAt && start ? `, Zeit ${fmtDur((arrivedAt - start) / 1000)}` : "";
      say(runHint, arrivedAt ? `Nach den Messdaten warst du um ${fmtClockSec(arrivedAt, tz)} Uhr im Ziel${net}. Tipp nochmal, um das einzutragen.` : "Deine Ankunft ist noch nicht gemessen, oder die Messdaten laden noch. Tippst du nochmal, zählt dieser Moment.");
    },
    () => {
      // The rows load page by page. If they came in after the first tap, ask again with the measured time.
      if (!arrivedAt && measuredArrival()) return askFinish(true);
      const finish = iso(arrivedAt ?? Date.now());
      const measured = startedAt();
      run((now) =>
        now.finish
          ? { ...now, done: `Das Ziel stand schon fest: ${fmtClockSec(Date.parse(now.finish), tz)} Uhr.` }
          : { start: now.start ?? (measured ? iso(measured) : null), finish, done: "Im Ziel eingetragen." },
      );
    },
    FINISH_ARM_MS,
  );
  askTwice(
    undoBtn,
    (asking) => (undoBtn.textContent = asking ? "Wirklich zurücknehmen?" : "Ziel zurücknehmen"),
    () => run((now) => ({ ...now, finish: null, done: "Ziel zurückgenommen." })),
  );
  askTwice(
    resetBtn,
    (asking) => (resetBtn.textContent = asking ? "Wirklich zurücksetzen?" : "Start und Ziel zurücksetzen"),
    () => run(() => ({ start: null, finish: null, done: "Zurückgesetzt." })),
  );

  // ---------- official splits, for the admin also the sightings ----------

  splitForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const checked = checkSplit(splitKmSel.value, splitTime.value);
    if ("error" in checked) {
      fieldErr(splitTime, splitErr, checked.error);
      splitTime.focus();
      return;
    }
    setBusy(true);
    const r = await setSplit(db, slug, checked.km, checked.netSec);
    setBusy(false);
    fieldErr(splitTime, splitErr, r.error ?? "");
    if (!r.error) splitTime.value = "";
  });

  function splitRow(): Row<CheckpointRow> {
    let id = "";
    const li = document.createElement("li");
    const name = document.createElement("span");
    const time = document.createElement("span");
    time.className = "mono";
    const x = document.createElement("button");
    x.type = "button";
    x.className = "x button-sm";
    x.title = "Löschen";
    let what = "";
    const label = (asking: boolean) => x.setAttribute("aria-label", asking ? `Wirklich löschen? ${what}` : `${what} löschen`);
    const show = (asking: boolean) => {
      x.innerHTML = asking ? '<span class="ask">Wirklich löschen?</span>' : ICON_X; // fixed text and icon, no user input
      label(asking);
    };
    show(false);
    // Twice, because a new sighting moves the rows on: a tap could meet another one than the one it was meant for.
    // Not x.disabled while busy: a disabled button loses the focus.
    askTwice(x, show, async () => {
      if (busy) return;
      setBusy(true);
      const r = await deleteSplit(db, id);
      setBusy(false);
      fieldErr(splitTime, splitErr, r.error ?? "");
    });
    li.append(name, time, x);
    return {
      el: li,
      update(c) {
        id = c.id;
        if (c.src === "seen") {
          setText(name, `km ${fmtKm(c.km)}`);
          setText(time, `gesehen von ${c.author_name}, ${fmtClock(Date.parse(c.seen_at ?? c.created_at), tz)}`);
          what = `Sichtung von ${c.author_name} bei km ${fmtKm(c.km)}`;
        } else {
          setText(name, points.find((p) => Math.abs(p.km - c.km) < MATCH_KM)?.name ?? `km ${c.km}`);
          setText(time, c.net_sec ? fmtDur(c.net_sec) : "·");
          what = `Zeit bei ${name.textContent}`;
        }
        label(x.hasAttribute("data-armed"));
      },
    };
  }
  const noSplits = document.createElement("li");
  noSplits.className = "none";
  noSplits.textContent = "Noch keine offiziellen Zeiten eingetragen.";
  const drawSplits = rowList(cpList, splitRow, noSplits, $("split-add-h"));

  // ---------- race settings, admin only ----------

  function fillCfg() {
    if (cfgDirty) return;
    const r = state.race;
    cfgFields.runner.value = r?.runner_name || "Dima";
    cfgFields.bib.value = r?.bib ?? defaults.bib;
    cfgFields.block.value = r?.start_block ?? defaults.block;
    cfgFields.start.value = isoToLocal(r?.planned_start ?? defaults.plannedStart, tz);
    cfgFields.target.value = fmtDur(r?.target_sec || defaults.targetSec);
  }

  cfgForm.addEventListener("input", () => (cfgDirty = true));
  cfgForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const input = Object.fromEntries(Object.entries(cfgFields).map(([k, el]) => [k, el.value])) as unknown as SettingsInput;
    const checked = checkSettings(input, tz);
    const errors = "errors" in checked ? checked.errors : {};
    for (const [k, el] of Object.entries(cfgFields)) fieldErr(el, $(`${el.id}-err`), errors[k as keyof SettingsInput] ?? "");
    say(cfgHint, "");
    if ("errors" in checked) {
      const first = Object.keys(checked.errors)[0] as keyof SettingsInput;
      cfgFields[first].focus();
      return;
    }
    setBusy(true);
    const r = await saveSettings(db, slug, checked.row);
    setBusy(false);
    if (r.error) {
      say(cfgHint, r.error, true);
      return;
    }
    cfgDirty = false;
    say(cfgHint, "Gespeichert.");
  });

  // ---------- invite link (docs/decisions/2026-12-28-einladungslink.md) ----------

  const inviteHint = $("invite-hint");
  const inviteInput = $<HTMLInputElement>("invite-link");
  const inviteCopy = $<HTMLButtonElement>("invite-copy");
  const inviteNew = $<HTMLButtonElement>("invite-new");
  const INVITE_ON = "Nur wer diesen Link öffnet, kann auf die Pinnwand schreiben und Spots setzen. Lesen können alle.";
  const INVITE_OFF = "Gerade kann jeder schreiben, der die Seite öffnet. Mit einem Einladungslink können es nur noch die, denen du ihn schickst.";
  let inviteCode: string | null = null;

  function drawInvite(hint: string, error = false) {
    $("invite-field").hidden = inviteCopy.hidden = !inviteCode;
    inviteInput.value = inviteCode ? inviteLink(location.origin, slug, inviteCode) : "";
    say(inviteHint, hint, error);
  }

  async function showInvite() {
    const r = await loadInvite(db, slug);
    // Without an answer no button: a new link would end one that is already out.
    if ("error" in r) return drawInvite(r.error, true);
    inviteCode = r.code;
    inviteNew.hidden = false;
    drawNew(false);
    drawInvite(inviteCode ? INVITE_ON : INVITE_OFF);
  }

  const drawNew = (asking: boolean) => {
    inviteNew.textContent = !inviteCode ? "Einladungslink erstellen" : asking ? "Wirklich ersetzen?" : "Neuen Link erstellen";
    if (inviteCode) say(inviteHint, asking ? "Der alte Link gilt dann nicht mehr. Auch wer schon schreiben konnte, braucht den neuen." : INVITE_ON);
  };
  async function createInvite() {
    if (busy) return;
    setBusy(true);
    const r = await newInvite(db, slug);
    setBusy(false);
    if ("error" in r) return say(inviteHint, r.error, true);
    inviteCode = r.code;
    drawNew(false);
    drawInvite(INVITE_ON);
  }
  const askNew = askTwice(inviteNew, drawNew, () => void createInvite());
  // The first link ends nothing, so it needs no second tap.
  inviteNew.addEventListener("click", () => {
    if (inviteCode || !inviteNew.hasAttribute("data-armed")) return;
    askNew(false);
    void createInvite();
  });
  inviteCopy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(inviteInput.value);
      say(inviteHint, "Link kopiert.");
    } catch {
      inviteInput.select();
      say(inviteHint, "Kopieren ging nicht. Der Link ist markiert, kopier ihn von Hand.", true);
    }
  });

  // ---------- state ----------

  /** What depends on the clock too: the section can stay open for hours. */
  function showByClock() {
    runOld.hidden = !startExpired(state.race, Date.now());
    finBtn.disabled = busy || !canFinish(state.race, Date.now());
    // Another button was pressed, or the finish came from elsewhere.
    if (finBtn.disabled && finBtn.hasAttribute("data-armed")) askFinish(false);
  }

  function render() {
    const race = state.race;
    showByClock();
    // Once started, a stray tap would move the start and clear the finish. Reset first, it asks twice.
    goBtn.disabled = busy || !race || !!race.actual_start || !!race.finished_at;
    undoBtn.hidden = !race?.finished_at;
    undoBtn.disabled = busy;
    resetBtn.disabled = busy || !race || (!race.actual_start && !race.finished_at);
    for (const b of root.querySelectorAll<HTMLButtonElement>("form button[type=submit]")) b.disabled = busy;
    drawSplits(deletableCheckpoints(state.checkpoints, role));
    if (role?.admin) fillCfg();
  }

  live.watch(db, (s) => {
    state = s;
    render();
  });
  watchRows(db, slug, (r) => (rows = r));
  render();
  window.setInterval(showByClock, CLOCK_MS);
}
