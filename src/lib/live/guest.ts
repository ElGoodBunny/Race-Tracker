// Guests and the pinboard (docs/tasks/024-claude-pinnwand-gast.md).
// Reading needs no account. The anonymous sign-in happens on the first write, together with the name
// (docs/decisions/2026-11-12-architektur.md, point 2). Author name and id are set by the database, never by the client.
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText } from "./errors";
import { fmtKm } from "../format";
import { written, type LiveState } from "./supabase";

/** Same limits as the checks on profiles.display_name and messages.body. */
export const NAME_MAX = 30;
export const BODY_MAX = 200;
/** Quick messages from the legacy page. */
export const QUICK = ["Lauf, Dima!", "Du fliegst!", "Wir warten an der Strecke", "Durchziehen, fast geschafft!"];
/** The same after the race. */
export const QUICK_DONE = ["Glückwunsch, Dima!", "Stark gelaufen!", "Was für ein Rennen!"];

export interface Guest {
  id: string;
  /** null: signed in, but the name was never saved. */
  name: string | null;
}
type Result = { error?: string };

export function checkName(raw: string): { name: string } | { error: string } {
  const name = raw.trim();
  if (!name) return { error: "Gib deinen Namen ein." };
  if (name.length > NAME_MAX) return { error: `Höchstens ${NAME_MAX} Zeichen.` };
  return { name };
}

/** null: nothing to send. Longer text is cut like in the legacy page. */
export function checkBody(raw: string): string | null {
  const body = raw.trim();
  return body ? body.slice(0, BODY_MAX) : null;
}

/** The guest of an existing session. Never signs in. */
export async function loadGuest(client: SupabaseClient): Promise<Guest | null> {
  const { data } = await client.auth.getSession();
  const id = data.session?.user.id;
  if (!id) return null;
  const { data: row } = await client.from("profiles").select("display_name").eq("id", id).maybeSingle();
  return { id, name: (row as { display_name?: string } | null)?.display_name ?? null };
}

/**
 * Why the guest form must not go out yet, or null. A new sign-in without a token is refused by Supabase as soon as
 * a site key is set, so this asks for the site key, not for the widget (docs/tasks/051-claude-turnstile.md).
 */
export function captchaHint(s: { siteKey?: string; signedIn: boolean; widget: boolean; token?: string }): string | null {
  if (!s.siteKey || s.signedIn || s.token) return null;
  return s.widget ? "Bestätig kurz unten, dass du kein Bot bist." : "Die Prüfung gegen Bots lädt noch. Tipp gleich nochmal.";
}

/** The id of the session, signs in anonymously if there is none yet. */
export async function ensureSession(client: SupabaseClient, captchaToken?: string): Promise<{ id: string } | { error: string }> {
  const { data, error } = await client.auth.getSession();
  if (data.session) return { id: data.session.user.id };
  // The stored session could not be renewed now. A new account would replace it, and nobody could delete the entries of
  // the old one any more. If the server refused it for good, supabase-js has dropped it and the next try signs in.
  if (error) return { error: errorText(error) };
  const res = await client.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined);
  if (res.error || !res.data.session) return { error: errorText(res.error) };
  return { id: res.data.session.user.id };
}

/**
 * 48 hours after the race the database deletes the accounts of the guests (docs/decisions/2027-01-01-loeschfrist.md), and
 * a page that is still open goes on with the old one. The page knows a name but the database no profile: then the session
 * goes, guestStore forgets the guest, and the page asks for the name and signs in again.
 */
export async function dropGoneGuest(client: SupabaseClient, error: { message: string } | null): Promise<void> {
  if (error?.message === "profile required") await client.auth.signOut({ scope: "local" });
}

/** Signs in anonymously if there is no session yet, then saves the name. */
export async function becomeGuest(client: SupabaseClient, name: string, captchaToken?: string): Promise<{ guest: Guest } | { error: string }> {
  const session = await ensureSession(client, captchaToken);
  if ("error" in session) return session;
  const { id } = session;
  const { error } = await client.from("profiles").upsert({ id, display_name: name });
  // No account behind the session any more, see dropGoneGuest. The next try gets a new one.
  if (error?.code === "23503") await client.auth.signOut({ scope: "local" });
  if (error) return { error: errorText(error) };
  return { guest: { id, name } };
}

export async function postMessage(client: SupabaseClient, slug: string, body: string): Promise<Result> {
  const { error } = await client.from("messages").insert({ race_slug: slug, body });
  await dropGoneGuest(client, error);
  return written(error);
}

export async function deleteMessage(client: SupabaseClient, id: string): Promise<Result> {
  const { error } = await client.from("messages").delete().eq("id", id);
  return written(error);
}

export interface FeedItem {
  id: string;
  kind: "msg" | "seen";
  name: string;
  at: number;
  text: string;
  mine: boolean;
}

/** Messages and sightings, newest first. Official splits belong in the split table, not here. */
export function feed(state: LiveState, me: string | null): FeedItem[] {
  const msgs: FeedItem[] = state.messages.map((m) => ({ id: m.id, kind: "msg", name: m.author_name, at: Date.parse(m.created_at), text: m.body, mine: !!me && m.created_by === me }));
  const seen: FeedItem[] = state.checkpoints
    .filter((c) => c.src === "seen")
    .map((c) => ({ id: c.id, kind: "seen", name: c.author_name, at: Date.parse(c.seen_at ?? c.created_at), text: `Gesehen bei km ${fmtKm(c.km)}`, mine: !!me && c.created_by === me }));
  return [...msgs, ...seen].sort((a, b) => b.at - a.at);
}
