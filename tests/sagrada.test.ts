import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { unpackScene } from "../src/lib/osm";
import { Box3, BufferAttribute, Color, ShaderLib, Vector3, type Mesh, type MeshLambertMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { createLandmarks, paintModel, sagradaDetail, sagradaGeometry, sagradaModel, sagradaParts } from "../src/lib/view3d/landmarks";
import { VIEW_TOKENS } from "../src/lib/view3d/view";

// Package 042. Heights from the English Wikipedia article "Sagrada Família" (wikitext read 02.12.2026): Jesus tower
// 172.5 m, finished 2026; nave vault 45 m, central vault 60 m, apse vault 75 m; fourteen spires stand, the Glory
// facade is unfinished. The article gives only the order of the other towers: apostles, Evangelists, Mary, Jesus.
const bcn = unpackScene(JSON.parse(readFileSync("public/data/barcelona-2027/scene.json", "utf8")));
const ring = bcn.landmarks!.find((l) => l.key === "sagrada-familia")!.ring;
const parts = sagradaParts(ring);
const towers = parts.filter((p) => p.kind === "tower");

function inside(r: number[], x: number, y: number) {
  let c = false;
  for (let i = 0; i + 3 < r.length; i += 2) {
    const [x1, y1, x2, y2] = [r[i], r[i + 1], r[i + 2], r[i + 3]];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c;
  }
  return c;
}

/** Axes of the church in scene metres (x east, y north) from its middle: `across` towards the Nativity facade, `along` towards the Glory facade. */
const jesusPart = towers.find((t) => t.name === "jesus")!;
const across = (() => {
  const [passion, nativity] = [-1, 1].map((s) => towers.filter((t) => t.name === "apostle" && s * (t.x - jesusPart.x) > 0));
  const mean = (l: typeof towers, k: "x" | "y") => l.reduce((a, t) => a + t[k], 0) / l.length;
  const d = [mean(nativity, "x") - mean(passion, "x"), mean(nativity, "y") - mean(passion, "y")];
  return d.map((v) => v / Math.hypot(...d));
})();
const inChurch = (x: number, y: number) => {
  const [dx, dy] = [x - jesusPart.x, y - jesusPart.y];
  return { across: dx * across[0] + dy * across[1], along: dx * across[1] - dy * across[0] };
};
/** Gap between the two pairs of towers of each facade, as a multiple of the distance within a pair. */
const gaps = (list: { across: number; along: number }[]) =>
  [-1, 1].map((s) => {
    const z = list.filter((p) => s * p.across > 0).map((p) => p.along).sort((a, b) => a - b);
    expect(z).toHaveLength(4);
    return (z[2] - z[1]) / ((z[1] - z[0] + z[3] - z[2]) / 2);
  });

describe("Sagrada Família model", () => {
  it("has the fourteen towers that stand in 2026, the Jesus tower 172.5 m high", () => {
    expect(towers).toHaveLength(14);
    expect(Math.max(...towers.map((t) => t.top))).toBe(172.5);
    expect(towers.filter((t) => t.top === 172.5)).toHaveLength(1);
  });

  it("orders the towers as the article does: apostles below Evangelists below Mary below Jesus", () => {
    const top = (name: string) => towers.filter((t) => t.name === name).map((t) => t.top);
    expect(top("apostle")).toHaveLength(8);
    expect(top("evangelist")).toHaveLength(4);
    expect(Math.max(...top("apostle"))).toBeLessThan(Math.min(...top("evangelist")));
    expect(Math.max(...top("evangelist"))).toBeLessThan(top("mary")[0]);
    expect(top("mary")[0]).toBeLessThan(top("jesus")[0]);
  });

  it("puts every tower on the footprint, the Jesus tower in the middle of the four Evangelists", () => {
    for (const t of towers) expect(inside(ring, t.x, t.y)).toBe(true);
    const jesus = towers.find((t) => t.name === "jesus")!;
    const ev = towers.filter((t) => t.name === "evangelist");
    const cx = ev.reduce((s, t) => s + t.x, 0) / 4;
    const cy = ev.reduce((s, t) => s + t.y, 0) / 4;
    expect(Math.hypot(jesus.x - cx, jesus.y - cy)).toBeLessThan(0.5);
  });

  it("puts the Passion towers to the south west and the Nativity towers to the north east, none on the Glory side", () => {
    const apostles = towers.filter((t) => t.name === "apostle");
    const jesus = towers.find((t) => t.name === "jesus")!;
    const sw = apostles.filter((t) => t.x < jesus.x && t.y < jesus.y);
    const ne = apostles.filter((t) => t.x > jesus.x && t.y > jesus.y);
    expect(sw).toHaveLength(4);
    expect(ne).toHaveLength(4);
    const mary = towers.find((t) => t.name === "mary")!;
    // The apse with the Mary tower is to the north west, towards Carrer de Provença.
    expect(mary.x).toBeLessThan(jesus.x);
    expect(mary.y).toBeGreaterThan(jesus.y);
  });

  it("puts the bell towers in two pairs with a wide gap between them (package 086)", () => {
    for (const gap of gaps(towers.filter((t) => t.name === "apostle").map((t) => inChurch(t.x, t.y)))) expect(gap).toBeGreaterThanOrEqual(1.8);
  });

  it("builds one geometry from 0 to 172.5 m with the cross, at most 6,500 triangles (package 086)", () => {
    const g = sagradaGeometry(ring);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 6);
    expect(g.boundingBox!.max.y).toBeCloseTo(172.5, 6);
    const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    expect(tris).toBeLessThanOrEqual(6500);
  });
});

