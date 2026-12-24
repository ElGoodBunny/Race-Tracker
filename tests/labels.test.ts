import { describe, expect, it } from "vitest";
import { EDGE_PX, LABEL_GAP_PX, keepInside, kmMarks, onRunner, pinAt, placeLabels, type LabelBox } from "../src/lib/view3d/labels";

// A label of 100 × 20 px whose anchor (bottom centre, LABEL_GAP_PX below the box) is at x, y.
const box = (id: string, x: number, y: number, priority: number, w = 100, h = 20): LabelBox => ({ id, x, y, w, h, priority });

describe("placeLabels", () => {
  it("shows labels that do not touch", () => {
    expect(placeLabels([box("a", 100, 100, 1), box("b", 300, 100, 0)], 800, 600, 12)).toEqual(new Set(["a", "b"]));
  });

  it("hides the lower priority of two overlapping labels, whatever the order", () => {
    expect(placeLabels([box("spot", 150, 105, 1), box("runner", 100, 100, 9)], 800, 600, 12)).toEqual(new Set(["runner"]));
    expect(placeLabels([box("runner", 100, 100, 9), box("spot", 150, 105, 1)], 800, 600, 12)).toEqual(new Set(["runner"]));
  });

  it("counts the gap: boxes stacked exactly on top of each other do not overlap", () => {
    // b's box ends where a's box starts.
    const a = box("a", 100, 100, 1);
    const b = box("b", 100, 100 - 20, 0);
    expect(placeLabels([a, b], 800, 600, 12)).toEqual(new Set(["a", "b"]));
    expect(placeLabels([a, { ...b, y: b.y + 1 }], 800, 600, 12)).toEqual(new Set(["a"]));
  });

  it("hides labels whose anchor is outside the view", () => {
    const shown = placeLabels([box("left", -1, 100, 1), box("below", 100, 601, 1), box("in", 400, 300, 1)], 800, 600, 12);
    expect(shown).toEqual(new Set(["in"]));
  });

  it("keeps a label whose box sticks out at the top, as long as the anchor is inside", () => {
    expect(placeLabels([box("top", 400, 10 + LABEL_GAP_PX, 1)], 800, 600, 12)).toEqual(new Set(["top"]));
  });

  it("shows at most max labels, the highest priorities first", () => {
    const many = Array.from({ length: 20 }, (_, i) => box(`s${i}`, 60 + (i % 5) * 150, 60 + Math.floor(i / 5) * 100, i));
    const shown = placeLabels(many, 800, 600, 8);
    expect(shown.size).toBe(8);
    expect([...shown].sort()).toEqual(["s12", "s13", "s14", "s15", "s16", "s17", "s18", "s19"]);
  });
});

describe("pinAt (package 038)", () => {
  const pins = [
    { id: "a", x: 100, y: 100 },
    { id: "b", x: 130, y: 100 },
  ];

  it("takes the nearest pin within 24 px of the tap", () => {
    expect(pinAt(pins, 112, 100)).toBe("a");
    expect(pinAt(pins, 118, 104)).toBe("b");
  });

  it("finds nothing farther away than 24 px", () => {
    expect(pinAt(pins, 100, 125)).toBeNull();
    expect(pinAt([], 0, 0)).toBeNull();
  });
});

describe("kmMarks (package 040)", () => {
  it("gives the whole km within 600 m of the runner", () => {
    expect(kmMarks(21.5, 42.195)).toEqual([21, 22]);
    expect(kmMarks(21.3, 42.195)).toEqual([21]);
    expect(kmMarks(21.0, 42.195)).toEqual([21]);
  });

  it("leaves out the start and anything past the finish", () => {
    expect(kmMarks(0.2, 42.195)).toEqual([]);
    expect(kmMarks(42.0, 42.195)).toEqual([42]);
    expect(kmMarks(20.9, 21.0975)).toEqual([21]);
    expect(kmMarks(21.0975, 21.0975)).toEqual([21]);
    expect(kmMarks(9.8, 10)).toEqual([]);
  });
});

describe("keepInside (package 041)", () => {
  it("leaves a label in the middle where it is", () => {
    expect(keepInside(200, 100, 400)).toBe(200);
  });

  it("pushes a label that would stick out at the left or right edge back into the view", () => {
    expect(keepInside(20, 100, 400)).toBe(50 + EDGE_PX);
    expect(keepInside(390, 100, 400)).toBe(400 - 50 - EDGE_PX);
  });

  it("leaves labels whose anchor is outside the view alone, placeLabels hides them", () => {
    expect(keepInside(-5, 100, 400)).toBe(-5);
    expect(keepInside(405, 100, 400)).toBe(405);
  });

  it("centres a label wider than the view", () => {
    expect(keepInside(30, 500, 400)).toBe(200);
  });

  it("keeps clear of what covers the right edge, also with the anchor under it", () => {
    expect(keepInside(300, 100, 400, 60)).toBe(340 - 50 - EDGE_PX);
    expect(keepInside(380, 100, 400, 60)).toBe(340 - 50 - EDGE_PX);
    expect(keepInside(200, 100, 400, 60)).toBe(200);
    expect(keepInside(200, 500, 400, 60)).toBe(170);
  });
});

describe("onRunner: km marks while the runner passes", () => {
  // He stands at 200, 400, his head 90 px higher, 25 px to each side. The mark is 46 x 20 px.
  const mark = (x: number, y: number) => onRunner({ x, y, w: 46, h: 20 }, [200, 400], [200, 310], 25);

  it("covers him from just ahead until it is behind his feet", () => {
    expect(mark(200, 400)).toBe(true);
    expect(mark(205, 330)).toBe(true);
    expect(mark(200, 425)).toBe(true);
  });

  it("is free further ahead, behind him and beside him", () => {
    expect(mark(200, 290)).toBe(false);
    expect(mark(200, 400 + LABEL_GAP_PX + 20)).toBe(false);
    expect(mark(250, 400)).toBe(false);
  });

  it("from above, where only the head shows", () => {
    expect(onRunner({ x: 200, y: 400, w: 46, h: 20 }, [200, 400], [200, 398], 25)).toBe(true);
    expect(onRunner({ x: 200, y: 370, w: 46, h: 20 }, [200, 400], [200, 398], 25)).toBe(false);
  });
});

