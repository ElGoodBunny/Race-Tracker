// Browser side of the pinboard (docs/tasks/024-claude-pinnwand-gast.md). Everything users write goes out via textContent.
import { loadSupabase, supabaseStuck } from "../lib/supabase";
import { NAME_FIRST } from "../lib/live/errors";
import { emptyState, type LiveState } from "../lib/live/supabase";
import { QUICK, QUICK_DONE, checkBody, deleteMessage, feed, postMessage, type FeedItem } from "../lib/live/guest";
import { deleteSighting } from "../lib/live/seen";
import { guestStore, mayWrite, watchRace } from "../lib/live/page";
import { fmtClock, fmtDay } from "../lib/format";
import { fieldErr, guestPrompt } from "./guest-prompt";
import { rowList, setText, type Row } from "./row-list";

const ICON_X = '<svg class="ico" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"></path></svg>';
/** Without rows and without an answer. */
const UNREACHABLE = "Die Nachrichten sind gerade nicht erreichbar. Sie kommen von selbst, sobald die Verbindung wieder steht.";

export async function startPinboard(root: HTMLElement): Promise<void> {
  const slug = root.dataset.slug!;
  const tz = root.dataset.tz || "Europe/Berlin";
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const board = $("board");
  const msgForm = $<HTMLFormElement>("msg-form");
  const msgText = $<HTMLInputElement>("msg-text");
  const msgErr = $("msg-err");
  const quick = $("quick");
  const hint = $("board-hint");

  /** The line from Pinboard.astro, it stands there as long as there are no messages. */
  const none = board.querySelector<HTMLElement>(".empty")!;
  void supabaseStuck.then(() => setText(none, UNREACHABLE));
  const client = await loadSupabase();
  if (!client) {
    none.textContent = "Die Pinnwand ist gerade nicht erreichbar.";
    return;
  }
  const db = client;
  const guests = guestStore(db);

  let state: LiveState = emptyState();
  let busy = false;
  /** Came without the invite link: reading only (docs/decisions/2026-12-28-einladungslink.md). */
  let locked = false;

  function row(): Row<FeedItem> {
    let item: FeedItem;
    const d = document.createElement("div");
    const h = document.createElement("div");
    h.className = "h";
    const b = document.createElement("b");
    const sp = document.createElement("span");
    sp.className = "caption-5";
    const x = document.createElement("button");
    x.type = "button";
    x.className = "x";
    x.innerHTML = ICON_X; // fixed icon, no user input
    x.onclick = async () => {
      const r = await (item.kind === "seen" ? deleteSighting(db, item.id) : deleteMessage(db, item.id));
      fieldErr(msgText, msgErr, r.error ?? "");
    };
    h.append(b, sp, x);
    const t = document.createElement("div");
    t.className = "t";
    d.append(h, t);
    return {
      el: d,
      update(m) {
        item = m;
        d.className = `msg body-5${m.kind === "seen" ? " seen" : ""}`;
        setText(b, m.mine ? "Du" : m.name);
        setText(sp, `${fmtDay(m.at, tz)} ${fmtClock(m.at, tz)}`);
        const label = m.kind === "seen" ? "Sichtung löschen" : "Nachricht löschen";
        x.hidden = !m.mine;
        x.setAttribute("aria-label", label);
        x.title = label;
        setText(t, m.text);
      },
    };
  }
  const drawBoard = rowList(board, row, none, $("board-h"));

  function render() {
    const items = feed(state, guests.get()?.id ?? null);
    const offline = state.status === "offline";
    const down = offline && items.length > 0;
    hint.hidden = !down && !locked;
    setText(hint, down ? "Keine Verbindung. Neue Nachrichten erscheinen, sobald du wieder Netz hast." : "Zum Schreiben brauchst du den Einladungslink von mir.");
    setText(none, state.status === "loading" ? "Pinnwand lädt." : offline ? UNREACHABLE : locked ? "Noch ruhig hier." : "Noch ruhig hier. Schreib mir was.");
    drawBoard(items);
  }

  const prompt = guestPrompt($<HTMLFormElement>("board-guest"), db, setBusy);

  function setBusy(on: boolean) {
    busy = on;
    root.querySelectorAll<HTMLButtonElement>("form button, #quick button").forEach((b) => (b.disabled = on));
  }

  async function send(raw: string) {
    if (busy) return;
    const body = checkBody(raw);
    if (!body) return;
    fieldErr(msgText, msgErr, "");
    if (!guests.get()?.name) {
      prompt.open(() => send(body));
      return;
    }
    setBusy(true);
    const r = await postMessage(db, slug, body);
    setBusy(false);
    // The page knows a name, the database does not: the account may be gone, see becomeGuest.
    if (r.error === NAME_FIRST) return prompt.open(() => send(body));
    if (r.error) return fieldErr(msgText, msgErr, r.error);
    if (msgText.value.trim() === body || checkBody(msgText.value) === body) msgText.value = "";
  }

  msgForm.addEventListener("submit", (e) => {
    e.preventDefault();
    send(msgText.value);
  });

  for (const q of root.dataset.done === undefined ? QUICK : QUICK_DONE) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn small button-sm";
    b.textContent = q;
    b.onclick = () => send(q);
    quick.append(b);
  }

  void mayWrite(db, slug).then((ok) => {
    locked = !ok;
    msgForm.hidden = quick.hidden = locked;
    render();
  });
  guests.on(render);
  guests.load().catch(() => {});
  watchRace(db, slug, (s) => {
    state = s;
    render();
  });
}
