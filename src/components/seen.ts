// Browser side of Seen.astro (docs/tasks/026-claude-gesehen.md). Same guest and same connection as pinboard and spots.
// Only for admins and crew with an own spot near the runner. That decides what is shown, the database decides who may write.
import { fmtKm } from "../lib/format";
import { loadRole } from "../lib/live/admin";
import { guestStore } from "../lib/live/page";
import { reportSeen, sightingKm } from "../lib/live/seen";
import { isMine, type RacePlan } from "../lib/live/spots";
import { emptyState, type LiveState } from "../lib/live/supabase";
import { loadSupabase } from "../lib/supabase";
import { guestPrompt } from "./guest-prompt";
import { followRace } from "./live-estimate";

/** The legacy page checked every 15 s whether the button shows. */
const REFRESH_MS = 15_000;

export async function startSeen(root: HTMLElement): Promise<void> {
  const client = await loadSupabase();
  if (!client) return;
  const db = client;
  const slug = root.dataset.slug!;
  const plan = JSON.parse(root.dataset.plan!) as RacePlan;
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const btn = $<HTMLButtonElement>("seen-btn");
  const hint = $("seen-hint");
  const err = $("seen-err");
  const guests = guestStore(db);
  let state: LiveState = emptyState();
  const live = followRace(slug, plan);
  let busy = false;
  /** Id of the admin or crew member signed in here. */
  let reporter: string | null = null;

  /** null while the button is hidden. Computed at the moment of the report, the name prompt can take a while. */
  function currentKm(): number | null {
    const me = guests.get()?.id;
    if (!me || me !== reporter) return null;
    return sightingKm(live.at(Date.now()), state.spots.filter((s) => isMine(s, me)));
  }

  function render() {
    root.hidden = state.status === "loading" || currentKm() == null;
  }

  async function checkRole() {
    const { data } = await db.auth.getSession();
    const user = data.session?.user;
    // Anonymous guests are never crew, so most visitors cost no request.
    if (!user || user.is_anonymous) reporter = null;
    else if (user.id !== reporter) {
      const role = await loadRole(db, slug);
      reporter = role.admin || role.crew ? user.id : null;
    }
    render();
  }

  function setBusy(on: boolean) {
    busy = on;
    root.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = on));
  }

  function showErr(text: string) {
    err.textContent = text;
    err.hidden = !text;
  }

  async function report() {
    if (busy) return;
    if (!guests.get()?.name) {
      prompt.open(() => report());
      return;
    }
    const km = currentKm();
    if (km == null) return render();
    showErr("");
    setBusy(true);
    const r = await reportSeen(db, slug, km);
    setBusy(false);
    if (r.error) return showErr(r.error);
    hint.textContent = `Danke, Sichtung bei km ${fmtKm(km)} gespeichert.`;
  }

  const prompt = guestPrompt($<HTMLFormElement>("seen-guest"), db, setBusy);
  btn.addEventListener("click", () => report());

  guests.on(() => void checkRole());
  guests.load().catch(() => {});
  live.watch(db, (s) => {
    state = s;
    render();
  });
  window.setInterval(render, REFRESH_MS);
}
