// Turnstile widget shared by the guest sign-in (GuestPrompt) and Dima's login (Settings), docs/tasks/057-claude-magiclink-captcha.md.
// The script comes from Cloudflare and loads only on the first write or login, never on page load (docs/decisions/2026-11-25-turnstile.md).

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let turnstileLoad: Promise<Turnstile> | null = null;
export function loadTurnstile(): Promise<Turnstile> {
  turnstileLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = TURNSTILE_SRC;
    s.async = true;
    // A failed load is forgotten, so the next try loads again without reloading the page.
    const fail = (why: string) => {
      turnstileLoad = null;
      s.remove();
      reject(new Error(why));
    };
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : fail("turnstile missing"));
    s.onerror = () => fail("turnstile failed");
    document.head.append(s);
  });
  return turnstileLoad;
}

export interface TurnstileWidget {
  /** Loads the script and renders the widget once. Without a site key it does nothing. Safe to call again after a failed load. */
  mount(): void;
  mounted(): boolean;
  token(): string | undefined;
  /** A token is good for one sign-in only. */
  reset(): void;
}

/** `onError` gets the text for the field. `load` is there for the tests. */
export function turnstileWidget(box: HTMLElement, siteKey: string | undefined, onError: (text: string) => void, load: () => Promise<Turnstile> = loadTurnstile): TurnstileWidget {
  let ts: Turnstile | null = null;
  let id: string | null = null;
  let token: string | undefined;
  let loading = false;

  return {
    mount() {
      if (!siteKey || id || loading) return;
      loading = true;
      load()
        .then((t) => {
          if (id) return;
          ts = t;
          id = t.render(box, {
            sitekey: siteKey,
            language: "de",
            theme: "auto",
            appearance: "interaction-only",
            callback: (tok: string) => (token = tok),
            "expired-callback": () => (token = undefined),
            // The code says why (https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/).
            "error-callback": (code: string) => {
              token = undefined;
              onError(`Die Prüfung gegen Bots hat nicht geklappt (Code ${code}). Lad die Seite neu und versuch es nochmal.`);
              return true;
            },
          });
        })
        .catch(() => onError("Die Prüfung gegen Bots lädt nicht. Prüf deine Verbindung."))
        .finally(() => (loading = false));
    },
    mounted: () => !!id,
    token: () => token,
    reset() {
      if (ts && id) ts.reset(id);
      token = undefined;
    },
  };
}
