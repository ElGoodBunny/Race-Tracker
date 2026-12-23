import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/** Every token of the light theme, of the dark theme by media query and of the forced dark theme, like tests/scene.test.ts. */
function themes(): Record<string, string>[] {
  const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
  const read = (s: string) => Object.fromEntries([...s.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map(([, k, v]) => [k, v]));
  const light = read(css.split("@media (prefers-color-scheme: dark)")[0]);
  const media = read(css.split("@media (prefers-color-scheme: dark)")[1].split("color-scheme:dark}}")[0]);
  const forced = read(css.split(':root[data-theme="dark"]{')[1].split("color-scheme:dark}")[0]);
  return [light, media, forced];
}

/** WCAG relative luminance. */
function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const HEAT = [1, 2, 3, 4, 5].map((i) => `heat-${i}`);

describe("scale of the coloured course (Paket 080)", () => {
  const [light, media, forced] = themes();

  it("has five steps in every theme block, both dark blocks the same", () => {
    for (const t of [light, media, forced]) expect(HEAT.map((h) => t[h])).not.toContain(undefined);
    expect(HEAT.map((h) => media[h])).toEqual(HEAT.map((h) => forced[h]));
  });

  it("has the route blue in the middle", () => {
    for (const t of [light, media, forced]) {
      expect(t["heat-3"]).toBeDefined();
      expect(t["heat-3"]).toBe(t.route);
    }
  });

  it("gets darker step by step in light and lighter in dark", () => {
    const steps = (t: Record<string, string>) => HEAT.slice(1).map((h, i) => lum(t[h]) - lum(t[HEAT[i]]));
    for (const d of steps(light)) expect(d).toBeLessThan(0);
    for (const t of [media, forced]) for (const d of steps(t)) expect(d).toBeGreaterThan(0);
  });

  // --bg is the tile of the card on the grey stripe, so the ground under the legend.
  it("keeps the weakest step at 3:1 against the map and the ground of the legend", () => {
    for (const t of [light, media, forced]) {
      for (const bg of ["land", "surface", "bg"]) expect(contrast(t["heat-1"], t[bg]), bg).toBeGreaterThanOrEqual(3);
    }
  });
});
