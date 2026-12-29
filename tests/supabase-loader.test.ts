// Lazy loading of supabase-js (src/lib/supabase.ts, package 063, revision 02.12.): the live data must come even when
// the load event hangs on a slow network, and one failed chunk download must not stay cached until a reload.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakePage } from "./fixtures/page";

let page: ReturnType<typeof fakePage>;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv("PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("PUBLIC_SUPABASE_ANON_KEY", "x");
  page = fakePage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const fakeLib = { createClient: () => ({ fake: true }) };

describe("loadSupabase", () => {
  it("loads after a few seconds even when the load event never fires", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    const listen = vi.spyOn(window, "addEventListener");
    const p = loadSupabase(async () => fakeLib as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toEqual({ fake: true });
    expect(listen).toHaveBeenCalledWith("load", expect.any(Function), { once: true });
  });

  it("tries the download again after a short drop", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    let calls = 0;
    const p = loadSupabase(async () => {
      if (++calls === 1) throw new Error("chunk failed");
      return fakeLib as never;
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toEqual({ fake: true });
    expect(calls).toBe(2);
  });

  it("keeps trying until the download works, after 2, 5, 15 and then every 30 s", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    let calls = 0;
    let down = true;
    let client: unknown = "none yet";
    void loadSupabase(async () => {
      calls++;
      if (down) throw new Error("offline");
      return fakeLib as never;
    }).then((c) => (client = c));
    // Without a load event the first try comes after 3 s.
    await vi.advanceTimersByTimeAsync(3001);
    expect(calls).toBe(1);
    for (const ms of [2000, 5000, 15_000, 30_000, 30_000]) {
      const before = calls;
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(calls).toBe(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(calls).toBe(before + 1);
    }
    expect(client).toBe("none yet");
    down = false;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(client).toEqual({ fake: true });
  });

  it("supabaseStuck comes with the third failed try, not before", async () => {
    const { loadSupabase, supabaseStuck } = await import("../src/lib/supabase");
    let stuck = false;
    void supabaseStuck.then(() => (stuck = true));
    void loadSupabase(async () => {
      throw new Error("offline");
    });
    await vi.advanceTimersByTimeAsync(3001 + 2000 + 4999);
    expect(stuck).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(stuck).toBe(true);
  });

  it("tries at once when the network is back", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    let calls = 0;
    const p = loadSupabase(async () => {
      if (++calls < 5) throw new Error("offline");
      return fakeLib as never;
    });
    await vi.advanceTimersByTimeAsync(3001 + 2000 + 5000 + 15_000);
    expect(calls).toBe(4);
    page.online();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(5);
    expect(await p).toEqual({ fake: true });
  });

  it("gives null without a project and when the library refuses the address", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    const p = loadSupabase(async () => ({ createClient: () => { throw new Error("Invalid URL"); } }) as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toBeNull();
    vi.resetModules();
    vi.stubEnv("PUBLIC_SUPABASE_URL", "");
    const again = await import("../src/lib/supabase");
    expect(await again.loadSupabase(async () => fakeLib as never)).toBeNull();
  });

  it("ends a request without an answer after 15 s, also in Safari before 16, and does not send it again", async () => {
    // Safari before 16 has no AbortSignal.timeout.
    vi.stubGlobal("AbortSignal", {});
    const sent: string[] = [];
    // A server that never answers: only the signal ends the request.
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push(String(input));
      return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
    });
    const { loadSupabase } = await import("../src/lib/supabase");
    const p = loadSupabase(() => import("@supabase/supabase-js"));
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(5000);
    const client = (await p)!;
    let error: { message: string } | null | undefined;
    void client.from("spots").select("id").then((r) => (error = r.error));
    await vi.advanceTimersByTimeAsync(14_999);
    expect(sent).toHaveLength(1);
    expect(error).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(error?.message).toContain("AbortError");
    // supabase-js repeats a GET that failed up to three times, at most 7 s later. The loops of watch.ts ask again anyway.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toHaveLength(1);
  });

  it("shares one client between all callers", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    const a = loadSupabase(async () => fakeLib as never);
    const b = loadSupabase(async () => fakeLib as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await a).toBe(await b);
  });
});
