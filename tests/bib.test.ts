import { describe, expect, it } from "vitest";
import { BIB_FONT, BIB_W, drawBib, hudWho, raceBib } from "../src/lib/view3d/bib";

describe("raceBib (package 054)", () => {
  it("takes the number from the race file", () => {
    expect(raceBib("14821")).toBe("14821");
  });

  it("lets a value from Supabase win once it is set", () => {
    expect(raceBib("14821", "2207")).toBe("2207");
    expect(raceBib(undefined, "2207")).toBe("2207");
  });

  it("falls back to the race file while Supabase has none", () => {
    expect(raceBib("14821", null)).toBe("14821");
    expect(raceBib("14821", "  ")).toBe("14821");
  });

  it("has no bib when neither has one, so the shirt gets none", () => {
    expect(raceBib(undefined)).toBeNull();
    expect(raceBib("", null)).toBeNull();
    expect(raceBib(" ", "")).toBeNull();
  });

  it("trims the number", () => {
    expect(raceBib(" 14821 ")).toBe("14821");
  });
});

/** A 2D context that records what is drawn. Every glyph of Geist Mono at 96 px is about 0.6 em wide. */
function fakeContext() {
  const calls: { op: string; args: unknown[]; font: string; fill: unknown }[] = [];
  const ctx = {
    fillStyle: "" as unknown,
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect: (...args: unknown[]) => calls.push({ op: "fillRect", args, font: ctx.font, fill: ctx.fillStyle }),
    measureText: (text: string) => ({ width: text.length * 57.6 }),
    translate: (...args: unknown[]) => calls.push({ op: "translate", args, font: ctx.font, fill: ctx.fillStyle }),
    scale: (...args: unknown[]) => calls.push({ op: "scale", args, font: ctx.font, fill: ctx.fillStyle }),
    fillText: (...args: unknown[]) => calls.push({ op: "fillText", args, font: ctx.font, fill: ctx.fillStyle }),
  };
  return { ctx, calls };
}

describe("drawBib (package 054)", () => {
  it("draws the number in Geist Mono, weight 600 at most, ink on the bib colour", () => {
    const { ctx, calls } = fakeContext();
    drawBib(ctx as never, "14821", "#FFFFFF", "#111111");
    expect(BIB_FONT).toMatch(/^600 .*"Geist Mono Variable"/);
    expect(calls[0]).toMatchObject({ op: "fillRect", fill: "#FFFFFF" });
    const text = calls.find((c) => c.op === "fillText")!;
    expect(text).toMatchObject({ args: ["14821", 0, 0], font: BIB_FONT, fill: "#111111" });
  });

  it("shrinks a long number to fit the canvas and keeps a short one at full size", () => {
    const long = fakeContext();
    const s = drawBib(long.ctx as never, "14821", "#FFFFFF", "#111111");
    expect(s).toBeLessThan(1);
    expect(5 * 57.6 * s).toBeLessThanOrEqual(BIB_W - 2 * 20 + 1e-9);
    expect(long.calls.find((c) => c.op === "scale")!.args).toEqual([s, s]);
    expect(drawBib(fakeContext().ctx as never, "7", "#FFFFFF", "#111111")).toBe(1);
  });
});

describe("hudWho (package 058)", () => {
  it("takes number and block like the shirt: Supabase wins once set, else the race file", () => {
    expect(hudWho(raceBib("14821"), raceBib("B"))).toBe("Startnummer 14821, Block B");
    expect(hudWho(raceBib("14821", "2207"), raceBib("B", "C"))).toBe("Startnummer 2207, Block C");
    expect(hudWho(raceBib(undefined, "2207"), raceBib(undefined, null))).toBe("Startnummer 2207");
  });

  it("is empty without number and block, so the line is hidden", () => {
    expect(hudWho(raceBib(undefined, " "), raceBib(undefined))).toBe("");
  });
});
