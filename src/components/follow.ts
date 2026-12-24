// Browser side of Follow.astro (docs/tasks/081-claude-gaeste-push.md).
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { loginRedirect } from "../lib/live/admin";
import { ensureSession } from "../lib/live/guest";
import { goToGoogle, type googleReturn } from "../lib/live/google";
import { hasPush, pushSupport, removePush, savePush } from "../lib/live/push";
import { turnstileWidget } from "./turnstile";

const SW = "/sw.js";
/** How long the switch waits for the bot check. Turnstile may ask for a tap. */
const CAPTCHA_WAIT_MS = 60_000;
const LOGIN_FAILED = "Die Anmeldung hat nicht geklappt. Bitte nochmal versuchen.";

function say(el: HTMLElement, text: string, error = false) {
  el.textContent = text;
  el.className = `${error ? "err" : "hint"} body-6`;
}

export function startFollow(root: HTMLElement, client: SupabaseClient, back: ReturnType<typeof googleReturn>): void {
  if (root.querySelector("#push-card")) startPush(root, client);
  if (root.querySelector("#google-card")) startGoogle(root, client, back);
}

function startPush(root: HTMLElement, db: SupabaseClient) {
  const slug = root.dataset.slug!;
  const runner = root.dataset.runner!;
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const text = $("push-text");
  const btn = $<HTMLButtonElement>("push-btn");
  const hint = $("push-hint");
  const siteKey = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined;
  let captchaError = "";
  const captcha = turnstileWidget($("push-captcha"), siteKey, (t) => (captchaError = t));
  const off = text.textContent!;
  let on = false;

  const support = pushSupport({
    push: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    standalone: matchMedia("(display-mode: standalone)").matches,
  });
  if (support !== "ok") {
    text.textContent = support === "homescreen" ? `Beim Start, alle 5 km und im Ziel, sobald ${runner} den Start gedrückt hat. Auf dem iPhone und iPad geht das nur über den Home-Bildschirm:` : "Dein Browser kann keine Meldungen empfangen. Probier es mit einem anderen.";
    $("push-ios").hidden = support !== "homescreen";
    return;
  }

  function render() {
    text.textContent = on ? `Meldungen sind an. Die nächste kommt, sobald ${runner} einen Meilenstein erreicht.` : off;
    btn.textContent = on ? "Meldungen ausschalten" : "Meldungen einschalten";
    btn.classList.toggle("primary", !on);
    btn.hidden = false;
  }

  /** The subscription of this browser. A service worker exists only after someone switched the messages on. */
  const current = async () => (await (await navigator.serviceWorker.getRegistration(SW))?.pushManager.getSubscription()) ?? null;

  async function subscribe(): Promise<PushSubscription> {
    await navigator.serviceWorker.register(SW);
    const { pushManager } = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: root.dataset.key! };
    try {
      return await pushManager.subscribe(options);
    } catch (e) {
      // Left over from an older key.
      const old = await pushManager.getSubscription();
      if (!old) throw e;
      await old.unsubscribe();
      return pushManager.subscribe(options);
    }
  }

  /** Token for a new guest account, undefined without a site key or when a session is there already. */
  async function captchaToken(): Promise<string | undefined | null> {
    if (!siteKey || (await db.auth.getSession()).data.session) return undefined;
    captchaError = "";
    captcha.mount();
    say(hint, "Kurze Prüfung gegen Bots.");
    for (const end = Date.now() + CAPTCHA_WAIT_MS; !captchaError && Date.now() < end; await new Promise((r) => setTimeout(r, 200))) {
      if (captcha.token()) return captcha.token();
    }
    return null;
  }

  async function switchOn(): Promise<string> {
    // First thing after the tap: browsers show the question only then.
    if ((await Notification.requestPermission()) !== "granted") return "Meldungen sind für diese Seite gesperrt. Erlaub sie in den Einstellungen deines Browsers.";
    const sub = await subscribe();
    const token = await captchaToken();
    if (token === null) return captchaError || "Die Prüfung gegen Bots hat nicht geklappt. Bitte nochmal versuchen.";
    const session = await ensureSession(db, token);
    captcha.reset();
    if ("error" in session) return session.error;
    return (await savePush(db, slug, sub)).error ?? "";
  }

  async function switchOff(): Promise<string> {
    const sub = await current();
    // The subscription of the browser stays, another race may use it.
    return sub ? ((await removePush(db, slug, sub.endpoint)).error ?? "") : "";
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    say(hint, "");
    let error: string;
    try {
      error = await (on ? switchOff() : switchOn());
    } catch {
      error = "Das hat nicht geklappt. Bitte nochmal versuchen.";
    }
    btn.disabled = false;
    say(hint, error, !!error);
    if (error) return;
    on = !on;
    render();
  });

  // Tapped message while the page is open, see public/sw.js.
  navigator.serviceWorker.addEventListener("message", (e) => {
    const hash = (e.data as { hash?: string } | null)?.hash;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  });

  current()
    .then(async (sub) => (on = !!sub && Notification.permission === "granted" && (await hasPush(db, slug, sub.endpoint))))
    .catch(() => {})
    .finally(render);
}

function startGoogle(root: HTMLElement, db: SupabaseClient, back: ReturnType<typeof googleReturn>) {
  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const text = $("google-text");
  const btn = $<HTMLButtonElement>("google-btn");
  const hint = $("google-hint");
  const invite = text.textContent!;
  let email: string | null = null;

  function onSession(session: Session | null) {
    const user = session?.user;
    email = user && !user.is_anonymous ? (user.email ?? "") : null;
    text.textContent = email == null ? invite : `Angemeldet als ${email}.`;
    btn.textContent = email == null ? "Mit Google anmelden" : "Abmelden";
    btn.hidden = false;
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    if (email != null) {
      await db.auth.signOut();
      // Same way back to a guest as in the settings.
      location.reload();
      return;
    }
    const { failed } = await goToGoogle(db, loginRedirect(location), back === "known");
    if (!failed) return;
    btn.disabled = false;
    say(hint, LOGIN_FAILED, true);
  });

  if (back) root.scrollIntoView({ block: "start" });
  if (back === "known") say(hint, "Dein Google-Konto ist hier schon bekannt. Tipp noch einmal auf den Knopf, dann bist du angemeldet.");
  if (back === "failed") say(hint, LOGIN_FAILED, true);
  db.auth.getSession().then(({ data }) => onSession(data.session));
  // Not every event: the token refresh comes every hour. The work runs a tick later, see settings.ts.
  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(() => onSession(session), 0);
  });
}
