import { readFileSync } from "node:fs";
import { Box3, Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Vector3, type BufferAttribute, type MeshLambertMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { SIGHT_OSM, detailsFor, osmToDetails } from "../src/lib/details";
import { unpackScene, type OverpassElement } from "../src/lib/osm";
import { FIGURE_UNITS, FOLLOW_DIST_M, FOV_DEG, LOOK_AHEAD_M, LOOK_TILT, cameraPosition, createRig, figureScale, momentReach, projector, viewFrame, type Anchor, type Pose } from "../src/lib/view3d/camera";
import { fitRoads } from "../src/lib/view3d/geometry";
import { glances } from "../src/lib/view3d/glance";
import { createLandmarks, sagradaParts } from "../src/lib/view3d/landmarks";
import { lookAt, marksOf } from "../src/lib/view3d/moment";
import { SIGHTS } from "../src/lib/view3d/sights";
import { VIEW_TOKENS } from "../src/lib/view3d/view";
import { headingOf, makeLocal, makeTrack } from "../src/lib/view3d/world";

const DEG = Math.PI / 180;
const json = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const scene = unpackScene(json("public/data/barcelona-2027/scene.json"));
const details = detailsFor(json("public/data/barcelona-2027/details.json"), scene.buildings)!;
const track = makeTrack(json("src/content/races/barcelona-2027.json").course, makeLocal(scene.origin));
const box = (x: number, y: number, r: number) => [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r, x - r, y - r];

/** Heights as documented in sights.ts (m). */
const TOPS: Record<string, number> = {
  monumental: 33, "casa-batllo": 32, xemeneies: 72, colom: 60, "santa-maria-del-mar": 42, "tres-dragons": 20.1,
  "hotel-arts": 154, "torre-mapfre": 154, peix: 35, forum: 25, "torre-glories": 144.4, "arc-de-triomf": 29.8,
};

describe("sights of Barcelona", () => {
  it("every OSM element has a model and stands in details.json", () => {
    expect(Object.values(SIGHT_OSM).sort()).toEqual(Object.keys(SIGHTS).sort());
    expect(new Set(details.sights.map((s) => s.key))).toEqual(new Set(Object.keys(SIGHTS)));
  });

  it("models have the documented height, stand on the ground and on their outline, and stay small", () => {
    for (const s of details.sights) {
      const { geometry, ranges } = SIGHTS[s.key](s.ring, s.holes);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(Array.from(geometry.getAttribute("position").array).every(Number.isFinite), s.key).toBe(true);
      expect(min.y, s.key).toBeGreaterThan(-0.5);
      expect(min.y, s.key).toBeLessThan(0.5);
      if (TOPS[s.key]) expect(Math.abs(max.y - TOPS[s.key]), s.key).toBeLessThan(1);
      const xs = s.ring.filter((_, i) => i % 2 === 0);
      expect(min.x, s.key).toBeGreaterThan(Math.min(...xs) - 8);
      expect(max.x, s.key).toBeLessThan(Math.max(...xs) + 8);
      expect(geometry.getAttribute("position").count / 3, s.key).toBeLessThan(10_000);
      for (const r of ranges) expect(VIEW_TOKENS as readonly string[]).toContain(r.key);
    }
  });

  it("no block stands inside a model close up", () => {
    const gone = new Set(details.replaced);
    const glories = details.sights.find((s) => s.key === "torre-glories")!.ring;
    const [x, y] = [(Math.min(...glories.filter((_, i) => !(i % 2))) + Math.max(...glories.filter((_, i) => !(i % 2)))) / 2, glories[1]];
    const tall = scene.buildings.map((b, i) => ({ b, i })).filter(({ b }) => b.h > 140 && Math.hypot(b.ring[0] - x, b.ring[1] - y) < 60);
    expect(tall.length).toBeGreaterThan(0);
    for (const { i } of tall) expect(gone.has(i)).toBe(true);
  });

  it("leaves out a sight far from the course of another race", () => {
    const [type, id] = Object.keys(SIGHT_OSM)[5].split("/");
    const geometry = [[41.3758, 2.1777], [41.3759, 2.1777], [41.3759, 2.1779], [41.3758, 2.1777]].map(([lat, lon]) => ({ lat, lon }));
    const el = { type, id: Number(id), tags: {}, geometry } as OverpassElement;
    const near = osmToDetails([el], [[41.3757, 2.1776], [41.377, 2.18]], 600, { buildings: [], parks: [] });
    const far = osmToDetails([el], [[53.55, 9.99], [53.56, 9.99]], 600, { buildings: [], parks: [] });
    expect(near.sights.map((s) => s.key)).toEqual(["colom"]);
    expect(near.green).toEqual([]);
    expect(far.sights).toEqual([]);
  });
});

describe("Torre Glòries and Arc de Triomf after photos (packages 083 and 085)", () => {
  const make = (key: string) => {
    const { ring, holes } = details.sights.find((s) => s.key === key)!;
    const m = SIGHTS[key](ring, holes);
    const count = (part: string) => m.ranges.filter((r) => r.part === part).length;
    return { ...m, ring, count, triangles: m.geometry.getAttribute("position").count / 3 };
  };
  const middle = (ring: number[]) => [0, 1].map((k) => {
    const vs = ring.filter((_, i) => i % 2 === k);
    return (Math.min(...vs) + Math.max(...vs)) / 2;
  });

  it("the tower is one skin of wall and dome, without the water at its foot, within 3,500 triangles", () => {
    const { geometry, ranges, triangles } = make("torre-glories");
    expect(new Set(ranges.map((r) => r.part))).toEqual(new Set(["skin"]));
    expect(triangles).toBeLessThanOrEqual(3500);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.max.y).toBeCloseTo(144.4, 1);
  });

  it("the tower is as wide as documented: 39.4 × 35.4 m up to 76 m, about 32 × 28 m where the dome starts at 115 m", () => {
    const { geometry } = make("torre-glories");
    geometry.computeBoundingBox();
    const { x: cx, z: cz } = geometry.boundingBox!.getCenter(new Vector3());
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    const reach = (y: number) => {
      const ds = Array.from({ length: 180 }, (_, i) => {
        const out = new Vector3(Math.cos((i * Math.PI) / 180), 0, Math.sin((i * Math.PI) / 180));
        const hits = new Raycaster(new Vector3(cx, y, cz).addScaledVector(out, -50), out, 0, 100).intersectObject(mesh);
        return hits.at(-1)!.distance - hits[0].distance;
      });
      return [Math.max(...ds), Math.min(...ds)];
    };
    for (const y of [1, 75]) {
      expect(Math.abs(reach(y)[0] - 39.4), String(y)).toBeLessThan(1);
      expect(Math.abs(reach(y)[1] - 35.4), String(y)).toBeLessThan(1);
    }
    expect(Math.abs(reach(115)[0] - 32)).toBeLessThan(1.5);
    expect(Math.abs(reach(115)[1] - 28)).toBeLessThan(1.5);
  });

  it("the tower is smooth: neighbouring faces share their normals", () => {
    const { geometry } = make("torre-glories");
    const [pos, normal] = [geometry.getAttribute("position"), geometry.getAttribute("normal")];
    const seen = new Map<string, Vector3>();
    for (let i = 0; i < pos.count; i++) {
      const at = new Vector3().fromBufferAttribute(pos, i);
      if (at.y > 144) continue;
      const key = at.toArray().map((v) => v.toFixed(2)).join();
      const n = new Vector3().fromBufferAttribute(normal, i);
      expect(n.distanceTo(seen.get(key) ?? n), key).toBeLessThan(0.05);
      seen.set(key, n);
    }
    expect(seen.size).toBeGreaterThan(500);
  });

  it("the pattern of the tower goes round the middle of its outline", () => {
    const { ranges, ring } = make("torre-glories");
    const [cx, cy] = middle(ring);
    for (const r of ranges) {
      expect(Math.abs(r.grain![0] - cx)).toBeLessThan(0.5);
      expect(Math.abs(r.grain![1] + cy)).toBeLessThan(0.5);
    }
  });

  /** Lowest and highest point and reach along the promenade front (u) of all runs of a part. */
  const span = (m: ReturnType<typeof make>, part: string) => {
    const [cx, cy] = middle(m.ring);
    const pos = m.geometry.getAttribute("position");
    const [us, hs]: number[][] = [[], []];
    for (const r of m.ranges.filter((r) => r.part === part)) for (let i = r.start; i < r.start + r.count; i++) {
      us.push((pos.getX(i) - cx + (-pos.getZ(i) - cy)) * Math.SQRT1_2);
      hs.push(pos.getY(i));
    }
    return { from: Math.min(...hs), to: Math.max(...hs), wide: Math.max(...us) - Math.min(...us) };
  };

  it("the arch has the parts of the real one at the heights measured on photos, within 6,900 triangles", () => {
    const m = make("arc-de-triomf");
    const parts: Record<string, number> = { cupola: 8, crown: 8, fame: 12, frieze: 4, wreath: 2, crest: 2, lion: 4, bat: 4, square: 12 };
    for (const [part, n] of Object.entries(parts)) expect(m.count(part), part).toBe(n);
    const heights: Record<string, [number, number]> = {
      stone: [0, 0.45], splay: [0.45, 2.2], plinth: [2.2, 4.1], stripes: [4.4, 8.3], band: [9, 10], wreath: [10.35, 18.35], leaf: [11.4, 18.9],
      corbels: [19.5, 20.1], frieze: [20.4, 22.9], fame: [20.85, 23.3], wings: [22.2, 23.9], cornice: [24.1, 25.5], gallery: [24.1, 26], crest: [24.3, 27.5], cupola: [26, 28.1], crown: [28.4, 29.8],
    };
    for (const [part, [from, to]] of Object.entries(heights)) {
      expect(Math.abs(span(m, part).from - from), `${part} from`).toBeLessThan(0.3);
      expect(Math.abs(span(m, part).to - to), `${part} to`).toBeLessThan(0.3);
    }
    expect(Math.abs(span(m, "gallery").wide - 29.8)).toBeLessThan(0.4);
    m.geometry.computeBoundingBox();
    expect(m.geometry.boundingBox!.max.y).toBeCloseTo(29.8, 1);
    expect(m.triangles).toBeLessThanOrEqual(6900);
  });

  it("the arch is brick and stone, nothing green, golden or white", () => {
    expect(new Set(make("arc-de-triomf").ranges.map((r) => r.key))).toEqual(new Set(["landmark-arc", "landmark-red", "landmark", "landmark-new"]));
  });

  it("the way through the arch is free, 10.6 m wide and up to 16.5 m high, and the course runs through it", () => {
    const { geometry, ring } = make("arc-de-triomf");
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    const [cx, cy] = middle(ring);
    // Along the promenade, north west to south east, and across it.
    const [along, across] = [new Vector3(1, 0, 1).normalize(), new Vector3(1, 0, -1).normalize()];
    const hits = (u: number, h: number) => new Raycaster(new Vector3(cx, h, -cy).addScaledVector(across, u).addScaledVector(along, -40), along, 0, 80).intersectObject(mesh).length;
    for (const u of [-4.7, -4, -2, 0, 2, 4, 4.7]) for (const h of [0.2, 1, 3, 6, 10, 13]) expect(hits(u, h), `${u}, ${h}`).toBe(0);
    for (const u of [-5.1, 5.1]) for (const h of [3, 6]) expect(hits(u, h), `${u}, ${h}`).toBe(0);
    expect(hits(0, 16.2)).toBe(0);
    expect(hits(0, 17)).toBeGreaterThan(0);
    for (const u of [-5.8, 5.8]) expect(hits(u, 6), String(u)).toBeGreaterThan(0);
    const near = Array.from({ length: 60 }, (_, i) => track.at(42.09 + i * 0.001)).filter((p) => Math.hypot(p.x - cx, p.y - cy) < 7);
    expect(near.length).toBeGreaterThan(5);
    for (const p of near) expect(Math.abs((p.x - cx) * across.x - (p.y - cy) * across.z)).toBeLessThan(1);
  });

  it("the arch is closed: from above and from all sides one sees outsides only, never through a tower to the ground", () => {
    const { geometry, ring } = make("arc-de-triomf");
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    const [cx, cy] = middle(ring);
    const target = new Vector3(cx, 0, -cy);
    let seen = 0;
    for (const [turn, tilt] of [[0, 90], [45, 60], [225, 35], [135, 50], [315, 50], [15, 40], [100, 45], [190, 40]]) {
      const [t, e] = [turn * DEG, tilt * DEG];
      const back = new Vector3(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e));
      const right = new Vector3(Math.cos(t), 0, -Math.sin(t));
      const up = new Vector3().crossVectors(back, right);
      for (let i = -16; i <= 16; i++) for (let j = -5; j <= 27; j++) {
        const from = target.clone().addScaledVector(right, 1.09 * i + 0.11).addScaledVector(up, 1.09 * j + 0.07).addScaledVector(back, 80);
        const hits = new Raycaster(from, back.clone().negate(), 0, 200).intersectObject(mesh);
        if (!hits.length) continue;
        seen++;
        // The wings of the Fames are two faces in one place, the one towards the camera is drawn.
        const first = hits.filter((h) => h.distance < hits[0].distance + 1e-3).map((h) => h.face!.normal.dot(back));
        expect(Math.max(...first), `${turn}°, ${tilt}°, ${hits[0].point.toArray().map((v) => v.toFixed(1))}`).toBeGreaterThan(-1e-3);
      }
    }
    expect(seen).toBeGreaterThan(2000);
  }, 20_000);

  it("each is one mesh, and only these two bring a surface of their own", () => {
    const layer = createLandmarks(details.sights, SIGHTS);
    const own = details.sights.map((s, i) => {
      const grain = (layer.object!.children[i] as Mesh).geometry.getAttribute("grain");
      return { key: s.key, own: Array.from({ length: grain.count }, (_, k) => grain.getW(k)).some((w) => w > 1) };
    });
    expect(layer.object!.children).toHaveLength(details.sights.length);
    expect(own.filter((o) => o.own).map((o) => o.key).sort()).toEqual(["arc-de-triomf", "torre-glories"]);
  });

  it("each counts its patterns from its own middle, the surfaces of the two move along", () => {
    const layer = createLandmarks(details.sights, SIGHTS);
    for (const [i, s] of details.sights.entries()) {
      const mesh = layer.object!.children[i] as Mesh;
      const box = new Box3().setFromBufferAttribute(mesh.geometry.getAttribute("position") as BufferAttribute);
      expect(box.getCenter(new Vector3()).setY(0).length(), s.key).toBeLessThan(0.01);
      const want = new Box3().setFromBufferAttribute(SIGHTS[s.key](s.ring, s.holes).geometry.getAttribute("position") as BufferAttribute);
      const there = new Box3().setFromObject(mesh);
      expect(there.min.distanceTo(want.min) + there.max.distanceTo(want.max), s.key).toBeLessThan(0.01);
      const grain = mesh.geometry.getAttribute("grain");
      // The middle of the pattern: of the whole tower, of a pier or a tower of the arch.
      const reach = s.key === "torre-glories" ? 0.5 : 18;
      for (let k = 0; k < grain.count; k += 3) if (grain.getW(k) > 1) expect(Math.hypot(grain.getX(k), grain.getY(k)), s.key).toBeLessThan(reach);
    }
  });

  it("the surfaces reach the shader of three.js, and the tower gets its colours from the tokens", () => {
    const layer = createLandmarks(details.sights, SIGHTS);
    const material = (layer.object!.children[0] as Mesh).material as MeshLambertMaterial;
    const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader } as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile!(shader, null as unknown as WebGLRenderer);
    // Each stands behind a chunk of three.js that has to be there under this name.
    for (const s of ["attribute vec4 grain;", "vGrain = grain;", "vSpot.xz -= grain.xy;"]) expect(shader.vertexShader, s).toContain(s);
    for (const s of ["varying vec4 vGrain;", "vec3 tower(", "vec3 masonry(", "diffuseColor.rgb = tower(", "diffuseColor.rgb = masonry("]) expect(shader.fragmentShader, s).toContain(s);
    // Handsets lose the digits of a large sine: chance comes without one.
    expect(shader.fragmentShader).not.toMatch(/fract\(\s*sin/);
    const tokens = Object.fromEntries(VIEW_TOKENS.map((t, i) => [t, `#${(0x102030 + i * 0x010305).toString(16)}`]));
    layer.setColors!(tokens, false);
    const want = ["landmark-sheet-red", "landmark-sheet-blue", "landmark-glass"].map((t) => new Color(tokens[t]).getHex());
    expect((shader.uniforms.sheets.value as Color[]).map((c) => c.getHex())).toEqual(want);
  });
});

