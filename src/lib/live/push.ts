// Push messages at milestones, browser side (docs/tasks/081-claude-gaeste-push.md).
// The database stores one row per device and race, supabase/functions/milestones sends.
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorText } from "./errors";

type Result = { error?: string };

/** "homescreen": Safari on iPhone and iPad allows push only for a page on the home screen. */
export type PushSupport = "ok" | "homescreen" | "none";

export function pushSupport(e: { push: boolean; userAgent: string; touchPoints: number; standalone: boolean }): PushSupport {
  if (e.push) return "ok";
  // iPadOS calls itself a Mac, but no Mac has a touch screen.
  const ios = /iPhone|iPad|iPod/.test(e.userAgent) || (/Macintosh/.test(e.userAgent) && e.touchPoints > 1);
  return ios && !e.standalone ? "homescreen" : "none";
}

/** The parts of a browser subscription save_push takes, null when the browser left something out. */
export function pushKeys(sub: Pick<PushSubscription, "toJSON">): { endpoint: string; p256dh: string; auth: string } | null {
  const { endpoint, keys } = sub.toJSON();
  return endpoint && keys?.p256dh && keys.auth ? { endpoint, p256dh: keys.p256dh, auth: keys.auth } : null;
}

export async function savePush(client: SupabaseClient, slug: string, sub: Pick<PushSubscription, "toJSON">): Promise<Result> {
  const keys = pushKeys(sub);
  if (!keys) return { error: errorText(null) };
  const { error } = await client.rpc("save_push", { slug, ...keys });
  return error ? { error: errorText(error) } : {};
}

export async function hasPush(client: SupabaseClient, slug: string, endpoint: string): Promise<boolean> {
  const { data, error } = await client.rpc("has_push", { slug, endpoint });
  return !error && data === true;
}

export async function removePush(client: SupabaseClient, slug: string, endpoint: string): Promise<Result> {
  const { error } = await client.rpc("remove_push", { slug, endpoint });
  return error ? { error: errorText(error) } : {};
}