describe("Sagrada Família colours (package 043)", () => {
  const { geometry, ranges } = sagradaModel(ring);
  const n = geometry.getAttribute("position").count;

  it("gives every vertex exactly one colour", () => {
    expect(geometry.getAttribute("color").count).toBe(n);
    const sorted = [...ranges].sort((a, b) => a.start - b.start);
    let at = 0;
    for (const r of sorted) {
      expect(r.start).toBe(at);
      at += r.count;
    }
    expect(at).toBe(n);
  });

  it("is stone in three shades, with the calm tips of the close up on the 8 apostle towers and a light cross and star", () => {
    const of = (part: string) => ranges.filter((r) => r.part === part);
    for (const part of ["cone", "band", "disc"]) expect(of(part), part).toHaveLength(8);
    expect(ranges.filter((r) => r.key.startsWith("flag-"))).toEqual([]);
    expect(ranges.filter((r) => r.key === "building").map((r) => r.part).sort()).toEqual(["cross", "star"]);
    // The same colours as close up, or the church jumps on the way to the overview.
    const near = sagradaDetail(ring).ranges;
    for (const part of ["apostle", "cone", "disc", "jesus", "evangelist", "mary"]) {
      const paints = (list: typeof ranges) => [...new Set(list.filter((r) => r.part === part).map((r) => JSON.stringify([r.key, r.mix])))].sort();
      expect(paints(ranges), part).toEqual(paints(near));
    }
  });

  it("has the old stone on the walls of the Nativity facade and of the apse only, as close up (package 086)", () => {
    const position = geometry.getAttribute("position");
    for (const r of ranges.filter((r) => r.part === "body")) {
      let [facade, apse, other] = [0, 0, 0];
      for (let i = r.start; i < r.start + r.count; i++) {
        const at = inChurch(position.getX(i), -position.getZ(i));
        if (at.across > 27) facade++;
        else if (at.across > -25 && at.along < -16) apse++;
        else other++;
      }
      if (r.key === "landmark-old") expect([facade > 0, apse > 0, other]).toEqual([true, true, 0]);
      else expect(other).toBeGreaterThan(0);
    }
    expect(ranges.filter((r) => r.part === "body").map((r) => r.key).sort()).toEqual(["landmark", "landmark-old"]);
  });

  it("paints from the tokens and again on a theme change", () => {
    const tokens = { landmark: "#D9C29B", "landmark-old": "#BC987C", "landmark-new": "#EFE2C8", "landmark-glaze": "#FFFFFF", "landmark-red": "#BC6A49", building: "#FFFFFF" };
    const color = geometry.getAttribute("color");
    const check = (t: Record<string, string>) => {
      paintModel(geometry, ranges, t);
      for (const r of ranges) {
        const c = new Color(t[r.key]);
        if (r.mix) c.lerp(new Color(t[r.mix[0]]), r.mix[1]);
        expect([color.getX(r.start), color.getY(r.start), color.getZ(r.start)]).toEqual([c.r, c.g, c.b].map((v) => expect.closeTo(v, 5)));
      }
    };
    check(tokens);
    check({ ...tokens, landmark: "#6E6252", building: "#434343" });
  });

  it("mixes a second token into a piece: none, all or a share of it (package 086)", () => {
    const g = geometry.clone();
    const color = g.getAttribute("color");
    const paint = (share: number) => {
      paintModel(g, [{ key: "landmark", mix: ["building", share], part: "x", start: 0, count: 1 }], { landmark: "#000000", building: "#FFFFFF" });
      return color.getX(0);
    };
    expect([0, 0.25, 1].map(paint)).toEqual([0, expect.closeTo(0.25, 5), 1]);
  });
});

