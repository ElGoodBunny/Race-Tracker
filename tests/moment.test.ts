import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import bcnJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { unpackScene } from "../src/lib/osm";
import { FOLLOW_DIST_M, LOOK_AHEAD_M, TRANSITION_S, cameraPosition, createRig, depthOf, fitOverview, freeTilt, momentDepth, projector, viewFrame, type Anchor, type Pose } from "../src/lib/view3d/camera";
import { sagradaParts } from "../src/lib/view3d/landmarks";
import { landmarkKm, lookAt, marksOf, momentWeight } from "../src/lib/view3d/moment";
import { depthRange } from "../src/lib/view3d/scene";
import { headingOf, makeLocal, makeTrack } from "../src/lib/view3d/world";

// Package 047: near a landmark with a model the follow camera turns to it and gets flatter, so its towers show.
const course = bcnJson.course as unknown as CourseData;
const scene = unpackScene(JSON.parse(readFileSync("public/data/barcelona-2027/scene.json", "utf8")));
const track = makeTrack(course, makeLocal(scene.origin));
const ring = scene.landmarks!.find((l) => l.key === "sagrada-familia")!.ring;
const jesus = sagradaParts(ring).find((p) => p.name === "jesus")!;
const markKm = landmarkKm(track, jesus.x, jesus.y);
const overview: Pose = fitOverview(track.xy, 4 / 3);
const FRAME = 1 / 60;

const marks = marksOf(scene.landmarks!, track);
const look = (km: number) => lookAt(marks, km);
const anchorAt = (km: number, withLook = true): Anchor => {
  const ahead = track.at(km + LOOK_AHEAD_M / 1000);
  return { x: ahead.x, y: ahead.y, heading: headingOf(track.at(km)), ...(withLook ? { look: look(km) } : {}) };
};

describe("landmark km", () => {
  it("puts the Sagrada Família at km 13.9 ± 0.3, as the roadmap does", () => {
    expect(Math.abs(markKm - 13.9)).toBeLessThan(0.3);
  });
});

describe("momentWeight", () => {
  it("is 0 until 450 m before, 1 from 300 to 150 m before, 0 again at the landmark", () => {
    expect(momentWeight(markKm - 1, markKm)).toBe(0);
    expect(momentWeight(markKm - 0.45, markKm)).toBe(0);
    expect(momentWeight(markKm - 0.3, markKm)).toBe(1);
    expect(momentWeight(markKm - 0.15, markKm)).toBe(1);
    expect(momentWeight(markKm - 0.05, markKm)).toBeGreaterThan(0);
    expect(momentWeight(markKm - 0.05, markKm)).toBeLessThan(1);
    expect(momentWeight(markKm, markKm)).toBe(0);
    expect(momentWeight(markKm + 0.1, markKm)).toBe(0);
    expect(momentWeight(markKm + 2, markKm)).toBe(0);
  });

  it("changes smoothly, at most 2 % per metre", () => {
    for (let k = markKm - 0.6; k < markKm + 0.3; k += 0.001) {
      expect(Math.abs(momentWeight(k + 0.001, markKm) - momentWeight(k, markKm))).toBeLessThanOrEqual(0.02);
    }
  });
});

