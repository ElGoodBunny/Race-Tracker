// Browser side of GuestPrompt.astro: asks for the name on the first write and signs in anonymously with Turnstile
// (docs/tasks/024-claude-pinnwand-gast.md). Pinboard and spots each have one, the guest is shared through guestStore.
import type { SupabaseClient } from "@supabase/supabase-js";
import { becomeGuest, captchaHint, checkName, type Guest } from "../lib/live/guest";
import { guestStore, mayWrite } from "../lib/live/page";
import { turnstileWidget } from "./turnstile";

/** Shows an error under a field and marks it, or clears both. */
export function fieldErr(input: HTMLInputElement, box: HTMLElement, text: string) {
  box.textContent = text;
  box.hidden = !text;
  input.setAttribute("aria-invalid", text ? "true" : "false");
}

export interface GuestPrompt {
  /** Opens the form. `then` runs once the guest has a name. */
  open(then: (g: Guest) => void): void;
  close(): void;
}

/**
 * Wires one GuestPrompt.astro form. `setBusy` locks the buttons of the section while the sign-in runs.
 * The token is asked for only on a new sign-in: a guest who has a session but no name gets no second account.
 */
export function guestPrompt(form: HTMLFormElement, db: SupabaseClient, setBusy: (on: boolean) => void): GuestPrompt {
  const input = form.querySelector<HTMLInputElement>(".guest-name")!;
  const err = form.querySelector<HTMLElement>(".name-err")!;
  const captchaBox = form.querySelector<HTMLElement>(".captcha")!;
  const store = guestStore(db);
  const siteKey = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined;
  const captcha = turnstileWidget(captchaBox, siteKey, (text) => fieldErr(input, err, text));
  let next: ((g: Guest) => void) | null = null;
  let busy = false;

  store.on((g) => {
    if (g?.name && !input.value) input.value = g.name;
  });

  function close() {
    form.hidden = true;
    next = null;
    fieldErr(input, err, "");
  }

  function open(then: (g: Guest) => void) {
    next = then;
    form.hidden = false;
    const name = store.get()?.name;
    if (name && !input.value) input.value = name;
    input.focus();
    captcha.mount();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const checked = checkName(input.value);
    if ("error" in checked) {
      fieldErr(input, err, checked.error);
      input.focus();
      return;
    }
    const hint = captchaHint({ siteKey, signedIn: !!store.get(), widget: captcha.mounted(), token: captcha.token() });
    if (hint) {
      fieldErr(input, err, hint);
      // Covers a script that failed to load: the next tap tries again.
      captcha.mount();
      return;
    }
    fieldErr(input, err, "");
    busy = true;
    setBusy(true);
    const r = await becomeGuest(db, checked.name, captcha.token());
    // The new account joins with the code of the invite link before the entry goes out.
    if ("guest" in r) await mayWrite(db, form.closest<HTMLElement>("[data-slug]")!.dataset.slug!);
    busy = false;
    setBusy(false);
    if ("error" in r) {
      // A token is good for one sign-in only.
      captcha.reset();
      fieldErr(input, err, r.error);
      return;
    }
    const then = next;
    store.set(r.guest);
    close();
    then?.(r.guest);
  });

  form.querySelector(".name-cancel")!.addEventListener("click", close);
  return { open, close };
}
