import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import bcnJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import { unpackScene } from "../src/lib/osm";
import { LOOK_AHEAD_M, cameraPosition, createRig, fitOverview, projector, viewFrame, type Anchor, type Pose } from "../src/lib/view3d/camera";
import { sagradaParts } from "../src/lib/view3d/landmarks";
import { landmarkKm, momentWeight } from "../src/lib/view3d/moment";
import { headingOf, makeLocal, makeTrack } from "../src/lib/view3d/world";

// Package 047: near a landmark with a model the follow camera turns to it and gets flat, so its towers show.
const course = bcnJson.course as unknown as CourseData;
const scene = unpackScene(JSON.parse(readFileSync("public/data/barcelona-2027/scene.json", "utf8")));
const track = makeTrack(course, makeLocal(scene.origin));
const ring = scene.landmarks!.find((l) => l.key === "sagrada-familia")!.ring;
const jesus = sagradaParts(ring).find((p) => p.name === "jesus")!;
const markKm = landmarkKm(track, jesus.x, jesus.y);
const overview: Pose = fitOverview(track.xy, 4 / 3);
const FRAME = 1 / 60;

const look = (km: number) => ({ x: jesus.x, y: jesus.y, weight: momentWeight(km, markKm) });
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

  // Canvas and the edges HUD, panel and sheet cover, measured on /dev/live on 02.12. (coveredEdges in live-stage.ts).
  const frames = {
    "desktop 1200 × 900": viewFrame(1134, 708, { top: 118, right: 386, bottom: 0, left: 0 }),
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
