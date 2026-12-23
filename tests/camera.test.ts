import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import raceJson from "../src/content/races/hamburg-2026.json";
import bcnJson from "../src/content/races/barcelona-2027.json";
import type { CourseData } from "../src/lib/course";
import {
  FREE_TILT, freeTilt, FIGURE_SCALE, FIGURE_UNITS, FLAT_TILT, PIN_MIN_PX, PIN_RADIUS_UNITS, PIN_UNITS, RUNNER_SIDE_UNITS, FOLLOW_DIST_M, FOLLOW_TILT, LOOK_AHEAD_M, MAX_TURN, OVERVIEW_MARGIN, OVERVIEW_TILT, SEA_SWING, SEA_TILT, TRANSITION_S, angleDelta, cameraPosition, createRig,
  FOV_DEG, depthOf, ease, figureScale, fitOverview, metresForPixels, mixPose, pinOffset, pinScale, projector, viewFrame, turnToward, type Anchor, type Pose,
} from "../src/lib/view3d/camera";
import { pinProfile } from "../src/lib/figures";
import { FINE_UNTIL_M } from "../src/lib/view3d/scene";
import { headingOf, makeLocal, makeTrack, toThree } from "../src/lib/view3d/world";

const course = raceJson.course as unknown as CourseData;
const track = makeTrack(course, makeLocal(course.route[0]));
const DEG = Math.PI / 180;
const FRAME = 1 / 60;

/** What view.ts hands to the rig: the point 25 m ahead along the course and the runner's direction. */
const anchorAt = (km: number): Anchor => {
  const ahead = track.at(km + LOOK_AHEAD_M / 1000);
  return { x: ahead.x, y: ahead.y, heading: headingOf(track.at(km)) };
};
const overview: Pose = fitOverview(track.xy, 16 / 10);
const dist3 = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("ease", () => {
  it("is the design curve: starts at 0, ends at 1, rises all the way, fast at first", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    let last = 0;
    for (let k = 0.05; k < 1; k += 0.05) {
      expect(ease(k)).toBeGreaterThan(last);
      last = ease(k);
    }
    expect(ease(0.25)).toBeGreaterThan(0.6);
  });
});

describe("angles", () => {
  it("takes the short way across ±180°", () => {
    expect(angleDelta(170 * DEG, -170 * DEG)).toBeCloseTo(20 * DEG, 9);
    expect(angleDelta(-170 * DEG, 170 * DEG)).toBeCloseTo(-20 * DEG, 9);
    expect(angleDelta(0, Math.PI)).toBeCloseTo(Math.PI, 9);
  });

  it("turns toward the target, never faster than the limit, across the wrap too", () => {
    let a = 170 * DEG;
    for (let i = 0; i < 60; i++) {
      const next = turnToward(a, -170 * DEG, FRAME);
      expect(Math.abs(angleDelta(a, next))).toBeLessThanOrEqual(MAX_TURN * FRAME + 1e-9);
      expect(angleDelta(a, next)).toBeGreaterThan(0); // the short way, through 180°
      a = next;
    }
    expect(Math.abs(angleDelta(a, -170 * DEG))).toBeLessThan(1 * DEG);
  });
});

describe("projector and cameraPosition", () => {
  const pose: Pose = { x: 100, y: 200, dist: 140, tilt: 30 * DEG, heading: Math.PI / 2 };

  it("puts the camera behind and above the target", () => {
    const [x, y, up] = cameraPosition(pose);
    expect(x).toBeCloseTo(100, 6);
    expect(y).toBeCloseTo(200 - 140 * Math.cos(30 * DEG), 6); // looking north, so the camera is south
    expect(up).toBeCloseTo(70, 6);
  });

  it("projects the target to the middle, east to the right and far points up", () => {
    const project = projector(pose, 16 / 10);
    const mid = project(100, 200);
    expect(mid.x).toBeCloseTo(0, 9);
    expect(mid.y).toBeCloseTo(0, 9);
    expect(mid.depth).toBeCloseTo(140, 6);
    expect(project(130, 200).x).toBeGreaterThan(0);
    expect(project(100, 260).y).toBeGreaterThan(0);
    expect(project(100, 200, 20).y).toBeGreaterThan(0);
  });
});

