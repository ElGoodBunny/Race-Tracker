// FAQ of a race page (docs/tasks/033-claude-navigation.md): questions from the legacy page on today's state.
import { describe, expect, it } from "vitest";
import { faqItems } from "../src/lib/live/faq";

describe("faqItems", () => {
  it("names the water stations from the content file, German numbers", () => {
    const items = faqItems([3.68, 7.22, 9.54, 12.54, 15.22, 17.85, 19.72]);
    const water = items.find((i) => i.q === "Wo sind die Erfrischungspunkte?");
    expect(water?.a).toBe("Es gibt 7 Erfrischungspunkte, bei km 3,7; 7,2; 9,5; 12,5; 15,2; 17,9 und 19,7. Dort laufen alle langsamer, gute Stellen zum Anfeuern.");
  });
  it("writes whole km without \",0\" and keeps the semicolons (Paket 064)", () => {
    const water = faqItems([5, 7.5, 10, 30.8, 40]).find((i) => i.q === "Wo sind die Erfrischungspunkte?");
    expect(water?.a).toBe("Es gibt 5 Erfrischungspunkte, bei km 5; 7,5; 10; 30,8 und 40. Dort laufen alle langsamer, gute Stellen zum Anfeuern.");
  });
  it("leaves the water question out when the race has no stations", () => {
    expect(faqItems([]).some((i) => i.q.includes("Erfrischung"))).toBe(false);
    expect(faqItems([]).length).toBe(5);
  });
  it("says one station without a list", () => {
    expect(faqItems([5]).at(-1)?.a).toBe("Es gibt einen Erfrischungspunkt, bei km 5. Dort laufen alle langsamer, eine gute Stelle zum Anfeuern.");
  });
  it("promises nothing the page no longer does", () => {
    const text = faqItems([1]).map((i) => i.q + i.a).join(" ");
    expect(text).not.toMatch(/Claude|LiveTrack|Simulation|Einladung/);
  });
  it("names the stretches by the sea from the content file, after the water stations (Paket 035)", () => {
    const items = faqItems([5], [[23.38, 24.75], [26.93, 30.1], [38.57, 39.12]]);
    expect(items.at(-1)).toEqual({ q: "Wo läuft die Strecke am Meer?", a: "Am Meer laufe ich von km 23,4 bis 24,8, von km 26,9 bis 30,1 und von km 38,6 bis 39,1." });
    expect(faqItems([], [[26.93, 30.1]]).at(-1)?.a).toBe("Am Meer laufe ich von km 26,9 bis 30,1.");
    // Same number rule as the water stations: whole km without ",0" (Paket 064).
    expect(faqItems([], [[27, 30.04]]).at(-1)?.a).toBe("Am Meer laufe ich von km 27 bis 30.");
  });
  it("leaves the sea question out when the course does not touch the sea", () => {
    expect(faqItems([1], []).some((i) => i.q.includes("Meer"))).toBe(false);
  });
});