describe("Sagrada Família tokens on the race page (package 043)", () => {
  it("are read by the race page, so the model is painted there and on a theme change", () => {
    const { ranges } = sagradaModel(ring);
    for (const key of new Set(ranges.flatMap((r) => (r.mix ? [r.key, r.mix[0]] : [r.key])))) expect(VIEW_TOKENS as readonly string[]).toContain(key);
  });
});

// Package 082: a second model for close up. Heights from sagradafamilia.org (booklets 5, 7 and 10, see landmarks.ts).
describe("Sagrada Família close up (package 082)", () => {
  const { geometry, ranges } = sagradaDetail(ring);
  const position = geometry.getAttribute("position");
  const jesus = towers.find((t) => t.name === "jesus")!;
  /** Box of all pieces of a part, in scene metres (x east, y up, z south). */
  const box = (part: string, key?: string) => {
    const b = new Box3();
    const v = new Vector3();
    for (const r of ranges) if (r.part === part && (!key || r.key === key)) for (let i = r.start; i < r.start + r.count; i++) b.expandByPoint(v.fromBufferAttribute(position, i));
    return b;
  };
  const middle = (part: string) => box(part).getCenter(new Vector3());

  it("has the parts one knows the church by", () => {
    const parts = new Set(ranges.map((r) => r.part));
    for (const part of [
      "apostle", "cone", "knob", "disc", "evangelist", "ox", "lion", "eagle", "angel", "mary", "crown", "star", "jesus", "cross",
      "nativity", "portal", "cypress", "passion", "column", "gallery", "nave", "aisle", "pediment", "rose", "fruit", "roof",
      "apse", "chapel", "sacristy", "cloister", "glory",
    ]) expect(parts, part).toContain(part);
  });

  it("stands on the ground and ends with the cross at 172.5 m, at most 17,500 triangles in one geometry", () => {
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 3);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(172.5, 3);
    expect(box("cross").max.y).toBeCloseTo(172.5, 3);
    expect(position.count / 3).toBeLessThanOrEqual(17_500);
    expect(geometry.index).toBeNull();
    for (const v of position.array as Float32Array) if (!Number.isFinite(v)) throw new Error("a corner without a place");
  });

  it("has the measured heights: cross 17 × 13.5 m, star 138 m, Evangelists 135 m, sacristy 43 m, apse pinnacles below 50 m", () => {
    const cross = box("cross");
    expect(cross.max.y - cross.min.y).toBeCloseTo(17, 1);
    // Turned with the church by about 45°, so the box is the diagonal of the four arms.
    expect(Math.hypot(cross.max.x - cross.min.x, cross.max.z - cross.min.z)).toBeGreaterThan(13.5);
    expect(box("star").max.y).toBeCloseTo(138, 1);
    for (const f of ["ox", "lion", "eagle", "angel"]) expect(box(f).max.y).toBeLessThanOrEqual(135.01);
    expect(Math.max(...["ox", "lion", "eagle", "angel", "wings"].map((f) => box(f).max.y))).toBeCloseTo(135, 1);
    expect(box("sacristy").max.y).toBeCloseTo(43, 1);
    expect(box("finial").max.y).toBeLessThanOrEqual(50);
    expect(box("finial").max.y).toBeGreaterThan(47);
    expect(box("disc").max.y).toBeLessThanOrEqual(120);
    expect(box("disc").max.y).toBeGreaterThan(98.5);
  });

  it("counts the pieces of the sources: 18 columns above 6 on the Passion facade, 7 chapels, 3 portals, 4 figures", () => {
    const n = (part: string) => ranges.filter((r) => r.part === part).length;
    expect(n("column")).toBe(6);
    expect(n("bone")).toBe(18);
    expect(n("window-apse")).toBe(7);
    expect(n("portal")).toBe(3);
    expect(n("apostle")).toBe(8);
    expect(n("evangelist")).toBe(4);
    expect(n("pediment-aisle")).toBe(12);
    expect(n("fruit")).toBe(12);
  });

  it("turns the facades the right way: Nativity north east, Passion south west, sacristy north west, Glory south east", () => {
    // Scene x is east, z is south.
    const nativity = middle("nativity");
    expect(nativity.x).toBeGreaterThan(jesus.x + 15);
    expect(-nativity.z).toBeGreaterThan(jesus.y + 15);
    const passion = middle("gallery");
    expect(passion.x).toBeLessThan(jesus.x - 15);
    expect(-passion.z).toBeLessThan(jesus.y - 15);
    const sacristy = middle("sacristy");
    expect(sacristy.x).toBeLessThan(jesus.x - 40);
    const glory = middle("glory");
    expect(glory.x).toBeGreaterThan(jesus.x + 15);
    expect(-glory.z).toBeLessThan(jesus.y - 15);
  });

  it("gives every vertex exactly one colour from a token of the view", () => {
    let at = 0;
    for (const r of ranges) {
      expect(r.start).toBe(at);
      at += r.count;
      expect(VIEW_TOKENS as readonly string[]).toContain(r.key);
      if (r.mix) expect(VIEW_TOKENS as readonly string[]).toContain(r.mix[0]);
    }
    expect(at).toBe(position.count);
    expect(geometry.getAttribute("color").count).toBe(at);
  });

  it("has the sound openings of the bell towers as a pattern of the shader, not as triangles", () => {
    const carve = geometry.getAttribute("carve") as BufferAttribute;
    expect(carve.count).toBe(position.count);
    for (const r of ranges.filter((r) => r.part === "apostle")) {
      const kinds = new Set<number>();
      for (let i = r.start; i < r.start + r.count; i++) kinds.add(carve.getZ(i));
      expect(kinds.has(1)).toBe(true);
    }
  });

  it("holds the model for the overview still: a change to it is meant, not a side effect", () => {
    const far = sagradaModel(ring);
    const cm = Int32Array.from(far.geometry.getAttribute("position").array as Float32Array, (v) => Math.round(v * 100));
    expect(cm.length / 9).toBe(6224);
    expect(createHash("sha256").update(cm).digest("hex")).toBe("9bae2fa295624d43d9ef1827e8d56db4bf25c6388e4490620e6f4a4135a260f8");
    expect(createHash("sha256").update(JSON.stringify(far.ranges)).digest("hex")).toBe("d92f39ff270412020cfaf72105642b19561e2e05efd460e06cdbb6ce20a06845");
  });
});