const gone = new Set(details.replaced);
const { tops } = createLandmarks(details.sights, SIGHTS);
const houses = scene.buildings.filter((_, i) => !gone.has(i));
const glanceAt = glances(track, houses, details.sights.map((s, i) => ({ ...s, top: tops[i] })));
const look = (km: number, reach = momentReach(FOV_DEG)) => glanceAt(km, reach);
// The race page at 1280 × 800 and 390 × 844: canvas and the edges HUD, panel and sheet cover, measured on 23.12., the right edge on 30.12.
const frames = {
  desktop: { ...viewFrame(1280, 640, { top: 118, right: 362, bottom: 0, left: 0 }), height: 640 },
  phone: { ...viewFrame(390, 693, { top: 102, right: 0, bottom: 218, left: 0 }), height: 693 },
};
const overview: Pose = { x: 0, y: 0, dist: 9000, tilt: 50 * DEG, heading: Math.PI / 2 };
/** The settled follow camera at `km`, looking at a landmark from the distance it really has. */
const poseAt = (km: number, fovDeg: number, at: (km: number, reach: number) => Anchor["look"] = look) => {
  const rig = createRig(overview, { mode: "follow" });
  rig.setFov(fovDeg);
  const ahead = track.at(km + LOOK_AHEAD_M / 1000);
  const l = at(km, rig.reach);
  return { look: l, pose: rig.step(0, { x: ahead.x, y: ahead.y, heading: headingOf(track.at(km)), look: l }) };
};
/** Whether a house stands between a and b, looked up every 5 m. */
const hidden = (a: readonly number[], b: readonly number[]) => {
  const inside = (r: number[], x: number, y: number) => {
    let c = false;
    for (let i = 0; i + 3 < r.length; i += 2) if (r[i + 1] > y !== r[i + 3] > y && x < ((r[i + 2] - r[i]) * (y - r[i + 1])) / (r[i + 3] - r[i + 1]) + r[i]) c = !c;
    return c;
  };
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const near = houses.filter((h) => h.h > Math.min(a[2], b[2]) && Math.hypot(h.ring[0] - (a[0] + b[0]) / 2, h.ring[1] - (a[1] + b[1]) / 2) < len / 2 + 150);
  for (let d = 5; d < len - 5; d += 5) {
    const [x, y, z] = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * d) / len);
    if (near.some((h) => h.h > z + 0.5 && inside(h.ring, x, y))) return true;
  }
  return false;
};

