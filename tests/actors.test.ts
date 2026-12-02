import { readFileSync } from "node:fs";
import { Group, InstancedMesh, Mesh, MeshLambertMaterial, Texture, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import bcnJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { createActors, crowds, pinPosition, spectatorLook } from "../src/lib/view3d/actors";
import { figurePalette } from "../src/lib/figures";
import type { Frame, SpotState } from "../src/lib/view3d/layer";
import { makeLocal, makeTrack, toThree } from "../src/lib/view3d/world";

const course = bcnJson.course as unknown as CourseData;
const track = makeTrack(course, makeLocal(course.route[0]));
const css = readFileSync("src/styles/tokens.css", "utf8");
const tokens: Record<string, string> = {};
for (const m of css.slice(css.indexOf(":root{"), css.indexOf("/* dark")).matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)) tokens[m[1]] = m[2];

const spot = (passed: boolean): SpotState => ({ id: "s", name: "Spot", km: 13.9, passed });
const frame = (spots: SpotState[], pinScale: number): Frame =>
  ({ now: 0, dt: 1 / 60, sample: null, runner: null, moving: false, spots, figureScale: 0.55, pinScale, animate: true }) as unknown as Frame;

describe("createActors, confetti (package 015)", () => {
  it("keeps the confetti at the pins' current scale after the burst, so a camera flight does not blow it up", () => {
    const actors = createActors(track);
    actors.setColors!(tokens, false);
    // Burst while the overview is on: pins are drawn large there.
    actors.frame!(frame([spot(false)], 20));
    actors.frame!(frame([spot(true)], 20));
    const confetti = actors.object!.children.find((c) => c instanceof InstancedMesh)!;
    expect(confetti.scale.x).toBe(20);
    // The camera flies into the follow mode while the pieces are still in the air.
    actors.frame!(frame([spot(true)], 0.55));
    expect(confetti.scale.x).toBe(0.55);
    // And it stays at the pin, which moves in next to the course.
    const { x, y } = pinPosition(track, 13.9, 0.55, 0.55);
    expect(confetti.position.toArray()).toEqual(toThree(x, y));
  });
});

const at = (id: string, km: number, passed = false): SpotState => ({ id, name: id, km, passed });

describe("crowds (package 038)", () => {
  it("puts spots at most 50 m apart into one group at the first pin, with one figure per spot", () => {
    const g = crowds([at("b", 10.04), at("a", 10), at("c", 10.2)], 10, "follow");
    expect(g).toEqual([
      { km: 10, ids: ["a", "b"] },
      { km: 10.2, ids: ["c"] },
    ]);
  });

  it("measures the 50 m from the first spot of the group, so a row of spots does not chain into one", () => {
    const g = crowds([at("a", 10), at("b", 10.04), at("c", 10.08)], 10, "follow");
    expect(g.map((c) => c.ids)).toEqual([["a", "b"], ["c"]]);
  });

  it("shows at most 4 figures per group", () => {
    const five = ["a", "b", "c", "d", "e"].map((id, i) => at(id, 5 + i * 0.01));
    expect(crowds(five, 5, "follow")[0].ids).toEqual(["a", "b", "c", "d"]);
  });

  it("only while following, and only within 600 m of the runner", () => {
    const spots = [at("near", 12.5), at("behind", 11.45), at("far", 12.7)];
    expect(crowds(spots, 12, "follow").map((c) => c.km)).toEqual([11.45, 12.5]);
    expect(crowds(spots, 12, "overview")).toEqual([]);
  });

  it("keeps at most 8 figures in the scene, the groups nearest to the runner first", () => {
    const spots = [0, 1, 2].flatMap((g) => ["a", "b", "c", "d"].map((id, i) => at(`${g}${id}`, 20 + g * 0.2 + i * 0.01)));
    const g = crowds(spots, 20.3, "follow");
    expect(g.map((c) => c.km)).toEqual([20.2, 20.4]);
  });
});

describe("spectatorLook (package 038)", () => {
  const p = figurePalette(tokens, false);

  it("depends on the spot id only, so deleting another spot changes nobody", () => {
    expect(spectatorLook("spot-1", p)).toEqual(spectatorLook("spot-1", p));
  });

  it("takes every colour from the palette", () => {
    for (const id of ["a", "b", "c", "d", "e", "f", "g"]) {
      const l = spectatorLook(id, p);
      expect(p.flags).toContain(l.shirt);
      expect(p.skin).toContain(l.skin);
      expect(p.hair).toContain(l.hair);
      expect([0, 1, 2]).toContain(l.style);
    }
  });

  it("gives different spots different looks", () => {
    const looks = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => JSON.stringify(spectatorLook(id, p))));
    expect(looks.size).toBeGreaterThan(4);
  });
});