describe("fitOverview", () => {
  for (const [name, aspect] of [["desktop 16:10", 16 / 10], ["phone 3:4", 3 / 4]] as const) {
    it(`shows the whole course with 8 % margin, north up, at 50° (${name})`, () => {
      for (const c of [course, bcnJson.course as unknown as CourseData]) {
        const t = makeTrack(c, makeLocal(c.route[0]));
        const pose = fitOverview(t.xy, aspect);
        expect(pose.heading).toBeCloseTo(Math.PI / 2, 9);
        expect(pose.tilt).toBe(OVERVIEW_TILT);
        const project = projector(pose, aspect);
        const reach = Math.max(...t.xy.map(([x, y]) => Math.max(Math.abs(project(x, y).x), Math.abs(project(x, y).y))));
        expect(reach).toBeCloseTo(0.92, 3);
      }
    });
  }

  it("keeps the course out of the covered part on the right, in the middle of the rest", () => {
    // Phone: 62 of 390 px under the camera bar, wide frame so that the width decides.
    const right = 62 / 390;
    for (const tilt of [OVERVIEW_TILT, FLAT_TILT]) {
      const t = makeTrack(bcnJson.course as unknown as CourseData, makeLocal((bcnJson.course as unknown as CourseData).route[0]));
      const project = projector(fitOverview(t.xy, 1, OVERVIEW_MARGIN, FOV_DEG, tilt, right), 1);
      const xs = t.xy.map(([x, y]) => project(x, y).x);
      const edge = 1 - 2 * right;
      expect(Math.max(...xs)).toBeLessThanOrEqual(edge - 0.9 * 0.08 * (1 - right));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(-1 + 0.9 * 0.08 * (1 - right));
      // One side sits on the margin: the free part is used.
      expect(Math.max(Math.max(...xs) + right, -right - Math.min(...xs)) / (1 - right)).toBeCloseTo(0.92, 2);
    }
  });
});

describe("figure size", () => {
  it("is 0.55 in the follow mode and keeps the runner at least 40 px tall from far away", () => {
    expect(figureScale(FOLLOW_DIST_M, 600)).toBe(FIGURE_SCALE);
    const far = figureScale(9000, 600);
    expect(far).toBeGreaterThan(FIGURE_SCALE);
    expect((38 * far) / metresForPixels(1, 9000, 600)).toBeCloseTo(40, 6);
  });

  it("keeps the runner 40 px tall on screen also when the camera looks down at the overview tilt (package 039)", () => {
    // A standing figure seen from above at tilt is foreshortened by cos(tilt).
    const onScreen = (tilt: number) => (38 * figureScale(9000, 600, tilt) * Math.cos(tilt)) / metresForPixels(1, 9000, 600);
    expect(onScreen(OVERVIEW_TILT)).toBeCloseTo(40, 6);
    // Looking down in the 2D view only the head shows, the height says nothing. The runner is back at its plain size
    // there, so it does not cover the pins next to it, and shrinks steadily on the way from the overview.
    const plain = figureScale(9000, 600);
    expect(figureScale(9000, 600, FLAT_TILT)).toBeCloseTo(plain, 9);
    const steps = [0, 0.25, 0.5, 0.75, 1].map((f) => figureScale(9000, 600, OVERVIEW_TILT + f * (FLAT_TILT - OVERVIEW_TILT)));
    expect(steps[0]).toBeCloseTo(figureScale(9000, 600, OVERVIEW_TILT), 9);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
    expect(figureScale(FOLLOW_DIST_M, 600, FOLLOW_TILT)).toBe(FIGURE_SCALE);
  });

  it("keeps pins at 0.55 while following and 24 px tall from far away, smaller than the runner", () => {
    expect(pinScale(FOLLOW_DIST_M, 600)).toBe(FIGURE_SCALE);
    const px = (units: number, scale: number) => (units * scale) / metresForPixels(1, 9000, 600);
    expect(px(PIN_UNITS, pinScale(9000, 600))).toBeCloseTo(PIN_MIN_PX, 6);
    expect(px(PIN_UNITS, pinScale(9000, 600))).toBeLessThan(px(FIGURE_UNITS, figureScale(9000, 600)));
  });

  it("has the pin height of the pin model", () => {
    expect(PIN_UNITS).toBe(Math.max(...pinProfile().map(([, y]) => y)));
  });

  it("puts the pin beside the runner body at every scale", () => {
    for (const dist of [FOLLOW_DIST_M, 900, 3000, 9000]) {
      const fs = figureScale(dist, 600);
      const ps = pinScale(dist, 600);
      expect(pinOffset(fs, ps)).toBeGreaterThanOrEqual(RUNNER_SIDE_UNITS * fs + PIN_RADIUS_UNITS * ps);
    }
    // Wide enough for the runner in the follow mode, more than the 9 m before.
    expect(pinOffset(FIGURE_SCALE, FIGURE_SCALE)).toBeCloseTo(10.67, 2);
  });
});