describe("glances", () => {
  it("come before the Monumental, Colom, the port towers and the Torre Glòries, and not in between", () => {
    for (const km of [1.4, 23.55, 26.9, 32.9]) expect(look(km)?.weight, String(km)).toBeGreaterThan(0.9);
    for (const km of [0.2, 10, 20, 29, 38]) expect(look(km), String(km)).toBeUndefined();
  });

  it("come and go without a jump", () => {
    let prev = 0;
    for (let km = 0; km < 42; km += 0.004) {
      const w = look(km)?.weight ?? 0;
      expect(Math.abs(w - prev), km.toFixed(3)).toBeLessThan(0.09);
      prev = w;
    }
  });

  it("look higher and from further away at a tower than at a house, so all of it is in the frame", () => {
    const [low, tower] = [look(1.4)!, look(32.86)!];
    expect(low.share).toBeCloseTo(0.55, 2);
    expect(tower.share).toBeGreaterThanOrEqual(1);
    expect(tower.lift).toBeGreaterThan(2 * low.lift);
  });

  for (const [name, f] of Object.entries(frames)) {
    it(`show a tower up to its tip and the runner in the free area at full weight, ${name}`, () => {
      for (const [from, to] of [[26.5, 27.2], [32.6, 33.2]]) {
        let n = 0;
        for (let km = from; km < to; km += 0.01) {
          const { look: l, pose } = poseAt(km, f.fovDeg);
          if (!l || l.weight < 0.999) continue;
          n++;
          const project = projector(pose, f.aspect, f.fovDeg);
          const p = track.at(km);
          for (const [x, y, up, what] of [[p.x, p.y, 0, "runner feet"], [p.x, p.y, 20, "runner head"], [l.x, l.y, from > 30 ? 144.4 : 154, "tip"]] as const) {
            const s = project(x, y, up);
            expect(Math.abs(s.x), `${what} at km ${km.toFixed(2)}, x`).toBeLessThanOrEqual(0.95);
            expect(Math.abs(s.y), `${what} at km ${km.toFixed(2)}, y`).toBeLessThanOrEqual(0.95);
          }
        }
        expect(n, `points from km ${from}`).toBeGreaterThanOrEqual(5);
      }
    });

    it(`have no house between runner, camera and building where the camera really stands, ${name}`, () => {
      let n = 0;
      for (let km = 0; km < 42.1; km += 0.02) {
        const { look: l, pose } = poseAt(km, f.fovDeg);
        if (!l || l.weight < 0.95) continue;
        n++;
        const [p, eye] = [track.at(km), cameraPosition(pose)];
        const top = Math.max(...details.sights.map((s, i) => (Math.hypot(s.ring[0] - l.x, s.ring[1] - l.y) < 150 ? tops[i] : 0)));
        expect(hidden([p.x, p.y, 3], eye), `runner at km ${km.toFixed(2)}`).toBe(false);
        expect(hidden([l.x, l.y, 0.6 * top], eye), `building at km ${km.toFixed(2)}`).toBe(false);
      }
      expect(n).toBeGreaterThan(20);
    });
  }

  it("do not happen with a house between camera and runner", () => {
    const sight = { key: "x", ring: box(track.at(1).x, track.at(1).y, 5), top: 40 };
    const wall = { ring: box(track.at(0.7).x, track.at(0.7).y, 95), h: 300 };
    expect(glances(track, [], [sight])(0.8, 300)?.weight).toBeGreaterThan(0.9);
    expect(glances(track, [wall], [sight])(0.8, 300)).toBeUndefined();
  });

  it("do not happen with a house in the way that only the camera further back on the phone has before it", () => {
    const [a, b] = [track.at(29.5), track.at(29.9)];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const sight = { key: "x", ring: box(b.x, b.y, 5), top: 150 };
    // 500 m behind the building's end of the window, the camera on the desktop stands before it.
    const wall = { ring: box(a.x - (470 * (b.x - a.x)) / len, a.y - (470 * (b.y - a.y)) / len, 60), h: 300 };
    const at = glances(track, [wall], [sight]);
    expect(at(29.6, 300)?.weight).toBeGreaterThan(0.9);
    expect(at(29.6, 600)?.weight ?? 0).toBeLessThan(0.1);
    expect(at(29.6, 300)?.weight).toBeGreaterThan(0.9);
  });

  it("turn the camera above the roofs, and not in 2D", () => {
    const a = { x: 0, y: 0, heading: 0, look: { x: 100, y: 100, weight: 1, lift: 20, share: 0.55 } };
    const settle = (flat: boolean) => {
      const rig = createRig(overview, { mode: "follow" });
      rig.setFlat(flat);
      let p = rig.step(1 / 60, a);
      for (let i = 0; i < 300; i++) p = rig.step(1 / 60, a);
      return p;
    };
    expect(settle(false)).toMatchObject({ dist: FOLLOW_DIST_M, lift: 20 });
    expect(settle(false).tilt).toBeCloseTo(LOOK_TILT, 6);
    expect(settle(false).heading).toBeCloseTo(Math.PI / 4, 3);
    expect(settle(true).lift).toBeUndefined();
  });
});