describe("rig near a landmark", () => {
  const km = markKm - 0.2;
  const settle = (rig: ReturnType<typeof createRig>, a: Anchor) => {
    let p = rig.step(0, a);
    for (let i = 0; i < 300; i++) p = rig.step(FRAME, a);
    return p;
  };

  it("does nothing with reduced motion", () => {
    const a = settle(createRig(overview, { mode: "follow", cut: true }), anchorAt(km));
    const b = settle(createRig(overview, { mode: "follow", cut: true }), anchorAt(km, false));
    expect(a).toEqual(b);
  });

  it("does nothing in the overview, in 2D and with a free camera", () => {
    expect(settle(createRig(overview), anchorAt(km))).toEqual(settle(createRig(overview), anchorAt(km, false)));
    const flat = (withLook: boolean) => {
      const r = createRig(overview, { mode: "follow" });
      r.setFlat(true);
      return settle(r, anchorAt(km, withLook));
    };
    expect(flat(true)).toEqual(flat(false));
    const r = createRig(overview, { mode: "follow" });
    const before = settle(r, anchorAt(markKm - 1));
    r.release(before);
    expect(settle(r, anchorAt(km))).toEqual(before);
  });

  it("does nothing far from the landmark", () => {
    const k = markKm - 1;
    expect(settle(createRig(overview, { mode: "follow" }), anchorAt(k))).toEqual(settle(createRig(overview, { mode: "follow" }), anchorAt(k, false)));
  });

  it("keeps a longer zoom of the user", () => {
    const r = createRig(overview, { mode: "follow" });
    r.setFollow(400);
    expect(settle(r, anchorAt(km)).dist).toBe(400);
  });

  // Canvas and the edges HUD, panel and sheet cover, measured on /dev/live on 02.12., the right edge on 30.12. (coveredEdges in live-stage.ts).
  const frames = {
    "desktop 1200 × 900": viewFrame(1134, 708, { top: 118, right: 324, bottom: 0, left: 0 }),
    "phone 390 × 844": viewFrame(340, 606, { top: 102, right: 0, bottom: 218, left: 0 }),
  };
  for (const [name, f] of Object.entries(frames)) {
    it(`shows the runner and the top of the Jesus tower in the free area from 300 to 150 m before, ${name}`, () => {
      for (let k = markKm - 0.3; k <= markKm - 0.15; k += 0.01) {
        const rig = createRig(overview, { mode: "follow" });
        rig.setFov(f.fovDeg);
        const pose = settle(rig, anchorAt(k));
        const project = projector(pose, f.aspect, f.fovDeg);
        const runner = track.at(k);
        for (const [x, y, up, what] of [[runner.x, runner.y, 0, "runner feet"], [runner.x, runner.y, 2, "runner head"], [jesus.x, jesus.y, 172.5, "cross"]] as const) {
          const s = project(x, y, up);
          expect(s.depth, `${what} at km ${k.toFixed(2)}`).toBeGreaterThan(0);
          expect(Math.abs(s.x), `${what} at km ${k.toFixed(2)}, x`).toBeLessThanOrEqual(0.95);
          expect(Math.abs(s.y), `${what} at km ${k.toFixed(2)}, y`).toBeLessThanOrEqual(0.95);
        }
      }
    });
  }

  it("moves the camera without jumps when the runner comes, passes and leaves", () => {
    const r = createRig(overview, { mode: "follow" });
    let last = cameraPosition(r.step(0, anchorAt(markKm - 0.6)));
    // 4 m per frame: the fastest replay (60×) at 4:10 min/km. Without the landmark the camera moves 4 m per frame.
    for (let k = markKm - 0.6; k < markKm + 0.3; k += 0.004) {
      const p = cameraPosition(r.step(FRAME, anchorAt(k)));
      expect(Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])).toBeLessThan(20);
      last = p;
    }
  });
});

describe("how far one sees in the moment (package 082)", () => {
  it("ends behind the landmark, never further than before and never closer than the city around the runner", () => {
    // Fog starts at 900/140 of this depth (depthRange in scene.ts).
    const clear = (d: number) => (momentDepth(d) * 900) / 140;
    for (const d of [300, 500, 680, 800]) expect(clear(d)).toBeGreaterThan(d);
    expect(momentDepth(2000)).toBe(145);
    expect(momentDepth(0)).toBeGreaterThanOrEqual(80);
    expect(momentDepth(500)).toBeLessThanOrEqual(momentDepth(700));
    // Zoomed out the follow camera sees further, so the fog stays further away.
    expect(momentDepth(400, 400)).toBeGreaterThan(momentDepth(400, 230));
  });
});