describe("runner direction", () => {
  it("gives the yaw that turns a figure facing +x into the direction of travel", () => {
    for (const km of [0.5, 5, 12, 17.5, 20]) {
      const p = track.at(km);
      const yaw = headingOf(p);
      // Rotation about the three.js y axis by yaw takes (1, 0, 0) to (cos, 0, -sin).
      const [x, , z] = toThree(p.dx, p.dy);
      expect(Math.cos(yaw)).toBeCloseTo(x, 9);
      expect(-Math.sin(yaw)).toBeCloseTo(z, 9);
    }
  });
});

describe("createRig, follow mode", () => {
  it("looks from 230 m and 36° at the point 25 m ahead, from behind the runner", () => {
    const rig = createRig(overview, { mode: "follow" });
    const pose = rig.step(FRAME, anchorAt(5));
    const p = track.at(5);
    expect(pose.dist).toBe(230);
    expect(pose.tilt).toBeCloseTo(36 * DEG, 9);
    expect(Math.hypot(pose.x - p.x, pose.y - p.y)).toBeCloseTo(LOOK_AHEAD_M, 0);
    const [cx, cy] = cameraPosition(pose);
    // The camera is behind the runner: the runner's direction points away from it.
    expect((p.x - cx) * p.dx + (p.y - cy) * p.dy).toBeGreaterThan(90);
  });

  it("swings round the hairpin at km 17.0 at no more than 60° per second, without a jump of the camera", () => {
    const rig = createRig(overview, { mode: "follow" });
    // 3:30 min per km: 4.76 m per second, from 150 m before the turn to 150 m after it.
    const speedKm = 1 / 210;
    let prev = rig.step(FRAME, anchorAt(16.85));
    let turned = 0;
    let maxStep = 0;
    for (let t = FRAME; t < 0.3 / speedKm; t += FRAME) {
      const pose = rig.step(FRAME, anchorAt(16.85 + t * speedKm));
      const turn = Math.abs(angleDelta(prev.heading, pose.heading));
      expect(turn).toBeLessThanOrEqual(MAX_TURN * FRAME + 1e-9);
      turned += turn;
      maxStep = Math.max(maxStep, dist3(cameraPosition(prev), cameraPosition(pose)));
      prev = pose;
    }
    expect(turned).toBeGreaterThan(170 * DEG); // it did turn round
    // 60° per second on a 186 m arm is 3.2 m per frame, plus the runner's own 8 cm.
    expect(maxStep).toBeLessThan(3.6);
    expect(Math.abs(angleDelta(prev.heading, headingOf(track.at(17.15))))).toBeLessThan(2 * DEG);
  });

  it("keeps the follow distance between 100 and 400 m", () => {
    const rig = createRig(overview, { mode: "follow" });
    rig.setFollow(20);
    expect(rig.step(FRAME, anchorAt(5)).dist).toBe(100);
    rig.setFollow(1000, 45 * DEG);
    const pose = rig.step(FRAME, anchorAt(5));
    expect(pose.dist).toBe(400);
    expect(pose.tilt).toBe(45 * DEG);
  });
});

