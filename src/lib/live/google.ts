// Google sign-in for guests (docs/tasks/081-claude-gaeste-push.md). Voluntary: writing works without it.
import type { SupabaseClient } from "@supabase/supabase-js";

/** What Supabase put into the address on the way back from Google. Read it before supabase-js clears the hash. */
export function googleReturn(loc: Pick<Location, "hash" | "search">): "ok" | "known" | "failed" | null {
  const p = new URLSearchParams(`${loc.search.slice(1)}&${loc.hash.slice(1)}`);
  // email_exists: the address belongs to an account with a sign-in by mail, such as the crew.
  if (["identity_already_exists", "email_exists"].includes(p.get("error_code") ?? "")) return "known";
  if (p.has("error")) return "failed";
  return p.has("provider_token") ? "ok" : null;
}

/**
 * Leaves the page for Google. A guest who already wrote something keeps the account, so the posts stay theirs.
 * `known`: this Google account has an account of its own from another device, then only a plain sign-in works.
 */
export async function goToGoogle(client: SupabaseClient, redirectTo: string, known: boolean): Promise<{ failed: boolean }> {
  const { data, error: noSession } = await client.auth.getSession();
  // Same as in ensureSession: the stored session could not be renewed now, a plain sign-in would replace the guest account.
  if (noSession && !known) return { failed: true };
  const credentials = { provider: "google" as const, options: { redirectTo } };
  const { error } = data.session?.user.is_anonymous && !known ? await client.auth.linkIdentity(credentials) : await client.auth.signInWithOAuth(credentials);
  return { failed: !!error };
}