describe("depth at a landmark (package 084)", () => {
  const fovs = { desktop: viewFrame(1280, 640, { top: 118, right: 362, bottom: 0, left: 0 }).fovDeg, phone: viewFrame(390, 693, { top: 102, right: 0, bottom: 218, left: 0 }).fovDeg };
  const at = (km: number, l: Anchor["look"]): Anchor => ({ ...anchorAt(km, false), look: l });
  const moment = at(markKm - 0.2, look(markKm - 0.2));
  /** A glance (glance.ts) at a tower 250 m ahead, far away from the Sagrada Família. */
  const tower = track.at(30.25);
  const glance = at(30, { x: tower.x, y: tower.y, weight: 1, lift: 90, share: 1.1 });
  const rigFor = (fov: number) => {
    const rig = createRig(overview, { mode: "follow" });
    rig.setFov(fov);
    return rig;
  };
  const settle = (rig: ReturnType<typeof createRig>, a: Anchor) => {
    let p = rig.step(0, a);
    for (let i = 0; i < 300; i++) p = rig.step(FRAME, a);
    return p;
  };
  const fogNear = (p: Pose) => depthRange(depthOf(p)).fogNear;

  for (const [name, fov] of Object.entries(fovs)) {
    it(`does not change when the user takes the camera, in the moment, in a glance and in one after the other, ${name}`, () => {
      for (const stops of [[moment], [glance], [moment, glance], [glance, moment]]) {
        const rig = rigFor(fov);
        let pose = rig.step(0, stops[0]);
        for (const a of stops) pose = settle(rig, a);
        expect(depthOf(pose)).toBeLessThan(FOLLOW_DIST_M);
        // Flatter than the free camera may be, it would jump up under the hand.
        expect(pose.tilt).toBeGreaterThan(freeTilt(pose.dist, 1.15 * overview.dist));
        rig.release(pose);
        expect(depthOf(rig.step(FRAME, stops[0], pose))).toBeCloseTo(depthOf(pose), 6);
      }
    });

    it(`grows on the way out, so the landmark stays before the fog, and does not shrink on the way in, ${name}`, () => {
      const rig = rigFor(fov);
      const pose = settle(rig, moment);
      const taken = depthOf(pose);
      rig.release(pose);
      let last = taken;
      for (const f of [1.6, 1.6 ** 2, 1.6 ** 3, 1.6 ** 4]) {
        const dist = pose.dist * f;
        const p = rig.step(FRAME, moment, { ...pose, dist, tilt: Math.max(pose.tilt, freeTilt(dist, 1.15 * overview.dist)) });
        expect(depthOf(p)).toBeGreaterThan(last);
        expect(depthOf(p)).toBeLessThanOrEqual(p.dist);
        const [x, y] = cameraPosition(p);
        expect(fogNear(p), `mal ${f.toFixed(1)}`).toBeGreaterThan(Math.hypot(x - jesus.x, y - jesus.y));
        last = depthOf(p);
      }
      for (const dist of [pose.dist * 0.7, taken + 1, taken - 20]) expect(depthOf(rig.step(FRAME, moment, { ...pose, dist }))).toBeCloseTo(Math.min(dist, taken), 6);
    });

    it(`keeps the point the camera looks at before the fog on every frame of a flight to the overview and back, ${name}`, () => {
      for (const a of [moment, glance]) {
        const rig = rigFor(fov);
        const start = settle(rig, a);
        for (const mode of ["overview", "follow"] as const) {
          rig.setMode(mode);
          for (let t = 0; t < TRANSITION_S + 0.1; t += FRAME) {
            const p = rig.step(FRAME, a);
            expect(fogNear(p), `${mode}, ${t.toFixed(2)} s`).toBeGreaterThan(p.dist);
          }
        }
        expect(depthOf(rig.step(FRAME, a))).toBeCloseTo(depthOf(start), 3);
        // The user takes the camera, zooms out and gives it back.
        rig.release(start);
        const away = { ...start, dist: start.dist * 3 };
        rig.step(FRAME, a, away);
        rig.setMode("follow", away);
        for (let t = 0; t < TRANSITION_S; t += FRAME) {
          const p = rig.step(FRAME, a);
          expect(fogNear(p), `back, ${t.toFixed(2)} s`).toBeGreaterThan(p.dist);
        }
      }
    });
  }

  it("is there at an eighth of the weight already, before the camera is flat enough to see far over the roofs", () => {
    const pose = settle(rigFor(fovs.desktop), at(markKm - 0.2, { ...look(markKm - 0.2)!, weight: 1 / 8 }));
    const [x, y] = cameraPosition(pose);
    expect(depthOf(pose)).toBeCloseTo(momentDepth(Math.hypot(x - jesus.x, y - jesus.y), pose.dist), 6);
  });

  it("comes and goes with the camera, without a jump", () => {
    const rig = rigFor(fovs.desktop);
    let last = depthOf(rig.step(0, anchorAt(markKm - 0.6)));
    expect(last).toBe(FOLLOW_DIST_M);
    for (let k = markKm - 0.6; k < markKm + 0.1; k += 0.001) {
      const d = depthOf(rig.step(0.25, anchorAt(k)));
      expect(Math.abs(d / last - 1), `km ${k.toFixed(3)}`).toBeLessThan(0.05);
      last = d;
    }
    expect(last).toBe(FOLLOW_DIST_M);
  });
});