describe("createRig, flights between the modes", () => {
  it("starts in the overview and flies to the runner in 1.2 s without a jump", () => {
    const rig = createRig(overview);
    const a = anchorAt(5);
    const start = rig.step(FRAME, a);
    expect(start).toEqual(overview);
    rig.setMode("follow");
    expect(rig.moving).toBe(true);
    let prev = start;
    let biggest = 0;
    for (let t = 0; t < TRANSITION_S + FRAME; t += FRAME) {
      const pose = rig.step(FRAME, a);
      // No jump: the distance changes by a bounded factor per frame, also in the first one.
      biggest = Math.max(biggest, Math.abs(Math.log(pose.dist / prev.dist)));
      prev = pose;
    }
    expect(biggest).toBeLessThan(0.35);
    expect(rig.moving).toBe(false);
    expect(prev.dist).toBeCloseTo(FOLLOW_DIST_M, 6);
    expect(prev.x).toBeCloseTo(a.x, 6);
  });

  it("interpolates the logarithm of the distance, not the distance", () => {
    const a: Pose = { x: 0, y: 0, dist: 100, tilt: 0.5, heading: 0 };
    const b: Pose = { x: 10, y: 0, dist: 10_000, tilt: 0.9, heading: 0 };
    expect(mixPose(a, b, 0.5).dist).toBeCloseTo(1000, 6);
    expect(mixPose(a, b, 0.5).x).toBeCloseTo(5, 9);
  });

  it("turns the short way round in a flight", () => {
    const a: Pose = { x: 0, y: 0, dist: 100, tilt: 0.5, heading: 170 * DEG };
    const b: Pose = { ...a, heading: -170 * DEG };
    expect(angleDelta(a.heading, mixPose(a, b, 0.5).heading)).toBeCloseTo(10 * DEG, 9);
  });

  it("stops a flight when the user takes the camera, and holds still until it is taken back", () => {
    const rig = createRig(overview);
    rig.step(FRAME, anchorAt(5));
    rig.setMode("follow");
    const mid = rig.step(0.3, anchorAt(5));
    rig.release();
    expect(rig.free).toBe(true);
    expect(rig.moving).toBe(false);
    expect(rig.step(FRAME, anchorAt(5.2))).toEqual(mid);
    // The user moved the camera somewhere. "Zentrieren" flies back from there.
    const somewhere: Pose = { x: 500, y: 500, dist: 800, tilt: 0.7, heading: 1 };
    rig.setMode("follow", somewhere);
    expect(rig.free).toBe(false);
    const first = rig.step(FRAME, anchorAt(5.2));
    expect(Math.hypot(first.x - 500, first.y - 500)).toBeLessThan(Math.hypot(anchorAt(5.2).x - 500, anchorAt(5.2).y - 500));
    expect(first.dist).toBeLessThan(800);
    expect(first.dist).toBeGreaterThan(140);
  });

  it("jumps instead of flying with reduced motion", () => {
    const rig = createRig(overview, { cut: true });
    rig.step(FRAME, anchorAt(5));
    rig.setMode("follow");
    expect(rig.moving).toBe(false);
    expect(rig.step(FRAME, anchorAt(5)).dist).toBe(FOLLOW_DIST_M);
  });

  it("does not catch up after a long gap, it is simply there", () => {
    const rig = createRig(overview, { mode: "follow" });
    rig.step(FRAME, anchorAt(16.9));
    const pose = rig.step(30, anchorAt(17.1)); // the tab was hidden for 30 s
    expect(Math.abs(angleDelta(pose.heading, anchorAt(17.1).heading))).toBeLessThan(1e-9);
  });
});

describe("createRig, stretches at the sea", () => {
  const settle = (rig: ReturnType<typeof createRig>, a: Parameters<typeof rig.step>[1]) => {
    let p = rig.step(FRAME, a);
    for (let i = 0; i < 300; i++) p = rig.step(FRAME, a);
    return p;
  };
  const east = { x: 0, y: 0, heading: 0 };

  it("swings 45° to the water beside the course and gets flat", () => {
    const p = settle(createRig(overview, { mode: "follow" }), { ...east, sea: { bearing: -Math.PI / 2, weight: 1 } });
    expect(p.heading).toBeCloseTo(-SEA_SWING, 3);
    expect(p.tilt).toBeCloseTo(SEA_TILT, 6);
    expect(p.dist).toBe(FOLLOW_DIST_M);
  });

  it("does not flip sides when the water is straight behind", () => {
    const swing = (bearing: number) => settle(createRig(overview, { mode: "follow" }), { ...east, sea: { bearing, weight: 1 } }).heading;
    expect(Math.abs(swing(Math.PI - 0.01) - swing(-Math.PI + 0.01))).toBeLessThan(0.05);
  });

  it("leaves 2D, the overview and a landmark alone", () => {
    const sea = { bearing: -Math.PI / 2, weight: 1 };
    const flat = createRig(overview, { mode: "follow" });
    flat.setFlat(true);
    expect(settle(flat, { ...east, sea })).toMatchObject({ tilt: FLAT_TILT, heading: 0 });
    expect(settle(createRig(overview), { ...east, sea })).toEqual(overview);
    const look = { x: 100, y: 0, weight: 1, lift: 100, share: 1 };
    expect(settle(createRig(overview, { mode: "follow" }), { ...east, look, sea }).heading).toBeCloseTo(0, 6);
  });

  it("goes over from the sea to a landmark without a jump", () => {
    const sea = { bearing: -Math.PI / 2, weight: 1 };
    const pose = (weight: number) => settle(createRig(overview, { mode: "follow" }), { ...east, sea, look: { x: 100, y: 0, weight, lift: 100, share: 1 } });
    expect(Math.abs(pose(0.001).tilt - pose(0).tilt)).toBeLessThan(0.001);
    expect(Math.abs(pose(0.001).heading - pose(0).heading)).toBeLessThan(0.01);
  });
});

