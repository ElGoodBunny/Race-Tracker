// An IntersectionObserver hands over every change since the last call at once: out and in again within a frame are two entries.
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchOnScreen } from "../src/lib/on-screen";

describe("watchOnScreen", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes by the newest entry, not by the first", () => {
    let call = (_: { isIntersecting: boolean }[]) => {};
    const observe = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      observe = observe;
      constructor(cb: typeof call) {
        call = cb;
      }
    });
    const seen: boolean[] = [];
    const el = {} as Element;
    watchOnScreen(el, (on) => seen.push(on));
    expect(observe).toHaveBeenCalledWith(el);
    call([{ isIntersecting: true }]);
    call([{ isIntersecting: false }, { isIntersecting: true }]);
    call([{ isIntersecting: true }, { isIntersecting: false }]);
    expect(seen).toEqual([true, true, false]);
  });
});