// Package 086: measured on photos of the church (Google Landmarks Dataset v2, Wikimedia Commons, see landmarks.ts).
describe("Sagrada Família after photos (package 086)", () => {
  const { geometry, ranges } = sagradaDetail(ring);
  const position = geometry.getAttribute("position");
  const carve = geometry.getAttribute("carve");
  const of = (part: string) => ranges.filter((r) => r.part === part);
  const box = (list: typeof ranges) => {
    const b = new Box3();
    const v = new Vector3();
    for (const r of list) for (let i = r.start; i < r.start + r.count; i++) b.expandByPoint(v.fromBufferAttribute(position, i));
    return b;
  };
  const place = (r: (typeof ranges)[number]) => {
    const c = box([r]).getCenter(new Vector3());
    return inChurch(c.x, -c.z);
  };

  it("puts the bell towers in two pairs with a wide gap between them, where the overview has them", () => {
    const near = of("apostle").map(place);
    for (const gap of gaps(near)) expect(gap).toBeGreaterThanOrEqual(1.8);
    for (const t of towers.filter((t) => t.name === "apostle")) {
      const far = inChurch(t.x, t.y);
      expect(Math.min(...near.map((p) => Math.hypot(p.across - far.across, p.along - far.along)))).toBeLessThan(0.5);
    }
  });

  it("has the middle towers where the overview has them and as wide, so nothing jumps when the models change", () => {
    for (const t of towers.filter((t) => t.name !== "apostle")) {
      // Farthest corner from the middle of the tower in the overview.
      const wide = of(t.name).map((r) => Math.max(...Array.from({ length: r.count }, (_, i) => Math.hypot(position.getX(r.start + i) - t.x, position.getZ(r.start + i) + t.y))));
      expect(Math.abs(Math.min(...wide) - t.r!), t.name).toBeLessThan(0.6);
    }
  });

  it("ends every bell tower the same way: pale cone, band, knob, filled disc on top, no cross and no green", () => {
    for (const tower of of("apostle")) {
      const at = place(tower);
      // The balls along the rim belong to the disc.
      const stack = [["cone"], ["band"], ["knob"], ["disc", "rim"]].map((parts) => {
        const mine = parts.flatMap(of).filter((r) => Math.hypot(place(r).across - at.across, place(r).along - at.along) < 2);
        expect(mine.length, parts[0]).toBeGreaterThanOrEqual(parts.length);
        for (const r of mine) expect([r.key, r.mix?.[0]]).not.toContain("flag-4");
        return box(mine);
      });
      for (let i = 1; i < 4; i++) expect(stack[i].getCenter(new Vector3()).y).toBeGreaterThan(stack[i - 1].getCenter(new Vector3()).y);
      const [cone, , , disc] = stack;
      expect(cone.min.y).toBeCloseTo(box([tower]).max.y, 0);
      expect(cone.max.y - cone.min.y).toBeGreaterThan(8);
      expect(cone.max.y - cone.min.y).toBeLessThan(11);
      expect(disc.max.y - disc.min.y).toBeGreaterThan(3.4);
      expect(disc.max.y - disc.min.y).toBeLessThan(4.6);
      // Filled: some of its stone lies right at its middle, seen from the front.
      const mid = disc.getCenter(new Vector3());
      let hole = Infinity;
      for (const r of of("disc")) for (let i = r.start; i < r.start + r.count; i++) hole = Math.min(hole, new Vector3().fromBufferAttribute(position, i).distanceTo(mid));
      expect(hole).toBeLessThan(0.9);
    }
    const tops = of("disc").map((r) => box([r]).max.y);
    expect(Math.min(...tops)).toBeGreaterThan(98);
    expect(Math.max(...tops)).toBeCloseTo(112, 0);
  });

  it("stands in the middle of its outline, the Jesus tower over the crossing", () => {
    const low = { across: [Infinity, -Infinity], along: [Infinity, -Infinity] };
    const outline = { across: [Infinity, -Infinity], along: [Infinity, -Infinity] };
    const grow = (b: typeof low, p: { across: number; along: number }) => {
      for (const k of ["across", "along"] as const) b[k] = [Math.min(b[k][0], p[k]), Math.max(b[k][1], p[k])];
    };
    for (let i = 0; i < position.count; i++) if (position.getY(i) < 3) grow(low, inChurch(position.getX(i), -position.getZ(i)));
    for (let i = 0; i < ring.length; i += 2) grow(outline, inChurch(ring[i], ring[i + 1]));
    for (const k of ["across", "along"] as const) expect(Math.abs((low[k][0] + low[k][1] - outline[k][0] - outline[k][1]) / 2), k).toBeLessThan(3);
    const jesus = place(of("jesus")[0]);
    expect(Math.hypot(jesus.across, jesus.along)).toBeLessThan(0.5);
    const ev = of("evangelist").map(place);
    expect(Math.abs(ev.reduce((a, p) => a + p.across, 0) / 4)).toBeLessThan(0.5);
    expect(Math.abs(ev.reduce((a, p) => a + p.along, 0) / 4)).toBeLessThan(0.5);
  });

  it("is dark at the Nativity facade, clearly lighter in the nave, a little darker in the apse, in both themes", () => {
    const css = readFileSync("src/styles/tokens.css", "utf8");
    const read = (from: string) => Object.fromEntries([...from.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
    const light = read(css.split("@media (prefers-color-scheme: dark)")[0]);
    const dark = { ...light, ...read(css.split(':root[data-theme="dark"]{')[1]) };
    const color = geometry.getAttribute("color");
    for (const tokens of [light, dark]) {
      paintModel(geometry, ranges, tokens);
      // Mean over the surface, with the shade a piece brings along (kind 5 of carve).
      const mean = (part: string) => {
        let [sum, area] = [0, 0];
        for (const r of of(part)) for (let i = r.start; i < r.start + r.count; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
          const size = b.sub(a).cross(c.sub(a)).length();
          const shade = [0, 1, 2].reduce((s, k) => s + (carve.getZ(i + k) === 5 ? carve.getX(i + k) : 0), 0) / 3;
          sum += size * (1 - shade) * (0.2126 * color.getX(i) + 0.7152 * color.getY(i) + 0.0722 * color.getZ(i));
          area += size;
        }
        return sum / area;
      };
      const stone = mean("nativity");
      expect(mean("aisle") / stone).toBeGreaterThan(1.4);
      expect(mean("gable") / stone).toBeGreaterThan(1.9);
      expect(mean("chapel") / stone).toBeLessThan(1);
      expect(mean("chapel") / stone).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("turns the walls of the chapels and their windows outwards", () => {
    const middle = { across: 0, along: -22 };
    for (const part of ["chapel", "window-apse"]) for (const r of of(part)) for (let i = r.start; i < r.start + r.count; i += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
      const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
      if (Math.abs(n.y) > 0.5) continue;
      const m = a.add(b).add(d).divideScalar(3);
      const at = inChurch(m.x, -m.z);
      const face = inChurch(jesusPart.x + n.x, jesusPart.y - n.z);
      expect(face.across * (at.across - middle.across) + face.along * (at.along - middle.along), part).toBeGreaterThan(0);
    }
  });

  it("draws the openings: every place of the shader is found and the pattern reaches the fragments", () => {
    const layer = createLandmarks(bcn.landmarks!);
    const near = (layer.object!.children as Mesh[]).find((m) => m.geometry.getAttribute("carve"))!;
    const { vertexShader, fragmentShader } = ShaderLib.lambert;
    const s = { vertexShader, fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
    (near.material as MeshLambertMaterial).onBeforeCompile(s, null as unknown as WebGLRenderer);
    const main = (code: string) => code.slice(code.indexOf("void main()"));
    for (const [attribute, varying] of [["carve", "vCarve"], ["grain", "vGrain"]]) {
      expect(s.vertexShader.slice(0, s.vertexShader.indexOf("void main()"))).toMatch(new RegExp(`attribute vec[34] ${attribute};`));
      expect(main(s.vertexShader)).toMatch(new RegExp(`${varying} = ${attribute};`));
      expect(main(s.fragmentShader)).toContain(`${varying}.`);
    }
    const varyings = (code: string) => [...code.matchAll(/varying (\w+ \w+);/g)].map((m) => m[1]).sort();
    expect(varyings(s.fragmentShader).filter((v) => !varyings(s.vertexShader).includes(v))).toEqual([]);
    expect(varyings(s.vertexShader).filter((v) => !varyings(vertexShader).includes(v))).toEqual(varyings(s.fragmentShader).filter((v) => !varyings(fragmentShader).includes(v)));
    // The pattern changes the colour before the light uses it.
    expect(main(s.fragmentShader).indexOf("vCarve.")).toBeLessThan(main(s.fragmentShader).indexOf("#include <lights_lambert_fragment>"));
    expect(near.geometry.getAttribute("carve").count).toBe(near.geometry.getAttribute("position").count);
    // Handsets lose the digits of a large sine, and some of them get a vector wrong that is filled in a loop.
    expect(s.fragmentShader).not.toMatch(/fract\(\s*sin/);
    expect(s.fragmentShader).not.toMatch(/\[[a-z]+\]\s*=[^=]/);
    // GLSL knows a function only below its definition.
    const functions = [...s.fragmentShader.matchAll(/^(?:float|vec[34]) (\w+)\(/gm)];
    expect(functions.map((f) => f[1])).toEqual(expect.arrayContaining(["roll", "blend", "patches", "tower", "masonry"]));
    for (const f of functions) expect(s.fragmentShader.search(new RegExp(`\\b${f[1]}\\(`)), f[1]).toBeGreaterThan(f.index);
  });
});

describe("Sagrada Família, one model at a time (package 082)", () => {
  const tokens = (hex: string) => Object.fromEntries(VIEW_TOKENS.map((k) => [k, hex]));
  const meshes = (l: ReturnType<typeof createLandmarks>) => l.object!.children as Mesh[];
  const tris = (m: Mesh) => m.geometry.getAttribute("position").count / 3;

  it("shows either the plain or the detailed model, never both, never none", () => {
    const layer = createLandmarks(bcn.landmarks!);
    expect(meshes(layer)).toHaveLength(2);
    const seen = () => meshes(layer).filter((m) => m.visible).map(tris);
    expect(seen()).toEqual([6224]);
    expect(layer.near).toBe(false);
    layer.setNear(true);
    expect(seen()).toHaveLength(1);
    expect(seen()[0]).toBeGreaterThan(6224);
    expect(layer.near).toBe(true);
    layer.setNear(false);
    expect(seen()).toEqual([6224]);
    expect(layer.near).toBe(false);
  });

  it("counts the patterns from the middle of the church, a kilometre from the origin the digits of a phone are too coarse", () => {
    const layer = createLandmarks(bcn.landmarks!);
    for (const [i, model] of [sagradaModel(ring), sagradaDetail(ring)].entries()) {
      const [mesh, want] = [meshes(layer)[i], new Box3().setFromBufferAttribute(model.geometry.getAttribute("position") as BufferAttribute)];
      const box = new Box3().setFromBufferAttribute(mesh.geometry.getAttribute("position") as BufferAttribute);
      expect(box.getCenter(new Vector3()).setY(0).length()).toBeLessThan(0.01);
      // The mesh stands where the model was built.
      const there = new Box3().setFromObject(mesh);
      expect(there.min.distanceTo(want.min)).toBeLessThan(0.01);
      expect(there.max.distanceTo(want.max)).toBeLessThan(0.01);
    }
  });

  it("keeps a landmark without a second model visible at any distance", () => {
    const hh = unpackScene(JSON.parse(readFileSync("public/data/hamburg-2026/scene.json", "utf8")));
    const layer = createLandmarks(hh.landmarks!);
    layer.setNear(true);
    expect(meshes(layer).map((m) => m.visible)).toEqual([true]);
  });

  it("paints both models again on a theme change", () => {
    const layer = createLandmarks(bcn.landmarks!);
    for (const hex of ["#D9C29B", "#6E6252"]) {
      layer.setColors!(tokens(hex), false);
      const want = new Color(hex);
      for (const m of meshes(layer)) {
        const c = m.geometry.getAttribute("color");
        for (const i of [0, Math.floor(c.count / 2), c.count - 1]) expect(c.getX(i)).toBeCloseTo(want.r, 5);
      }
    }
  });
});