describe("createRig, zoom and 2D (step 8)", () => {
  /** Runs the rig for s seconds at 60 frames per second and returns every pose. */
  const run = (rig: ReturnType<typeof createRig>, s: number, km = 5) => Array.from({ length: Math.round(s / FRAME) }, () => rig.step(FRAME, anchorAt(km)));

  it("zooms the follow camera smoothly to the new distance, without a jump", () => {
    const rig = createRig(overview, { mode: "follow" });
    rig.step(FRAME, anchorAt(5));
    rig.zoom(1 / 1.3);
    const poses = run(rig, 1);
    expect(poses[0].dist).toBeGreaterThan(FOLLOW_DIST_M / 1.1);
    for (let i = 1; i < poses.length; i++) expect(poses[i].dist).toBeLessThanOrEqual(poses[i - 1].dist);
    expect(poses.at(-1)!.dist).toBeCloseTo(FOLLOW_DIST_M / 1.3, 0);
  });

  it("keeps zooming within 100 to 400 m", () => {
    const rig = createRig(overview, { mode: "follow" });
    for (let i = 0; i < 10; i++) rig.zoom(1.6);
    expect(run(rig, 2).at(-1)!.dist).toBeCloseTo(400, 1);
    for (let i = 0; i < 10; i++) rig.zoom(1 / 1.6);
    expect(run(rig, 2).at(-1)!.dist).toBeCloseTo(100, 1);
  });

  it("zooms at once with reduced motion", () => {
    const rig = createRig(overview, { mode: "follow", cut: true });
    rig.step(FRAME, anchorAt(5));
    rig.zoom(1.5);
    expect(rig.step(FRAME, anchorAt(5)).dist).toBe(FOLLOW_DIST_M * 1.5);
  });

  it("2D looks down from above in both modes and flies there without a jump, 3D flies back", () => {
    for (const mode of ["follow", "overview"] as const) {
      const rig = createRig(overview, { mode });
      run(rig, 0.5);
      rig.setFlat(true);
      expect(rig.flat).toBe(true);
      const there = run(rig, TRANSITION_S + 0.1);
      // No jump: like the flights between the modes, the angle changes by a bounded step per frame, also in the first one.
      for (let i = 1; i < there.length; i++) expect(Math.abs(there[i].tilt - there[i - 1].tilt)).toBeLessThan(5 * DEG);
      expect(there[0].tilt).toBeLessThan((mode === "follow" ? FOLLOW_TILT : OVERVIEW_TILT) + 5 * DEG);
      expect(there.at(-1)!.tilt).toBe(FLAT_TILT);
      rig.setFlat(false);
      expect(run(rig, TRANSITION_S + 0.1).at(-1)!.tilt).toBe(mode === "follow" ? FOLLOW_TILT : OVERVIEW_TILT);
    }
  });

  it("changing 2D or zooming does not take the camera back when the user holds it", () => {
    const rig = createRig(overview, { mode: "follow" });
    const held = run(rig, 0.5).at(-1)!;
    rig.release(held);
    rig.setFlat(true);
    rig.zoom(2);
    expect(rig.free).toBe(true);
    expect(rig.step(FRAME, anchorAt(6))).toEqual(held);
  });
});

