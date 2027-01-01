import { describe, expect, it } from "vitest";
import { DRAG_PX, createMapGesture } from "../src/lib/view3d/gesture";

const none = { type: "none" };

describe("createMapGesture, following (step 8, two-finger zoom)", () => {
  it("fingers apart: a factor below 1 (closer), together: above 1", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, true);
    expect(g.down(2, 200, 100, true)).toEqual(none);
    expect(g.move(2, 300, 100)).toEqual({ type: "zoom", factor: 0.5 });
    expect(g.move(2, 200, 100)).toEqual({ type: "zoom", factor: 2 });
  });

  it("never moves the map once two fingers were down, even when one is lifted first", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, true);
    g.down(2, 200, 100, true);
    g.up(2);
    expect(g.move(1, 300, 120)).toEqual(none);
    expect(g.taken).toBe(true);
    g.up(1);
    expect(g.taken).toBe(false);
  });

  it("a second finger still zooms when the first one went up or down before the page scrolled", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, true);
    g.move(1, 100, 110);
    g.down(2, 200, 110, true);
    expect(g.move(2, 300, 110)).toEqual({ type: "zoom", factor: 0.5 });
  });

  it("ignores moves of fingers it does not know and a zero spread", () => {
    const g = createMapGesture();
    expect(g.move(9, 10, 10)).toEqual(none);
    g.down(1, 100, 100, true);
    g.down(2, 100, 100, true);
    expect(g.move(2, 100, 100)).toEqual(none);
  });
});

describe("createMapGesture, one finger (docs/decisions/2027-01-01-scrollen-auf-der-karte.md)", () => {
  for (const following of [true, false]) {
    describe(following ? "while following" : "overview or free camera", () => {
      it("sideways: nothing up to DRAG_PX, then the map has the finger, exactly once", () => {
        const g = createMapGesture();
        g.down(1, 100, 100, following);
        expect(g.move(1, 100 + DRAG_PX, 100)).toEqual(none);
        expect(g.taken).toBe(false);
        expect(g.move(1, 100 - DRAG_PX - 1, 100)).toEqual({ type: "hand", fingers: [{ id: 1, x: 91, y: 100 }] });
        expect(g.taken).toBe(true);
        // From here on in any direction, the controls of the free camera follow the finger themselves.
        expect(g.move(1, 91, 200)).toEqual(none);
        expect(g.taken).toBe(true);
      });

      it("up, down and exactly slanted: the page keeps the finger", () => {
        for (const [dx, dy] of [[0, 40], [0, -40], [30, 40], [-30, -40], [40, 40]]) {
          const g = createMapGesture();
          g.down(1, 100, 100, following);
          expect(g.move(1, 100 + dx, 100 + dy)).toEqual(none);
          expect(g.taken).toBe(false);
        }
      });

      it("decides once, like the browser: up or down first, then sideways stays with the page", () => {
        const g = createMapGesture();
        g.down(1, 100, 100, following);
        expect(g.move(1, 106, 107)).toEqual(none);
        expect(g.move(1, 150, 114)).toEqual(none);
        expect(g.taken).toBe(false);
      });

      it("a tap gives nothing", () => {
        const g = createMapGesture();
        g.down(1, 50, 50, following);
        expect(g.move(1, 53, 50)).toEqual(none);
        g.up(1);
        expect(g.taken).toBe(false);
      });
    });
  }

  it("the next touch starts fresh, also after the page has scrolled with the last one", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, true);
    g.move(1, 100, 110);
    g.up(1); // pointercancel, the page scrolls
    g.down(2, 0, 0, true);
    expect(g.move(2, DRAG_PX + 1, 0)).toEqual({ type: "hand", fingers: [{ id: 2, x: DRAG_PX + 1, y: 0 }] });
  });

  it("a finger whose end never came does not turn the next one into a pinch", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, false);
    g.move(1, 150, 100);
    g.reset();
    expect(g.taken).toBe(false);
    expect(g.down(2, 100, 100, false)).toEqual(none);
    expect(g.move(2, 100, 150)).toEqual(none);
  });
});

describe("createMapGesture, more fingers on the free camera", () => {
  it("two fingers go to the controls at once, each where it is", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, false);
    g.move(1, 102, 105);
    expect(g.down(2, 200, 100, false)).toEqual({ type: "hand", fingers: [{ id: 1, x: 102, y: 105 }, { id: 2, x: 200, y: 100 }] });
    expect(g.move(2, 300, 100)).toEqual(none);
    expect(g.taken).toBe(true);
  });

  it("a second finger after a drag goes there too, and one stays when the other is lifted", () => {
    const g = createMapGesture();
    g.down(1, 100, 100, true);
    g.move(1, 120, 100);
    expect(g.down(2, 200, 100, false)).toEqual({ type: "hand", fingers: [{ id: 2, x: 200, y: 100 }] });
    g.up(1);
    expect(g.taken).toBe(true);
    expect(g.move(2, 200, 150)).toEqual(none);
    g.up(2);
    expect(g.taken).toBe(false);
  });
});
