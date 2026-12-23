// Push switch and Google sign-in (docs/tasks/081-claude-gaeste-push.md), against a fake Supabase client.
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { goToGoogle, googleReturn } from "../src/lib/live/google";
import { pushKeys, pushSupport, savePush } from "../src/lib/live/push";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15";
const sub = (json: PushSubscriptionJSON) => ({ toJSON: () => json });

describe("push", () => {
  it("iPhone and iPad need the home screen, there and elsewhere the browser decides", () => {
    const env = { push: false, userAgent: IPHONE, touchPoints: 5, standalone: false };
    expect(pushSupport(env)).toBe("homescreen");
    expect(pushSupport({ ...env, userAgent: MAC })).toBe("homescreen"); // iPad
    expect(pushSupport({ ...env, userAgent: MAC, touchPoints: 0 })).toBe("none");
    expect(pushSupport({ ...env, standalone: true })).toBe("none"); // iOS before 16.4
    expect(pushSupport({ ...env, push: true, standalone: true })).toBe("ok");
  });

  it("saves endpoint and keys, refuses a subscription without keys", async () => {
    const calls: unknown[] = [];
    const client = { rpc: async (...a: unknown[]) => (calls.push(a), { error: null }) } as unknown as SupabaseClient;
    const full = sub({ endpoint: "https://web.push.apple.com/x", keys: { p256dh: "p", auth: "a" } });
    expect(await savePush(client, "barcelona-2027", full)).toEqual({});
    expect(calls).toEqual([["save_push", { slug: "barcelona-2027", endpoint: "https://web.push.apple.com/x", p256dh: "p", auth: "a" }]]);
    expect(pushKeys(sub({ endpoint: "https://web.push.apple.com/x" }))).toBeNull();
  });
});

describe("Google", () => {
  it("reads what comes back in the address", () => {
    const at = (search: string, hash: string) => googleReturn({ search, hash });
    expect(at("", "")).toBeNull();
    expect(at("", "#pinnwand")).toBeNull();
    expect(at("", "#access_token=x&provider_token=y")).toBe("ok");
    expect(at("", "#access_token=x&type=magiclink")).toBeNull();
    expect(at("?error=server_error&error_code=identity_already_exists", "")).toBe("known");
    expect(at("?error=server_error&error_code=email_exists", "")).toBe("known");
    expect(at("", "#error=access_denied")).toBe("failed");
  });

  it("a guest keeps the account, everyone else signs in", async () => {
    const run = async (session: unknown, known: boolean) => {
      const calls: string[] = [];
      const auth = {
        getSession: async () => ({ data: { session } }),
        linkIdentity: async () => (calls.push("link"), { error: null }),
        signInWithOAuth: async () => (calls.push("signIn"), { error: null }),
      };
      await goToGoogle({ auth } as unknown as SupabaseClient, "https://x/", known);
      return calls;
    };
    const guest = { user: { is_anonymous: true } };
    expect(await run(guest, false)).toEqual(["link"]);
    expect(await run(guest, true)).toEqual(["signIn"]);
    expect(await run(null, false)).toEqual(["signIn"]);
  });
});
