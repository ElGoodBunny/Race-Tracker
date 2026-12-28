// The invite link of a race (docs/decisions/2026-12-28-einladungslink.md): /<race>#einladung=<code>.
// The code only opens the forms here. Who may write is decided by the database (is_invited).
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText } from "./errors";

const PARAM = "einladung";
const key = (slug: string) => `einladung:${slug}`;

export const inviteLink = (origin: string, slug: string, code: string) => `${origin}/${slug}#${PARAM}=${code}`;

export function codeFromHash(hash: string): string | null {
  return new RegExp(`^#${PARAM}=([0-9a-f]{20,64})$`).exec(hash)?.[1] ?? null;
}

/** Private windows can refuse the storage. The code then lives as long as the page. */
let held: string | null = null;

/** Keeps the code for the next visit and takes it out of the address, so a shared address or a screenshot does not pass it on. */
function takeCode(slug: string): string | null {
  const fresh = codeFromHash(location.hash);
  if (fresh) {
    held = fresh;
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  try {
    if (fresh) localStorage.setItem(key(slug), fresh);
    return held ?? localStorage.getItem(key(slug));
  } catch {
    return held;
  }
}

/**
 * May this visitor write in the race? With a session the code also joins, so call it again after the sign-in.
 * Only a clear no from the database locks the forms: without an answer they stay, and the write shows its own error.
 */
export async function mayWrite(client: SupabaseClient, slug: string): Promise<boolean> {
  const { data, error } = await client.rpc("redeem_invite", { slug, invite: takeCode(slug) });
  return !!error || data !== false;
}

export async function loadInvite(client: SupabaseClient, slug: string): Promise<{ code: string | null } | { error: string }> {
  const { data, error } = await client.rpc("invite_code", { slug });
  return error ? { error: errorText(error) } : { code: (data as string | null) ?? null };
}

/** The old link and everybody who came with it lose the right to write. */
export async function newInvite(client: SupabaseClient, slug: string): Promise<{ code: string } | { error: string }> {
  const { data, error } = await client.rpc("new_invite", { slug });
  return error || typeof data !== "string" ? { error: errorText(error) } : { code: data };
}