describe("the camera at the Sagrada Família stands above the roofs", () => {
  const marks = marksOf(scene.landmarks!, track);
  const ring = scene.landmarks!.find((l) => l.key === "sagrada-familia")!.ring;
  const church = sagradaParts(ring).find((p) => p.name === "jesus")!;
  for (const [name, f] of Object.entries(frames)) {
    it(`shows the head of the runner and the church down to its gables from 300 to 150 m before, ${name}`, () => {
      let n = 0;
      for (let km = marks[0].km - 0.3; km < marks[0].km - 0.15; km += 0.01) {
        const { look: l, pose } = poseAt(km, f.fovDeg, (k) => lookAt(marks, k));
        expect(l!.weight).toBeCloseTo(1, 6);
        n++;
        const [p, eye] = [track.at(km), cameraPosition(pose)];
        expect(hidden([p.x, p.y, 0.85 * FIGURE_UNITS * figureScale(pose.dist, f.height, pose.tilt)], eye), `runner at km ${km.toFixed(2)}`).toBe(false);
        expect(hidden([church.x, church.y, 20], eye), `church at km ${km.toFixed(2)}`).toBe(false);
      }
      expect(n).toBeGreaterThanOrEqual(15);
    });
  }
});

describe("fitRoads: trees and streets fit together", () => {
  const street = { w: 12, line: [0, 0, 100, 0] };
  const course = [0, 50, 100, 50];
  const fit = (trees: number[]) => fitRoads(trees, [street], course, 10);

  it("draws a street as narrow as the trees at its kerb say", () => {
    const { streets, trees } = fit([20, 4.5, 60, -5]);
    expect(trees).toEqual([20, 4.5, 60, -5]);
    expect(streets[0].w).toBe(8);
  });

  it("leaves out a tree in the middle of a street or on the course, and keeps the width", () => {
    const { streets, trees } = fit([20, 1, 40, 53, 60, 20]);
    expect(trees).toEqual([60, 20]);
    expect(streets[0]).toBe(street);
  });

  it("keeps a tree beside the street and beside the course", () => {
    expect(fit([20, 7, 40, 56]).trees).toEqual([20, 7, 40, 56]);
  });

  it("leaves out a tree on a further strip without trees, and does not narrow a street for it", () => {
    const { streets, trees } = fitRoads([20, 57, 60, 20, 80, 5], [street], course, 10, { clear: [{ w: 18, line: [0, 50, 50, 50] }, { w: 3, line: [75, 5, 85, 5] }] });
    expect(trees).toEqual([60, 20]);
    expect(streets[0]).toBe(street);
  });

  it("a crossing is no wider than the narrowed street it lies on", () => {
    const streets = [{ w: 12, line: [0, 0, 100, 0] }, { w: 7, line: [50, 0, 50, 80] }, { w: 9, line: [100, 0, 200, 0] }];
    // One tree each at the kerb of the first two: 8 m and 4 m are left.
    const trees = [20, 4.5, 52.5, 40];
    // On the first street, at the corner with the side street, at the end where the third one goes on, and on the side street.
    const crossings = [20, 0.5, 0, 12, 50, 0, 180, 12, 100, 0, 0, 9, 50, 30, 90, 7, 150, 0, 0, 9];
    expect(fitRoads(trees, streets, course, 10, { crossings }).crossings).toEqual([20, 0.5, 0, 8, 50, 0, 180, 8, 100, 0, 0, 8, 50, 30, 90, 4, 150, 0, 0, 9]);
  });

  it("no crossing in Barcelona is wider than the street it lies on", () => {
    const trees: number[] = json("public/data/barcelona-2027/trees.json");
    const { streets, crossings } = fitRoads(trees, details.streets, track.xy.flat(), 10, { crossings: details.crossings });
    expect(crossings).toHaveLength(details.crossings.length);
    const distance = (line: number[], x: number, y: number) => {
      let best = Infinity;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [dx, dy] = [line[i + 2] - line[i], line[i + 3] - line[i + 1]];
        const t = Math.max(0, Math.min(1, ((x - line[i]) * dx + (y - line[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - line[i] - t * dx, y - line[i + 1] - t * dy));
      }
      return best;
    };
    let narrower = 0;
    for (let i = 0; i < crossings.length; i += 4) {
      const [x, y, , w] = crossings.slice(i, i + 4);
      const d = streets.map((s) => distance(s.line, x, y));
      expect(w, `${x}, ${y}`).toBeLessThanOrEqual(streets[d.indexOf(Math.min(...d))].w);
      if (w < details.crossings[i + 3]) narrower++;
    }
    expect(narrower).toBeGreaterThan(50);
  });

  it("leaves no tree on a carriageway or on the course band in Barcelona", () => {
    const trees: number[] = json("public/data/barcelona-2027/trees.json");
    const line = track.xy.flat();
    const { streets, trees: kept } = fitRoads(trees, details.streets, line, 10);
    expect(kept.length / 2).toBeGreaterThan(0.9 * (trees.length / 2));
    expect(fitRoads(kept, streets, line, 10).trees).toHaveLength(kept.length);
    expect(Math.min(...streets.map((s) => s.w))).toBeGreaterThanOrEqual(2);
  });
});