describe("createActors, spectators and confetti (package 038)", () => {
  const follow = (spots: SpotState[], km: number, mode = "follow"): Frame =>
    ({ ...frame(spots, 0.55), mode, sample: { km }, runner: { x: 0, y: 0, heading: 0 } }) as unknown as Frame;
  const named = (actors: ReturnType<typeof createActors>, name: string) => actors.object!.children.filter((c) => c.name === name);

  it("places one spectator per spot near the runner while following, none in the overview", () => {
    const actors = createActors(track);
    actors.setColors!(tokens, false);
    const spots = [at("a", 12.3), at("b", 12.32), at("far", 20)];
    actors.frame!(follow(spots, 12));
    expect(named(actors, "spectator")).toHaveLength(2);
    actors.frame!(follow(spots, 12, "overview"));
    expect(named(actors, "spectator")).toHaveLength(0);
  });

  it("bursts confetti at every spot passed in one jump, each at its own pin", () => {
    const actors = createActors(track);
    actors.setColors!(tokens, false);
    const kms = [10, 11, 12];
    actors.frame!(frame(kms.map((k) => at(`s${k}`, k)), 0.55));
    actors.frame!(frame(kms.map((k) => at(`s${k}`, k, true)), 0.55));
    const bursts = actors.object!.children.filter((c) => c instanceof InstancedMesh);
    const want = kms.map((k) => {
      const { x, y } = pinPosition(track, k, 0.55, 0.55);
      return toThree(x, y);
    });
    expect(bursts.map((b) => b.position.toArray())).toEqual(want);
    expect(actors.busy!()).toBe(true);
  });
});

describe("createActors, drawing order (package 039)", () => {
  it("gives every group of figures the order of the layer, so the course band seen from far away is not drawn over them", () => {
    // three.js sorts by the order of the innermost group. A runner group with 0 came before the band (4.5).
    const actors = createActors(track);
    actors.setColors!(tokens, false);
    actors.frame!({ ...frame([at("a", 12.3), at("b", 12.31)], 0.55), mode: "follow", sample: { km: 12 }, runner: { x: 0, y: 0, heading: 0 } } as unknown as Frame);
    const groups: Group[] = [];
    actors.object!.traverse((o) => {
      if (o instanceof Group) groups.push(o);
    });
    expect(groups.length).toBeGreaterThan(3);
    for (const g of groups) expect(g.renderOrder).toBe(actors.object!.renderOrder);
  });
});

describe("createActors, bib (package 054)", () => {
  /** Textures drawn by the layer, with the text and colours it asked for. */
  function maker() {
    const made: { text: string; bg: string; ink: string; tex: Texture; freed: boolean }[] = [];
    const make = (text: string, bg: string, ink: string) => {
      const tex = new Texture();
      const entry = { text, bg, ink, tex, freed: false };
      tex.addEventListener("dispose", () => (entry.freed = true));
      made.push(entry);
      return tex;
    };
    return { made, make };
  }
  const bibMaps = (o: Object3D) => {
    const out: (Texture | null)[] = [];
    o.traverse((m) => {
      if (m instanceof Mesh && m.name === "bib") out.push((m.material as MeshLambertMaterial).map);
    });
    return out;
  };

  it("has no bib on the shirt until the page sets a number", () => {
    const { made, make } = maker();
    const actors = createActors(track, make);
    actors.setColors!(tokens, false);
    expect(bibMaps(actors.object!)).toHaveLength(0);
    actors.setBib(null);
    expect(bibMaps(actors.object!)).toHaveLength(0);
    expect(made).toHaveLength(0);
  });

  it("draws the number in the bib colours of the palette, on chest and back", () => {
    const { made, make } = maker();
    const actors = createActors(track, make);
    actors.setColors!(tokens, false);
    actors.setBib("14821");
    const p = figurePalette(tokens, false);
    expect(made.map(({ text, bg, ink }) => ({ text, bg, ink }))).toEqual([{ text: "14821", bg: p.bib, ink: p.bibInk }]);
    expect(bibMaps(actors.object!)).toEqual([made[0].tex, made[0].tex]);
  });

  it("draws again when the number or the theme changes and frees the old texture", () => {
    const { made, make } = maker();
    const actors = createActors(track, make);
    actors.setColors!(tokens, false);
    actors.setBib("14821");
    actors.setBib("14821");
    expect(made).toHaveLength(1);
    actors.setBib("2207");
    expect(made.map((m) => [m.text, m.freed])).toEqual([["14821", true], ["2207", false]]);
    actors.setColors!(tokens, true);
    expect(made.map((m) => [m.text, m.freed])).toEqual([["14821", true], ["2207", true], ["2207", false]]);
    expect(bibMaps(actors.object!)).toEqual([made[2].tex, made[2].tex]);
    // Number removed in the settings: the bib goes away.
    actors.setBib(null);
    expect(made[2].freed).toBe(true);
    expect(bibMaps(actors.object!)).toHaveLength(0);
  });

  it("frees the texture on dispose", () => {
    const { made, make } = maker();
    const actors = createActors(track, make);
    actors.setBib("14821");
    // Before setColors there is no palette yet: nothing is drawn, the number waits for the colours.
    expect(made).toHaveLength(0);
    actors.setColors!(tokens, false);
    expect(made).toHaveLength(1);
    actors.dispose();
    expect(made[0].freed).toBe(true);
  });
});
