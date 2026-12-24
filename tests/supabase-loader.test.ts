// Lazy loading of supabase-js (src/lib/supabase.ts, package 063, revision 02.12.): the live data must come even when
// the load event hangs on a slow network, and one failed chunk download must not stay cached until a reload.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = () => void;
let onLoad: Listener[] = [];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  onLoad = [];
  vi.stubEnv("PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("PUBLIC_SUPABASE_ANON_KEY", "x");
  vi.stubGlobal("document", { readyState: "loading" });
  vi.stubGlobal("window", { addEventListener: (_: string, fn: Listener) => onLoad.push(fn) });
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
    const p = loadSupabase(async () => fakeLib as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toEqual({ fake: true });
    expect(onLoad.length).toBe(1);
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

  it("gives null after three failed tries, and the next call starts again instead of keeping it", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    let calls = 0;
    const broken = async () => {
      calls++;
      throw new Error("offline");
    };
    const first = loadSupabase(broken);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await first).toBeNull();
    expect(calls).toBe(3);
    const second = loadSupabase(async () => fakeLib as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await second).toEqual({ fake: true });
  });

  it("shares one client between all callers", async () => {
    const { loadSupabase } = await import("../src/lib/supabase");
    const a = loadSupabase(async () => fakeLib as never);
    const b = loadSupabase(async () => fakeLib as never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await a).toBe(await b);
  });
});