describe("depth: what fog, tiles and trees go by (package 084)", () => {
  const follow = (dist: number) => {
    const rig = createRig(overview, { mode: "follow" });
    rig.setFollow(dist);
    return { rig, pose: rig.step(FRAME, anchorAt(5)) };
  };

  it("is the distance in the overview and up close, and stays at the usual distance zoomed out while following", () => {
    expect(depthOf(createRig(overview).step(FRAME, anchorAt(5)))).toBe(overview.dist);
    for (const [dist, depth] of [[100, 100], [FOLLOW_DIST_M, FOLLOW_DIST_M], [400, FOLLOW_DIST_M]]) expect(depthOf(follow(dist).pose)).toBe(depth);
  });

  it("mixes along its logarithm in a flight, like the distance", () => {
    const a: Pose = { x: 0, y: 0, dist: 400, tilt: 0.5, heading: 0, depth: 100 };
    expect(depthOf(mixPose(a, overview, 0))).toBeCloseTo(100, 6);
    expect(depthOf(mixPose(a, { ...a, dist: 10_000, depth: undefined }, 0.5))).toBeCloseTo(1000, 6);
    expect(depthOf(mixPose(a, overview, 1))).toBeCloseTo(overview.dist, 6);
  });

  it("does not change when the user takes the camera, zoomed out and turning it neither", () => {
    const { rig, pose } = follow(400);
    rig.release(pose);
    expect(depthOf(rig.step(FRAME, anchorAt(5), pose))).toBe(FOLLOW_DIST_M);
    for (let i = 0; i < 200; i++) {
      // The distance comes back from the camera position, with an error in the last digits.
      const turned = rig.step(FRAME, anchorAt(5), { ...pose, dist: 400 + Math.sin(i) * 1e-9, heading: i / 30 });
      expect(depthOf(turned)).toBeLessThan(0.6 * FINE_UNTIL_M);
    }
  });

  it("is the distance again for a camera taken in the overview, at any zoom", () => {
    const rig = createRig(overview);
    const pose = rig.step(FRAME, anchorAt(5));
    rig.release(pose);
    for (const f of [1.1, 1, 0.5, 0.05]) expect(depthOf(rig.step(FRAME, anchorAt(5), { ...pose, dist: overview.dist * f }))).toBeCloseTo(overview.dist * f, 6);
  });
});

describe("free area", () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };

  it("changes nothing without insets", () => {
    expect(viewFrame(1280, 900, none)).toEqual({ aspect: 1280 / 900, fovDeg: FOV_DEG, offsetX: 0, offsetY: 0 });
  });

  it("puts the camera target in the middle of the free area and fits height and aspect to it", () => {
    const w = 1280;
    const h = 900;
    const insets = { top: 120, right: 340, bottom: 0, left: 0 };
    const f = viewFrame(w, h, insets);
    expect(f.aspect).toBeCloseTo((w - 340) / (h - 120), 9);
    const t = (deg: number) => Math.tan((deg * Math.PI) / 360);
    expect(t(f.fovDeg)).toBeCloseTo((t(FOV_DEG) * (h - 120)) / h, 9);

    const camera = new PerspectiveCamera(FOV_DEG, w / h, 1, 10000);
    camera.setViewOffset(w, h, f.offsetX, f.offsetY, w, h);
    camera.position.set(0, 0, 100);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const p = new Vector3(0, 0, 0).project(camera);
    expect(((p.x + 1) / 2) * w).toBeCloseTo(insets.left + (w - insets.left - insets.right) / 2, 6);
    expect(((1 - p.y) / 2) * h).toBeCloseTo(insets.top + (h - insets.top - insets.bottom) / 2, 6);
  });
});

describe("freeTilt", () => {
  it("up close as flat as before, far out like the overview, steadily in between", () => {
    expect(freeTilt(230, 20_000)).toBeCloseTo(FREE_TILT, 9);
    expect(freeTilt(20_000, 20_000)).toBeCloseTo(OVERVIEW_TILT, 9);
    let last = 0;
    for (let d = 100; d < 25_000; d *= 1.3) {
      expect(freeTilt(d, 20_000)).toBeGreaterThanOrEqual(last);
      last = freeTilt(d, 20_000);
    }
  });
});
