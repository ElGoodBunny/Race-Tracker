// Invite link (docs/decisions/2026-12-28-einladungslink.md): code from the address, and what locks the forms.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { codeFromHash, inviteLink, loadInvite, newInvite } from "../src/lib/live/invite";

const CODE = "0123456789abcdef0123456789abcdef";

/** The page state: address and storage. A fresh module, because it holds the code as long as the page. */
async function page(hash: string, stored: Record<string, string> | null = {}) {
  vi.resetModules();
  const loc = { hash, pathname: "/barcelona-2027", search: "?a=1" };
  const replaced: string[] = [];
  vi.stubGlobal("location", loc);
  vi.stubGlobal("history", { state: null, replaceState: (_s: unknown, _t: string, url: string) => (replaced.push(url), (loc.hash = "")) });
  const fail = () => {
    throw new Error("SecurityError");
  };
  vi.stubGlobal("localStorage", stored ? { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => (stored[k] = v) } : { getItem: fail, setItem: fail });
  const { mayWrite } = await import("../src/lib/live/invite");
  return { mayWrite, replaced, stored };
}
function fake(data: unknown, error: unknown = null) {
  const calls: unknown[] = [];
  return { calls, client: { rpc: (name: string, args: unknown) => (calls.push([name, args]), Promise.resolve({ data, error })) } as unknown as SupabaseClient };
}
afterEach(() => vi.unstubAllGlobals());

describe("codeFromHash", () => {
  it("reads back what inviteLink builds, and nothing else", () => {
    const link = inviteLink("https://example.org", "barcelona-2027", CODE);
    expect(link).toBe(`https://example.org/barcelona-2027#einladung=${CODE}`);
    expect(codeFromHash(new URL(link).hash)).toBe(CODE);
    for (const h of ["", "#einstellungen", "#einladung=", "#einladung=<b>", `#access_token=${CODE}`]) expect(codeFromHash(h)).toBeNull();
  });
});

describe("mayWrite", () => {
  const sent = (invite: string | null) => ["redeem_invite", { slug: "barcelona-2027", invite }];

  it("takes the code out of the address, keeps it for the next visit and sends it", async () => {
    const p = await page(`#einladung=${CODE}`);
    const { client, calls } = fake(true);
    expect(await p.mayWrite(client, "barcelona-2027")).toBe(true);
    await p.mayWrite(client, "barcelona-2027");
    expect(calls).toEqual([sent(CODE), sent(CODE)]);
    expect(p.replaced).toEqual(["/barcelona-2027?a=1"]);
    const later = await page("", p.stored);
    await later.mayWrite(client, "barcelona-2027");
    expect(calls[2]).toEqual(sent(CODE));
    expect(later.replaced).toEqual([]);
  });
  it("works as long as the page is open when the browser refuses the storage", async () => {
    const p = await page(`#einladung=${CODE}`, null);
    const { client, calls } = fake(true);
    await p.mayWrite(client, "barcelona-2027");
    await p.mayWrite(client, "barcelona-2027");
    expect(calls).toEqual([sent(CODE), sent(CODE)]);
  });
  it("locks only on a clear no, not when the answer is missing", async () => {
    const p = await page("");
    expect(await p.mayWrite(fake(false).client, "barcelona-2027")).toBe(false);
    expect(await p.mayWrite(fake(null).client, "barcelona-2027")).toBe(true);
    expect(await p.mayWrite(fake(null, { message: "Failed to fetch" }).client, "barcelona-2027")).toBe(true);
  });
});

describe("loadInvite and newInvite", () => {
  it("give the code, null without a link, or the error text", async () => {
    expect(await loadInvite(fake(null).client, "x")).toEqual({ code: null });
    expect(await loadInvite(fake(CODE).client, "x")).toEqual({ code: CODE });
    expect(await newInvite(fake(CODE).client, "x")).toEqual({ code: CODE });
    expect(await newInvite(fake(null, { code: "42501", message: "permission denied for invites" }).client, "x")).toEqual({ error: "Du hast hier nur Leserechte." });
  });
});
