// The 3D view as a thin shell (docs/decisions/2026-11-13-3d-konzept.md, section 1 and "Durchstich").
// It owns renderer, camera and the frame loop and knows nothing about where the data comes from:
// the page hands it one measurement per frame with update(sample, spots).
// What a frame looks like is decided elsewhere: camera.ts (pose), scene.ts (city, ribbon), actors.ts (figures).
// No element ids, globals or CSS reads in here, so the race page can embed it as it is (step 15).

import { Box3, PerspectiveCamera, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import type { CourseData } from "../course";
import type { Sample } from "../live/source";
import type { Details } from "../details";
import { watchOnScreen } from "../on-screen";
import type { SceneData } from "../osm";
import { createActors } from "./actors";
import { DRAG_PX, createFollowGesture } from "./gesture";
import { FLAT_TILT, FOLLOW_DIST_M, FOLLOW_MAX_M, FOV_DEG, LOOK_AHEAD_M, OVERVIEW_MARGIN, OVERVIEW_TILT, cameraPosition, createRig, ease, figureScale, fitOverview, freeTilt, FREE_OUT, pinScale, turnToward, viewFrame, type Anchor, type Insets, type Mode, type Pose } from "./camera";
import type { Frame, Layer, SpotState, Tokens } from "./layer";
import { createCity, createRibbon, createSeaRails, CITY_TOKENS, FINE_UNTIL_M, RIBBON_M, type CityColors } from "./scene";
import { createLandmarks } from "./landmarks";
import { fitRoads } from "./geometry";
import { glances } from "./glance";
import { SIGHTS, SIGHT_TOKENS } from "./sights";
import { lookAt, marksOf } from "./moment";
import { DETAIL_TOKENS, createDetails } from "./details";
import { SEA_TOKENS, createSea, seaLooks } from "./sea";
import { besideBand, createTrees } from "./trees";
import { createWater } from "./water";
import { headingOf, makeLocal, makeTrack, toThree } from "./world";

/** Token names the view needs, without the leading "--". The page reads them from CSS and passes them in. */
export const VIEW_TOKENS = [
  ...CITY_TOKENS, ...DETAIL_TOKENS, ...SEA_TOKENS, "landmark", "landmark-old", "landmark-new", "landmark-glaze", "landmark-brick", "landmark-glass", ...SIGHT_TOKENS, "tree", "trunk", "route", "route-ink", "route-todo", "sea", "ink", "pressed-ink", "muted", "toast", "signal",
  ...[1, 2, 3, 4, 5, 6].map((i) => `flag-${i}`),
  ...[1, 2, 3].flatMap((i) => [`figure-skin-${i}`, `figure-hair-${i}`]),
] as const;

/** Distance for depth and fog while the camera shows a landmark (package 047). */
const MOMENT_DEPTH_M = 145;
/** Close to the landmark the city ends sooner, or it breaks the triangle budget together with the detailed model: the fog
 * starts MOMENT_BEHIND_M behind the landmark, at the earliest where the follow camera no longer sees it (package 082). */
const MOMENT_BEHIND_M = 80;
const MOMENT_MIN_DEPTH_M = 95;
/** Distance for depth and fog in the moment: `far` metres from the camera to the landmark, `dist` to the point it looks at. */
export function momentDepth(far: number, dist = FOLLOW_DIST_M): number {
  // 900/140: where the fog starts, see depthRange in scene.ts.
  return Math.min(MOMENT_DEPTH_M, Math.max(MOMENT_MIN_DEPTH_M, dist / 3, ((far + MOMENT_BEHIND_M) * 140) / 900));
}
/** The same at full weight of a glance (glance.ts): flat over the roofs, the triangle budget ends the view at 1 km. Reached
 * at a quarter of the weight, before the camera is flat enough to see that far. */
const GLANCE_DEPTH_M = 100;
/** The runner figure turns faster than the camera: 240° per second. */
const RUNNER_TURN = (240 * Math.PI) / 180;
const MAX_DT = 0.1;
/** Zoom of the free camera with the buttons. */
const DOLLY_S = 0.5;

export interface ViewOptions {
  scene: SceneData;
  /** Streets, crossings, beach, roof parts. Without them the city is drawn from scene.json alone. */
  details?: Details | null;
  /** seaKm: stretches at the sea, drawn as rails beside the band (Paket 053). waterKm: water stations beside it (Paket 064). */
  course: Pick<CourseData, "route" | "km"> & { seaKm?: readonly (readonly [number, number])[]; waterKm?: readonly number[] };
  /** Current design tokens and theme. Called at the start and on setColors(). */
  tokens(): Tokens;
  dark(): boolean;
  /** prefers-reduced-motion: cuts instead of flights, no confetti, no pulsing. The camera still follows. */
  reducedMotion?: boolean;
  /** Called at the start of every frame, before drawing. The page asks its clock and source here and calls update(). */
  tick?(now: number): void;
  /** Mode or "camera is free" changed, for the buttons of the page. */
  onState?(state: { mode: Mode; free: boolean }): void;
  /** Edges of the view that panel, sheet or HUD cover, in CSS pixels. Asked every frame, the camera aims at the rest. */
  insets?(): Insets;
  /** One finger or click that did not move (docs/tasks/034-claude-karte.md). Client coordinates. */
  onTap?(clientX: number, clientY: number): void;
}

export interface ViewStats {
  triangles: number;
  calls: number;
  /** Time in render() in ms, smoothed. */
  frameMs: number;
  geometries: number;
  textures: number;
  /** Whether the landmarks stand in their detailed models (package 082). */
  closeUp: boolean;
}

export interface View {
  /** One measurement and the spots with their state. Call it from tick() or whenever new data arrives. */
  update(sample: Sample, spots: readonly SpotState[]): void;
  /** Follow the runner or show the whole course. Also takes the camera back after the user moved it. */
  setMode(mode: Mode): void;
  readonly mode: Mode;
  readonly free: boolean;
  /** After a theme change. */
  setColors(): void;
  /** Number on the runner's shirt, null for none. Call it once Geist Mono is loaded, the canvas draws with it (package 054). */
  setBib(text: string | null): void;
  /** Closer (factor below 1) or further away. Following: the follow distance, smoothly. Otherwise the user gets the camera. */
  zoom(factor: number): void;
  /** 2D (looking down) or 3D. Takes the camera back when the user holds it. */
  setFlat(flat: boolean): void;
  readonly flat: boolean;
  /** Point on the ground under client coordinates, in scene metres (x east, y north). null above the horizon. */
  groundAt(clientX: number, clientY: number): [number, number] | null;
  /** Client coordinates of a point on the ground, in scene metres. */
  screenOf(x: number, y: number): [number, number];
  /** Add something to draw: trees, labels, landmarks. See layer.ts. */
  add(layer: Layer): void;
  /** Draw one frame now, outside the loop (tests, screenshots). */
  render(now?: number): void;
  stats(): ViewStats;
  /** Stops the loop and frees everything on the graphics card. The canvas stays. */
  dispose(): void;
}

/** Starts drawing at once. Returns null when WebGL is not available, the page then keeps its 2D map. */
export function createView(canvas: HTMLCanvasElement, o: ViewOptions): View | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const animate = !o.reducedMotion;

  const track = makeTrack(o.course, makeLocal(o.scene.origin));
  /** Landmarks with a model, the follow camera shows them when the runner comes (package 047). */
  const marks = marksOf(o.scene.landmarks ?? [], track);
  const seaAt = seaLooks(track, o.scene, o.course.seaKm ?? []);
  const lastKm = o.course.km[o.course.km.length - 1];
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 1, 10_000);
  const city = createCity(o.scene, o.details ?? undefined);
  /** Drawn together with the near tiles of the city, which leave their blocks out. */
  const sights = o.details && createLandmarks(o.details.sights, SIGHTS);
  const gone = new Set(o.details?.replaced);
  const glanceAt = glances(track, o.scene.buildings.filter((_, i) => !gone.has(i)), sights ? o.details!.sights.map((s, i) => ({ ...s, top: sights.tops[i] })) : []);
  scene.add(city.group);
  /** With a detailed model of the Sagrada Família for close up (package 082). */
  const landmarks = createLandmarks(o.scene.landmarks ?? []);
  const layers: Layer[] = [];

  let width = 1;
  let height = 1;
  const rig = createRig(fitOverview(track.xy, 1), { cut: !animate });

  const controls = new MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 60;
  controls.screenSpacePanning = false;
  /** Where the free camera may look: the box around the course. Any height, a landmark lifts the target. */
  const area = new Box3().setFromPoints(track.xy.map(([x, y]) => new Vector3(...toThree(x, y))));
  area.min.y = -Infinity;
  area.max.y = Infinity;

  let sample: Sample | null = null;
  let spots: readonly SpotState[] = [];
  let runnerHeading: number | null = null;
  let drawnKm = -1;
  let dirty = true;
  let lastNow = 0;
  let frameMs = 0;
  let pose: Pose = rig.step(0, { x: 0, y: 0, heading: 0 });
  let closeUp = false;
  /** Depth of the last frame of a landmark moment. */
  let heldDepth = MOMENT_DEPTH_M;
  /** Zoom of the free camera, on the logarithm of the distance. */
  let dolly: { from: number; to: number; elapsed: number } | null = null;
  function setCameraDist(d: number) {
    const off = camera.position.clone().sub(controls.target).setLength(d);
    camera.position.copy(controls.target).add(off);
  }

  /** Where the user has put the camera, as a pose, so a flight back can start from there. */
  function poseOfCamera(): Pose {
    const t = controls.target;
    const off = camera.position.clone().sub(t);
    const dist = off.length() || 1;
    const pose: Pose = { x: t.x, y: -t.z, dist, tilt: Math.asin(Math.max(-1, Math.min(1, off.y / dist))), heading: Math.atan2(off.z, -off.x) };
    return t.y ? { ...pose, lift: t.y } : pose;
  }

  function applyPose(p: Pose) {
    const [x, y, up] = cameraPosition(p);
    camera.position.set(...toThree(x, y, up));
    controls.target.set(...toThree(p.x, p.y, p.lift ?? 0));
    camera.lookAt(controls.target);
  }

  const state = () => o.onState?.({ mode: rig.mode, free: rig.free });
  // Any touch takes the camera from the rig. No automatic return, the page highlights "Zentrieren" instead.
  const onGrab = () => {
    dolly = null;
    if (rig.free) return;
    rig.release(poseOfCamera());
    state();
  };
  controls.addEventListener("start", onGrab);
  // Touch while following (gesture.ts): two fingers zoom the follow distance, one finger takes the camera
  // only once it really moves. Until then MapControls does not see the fingers, so a pinch or a tap leaves the rig in charge.
  const gesture = createFollowGesture();
  const doc = canvas.ownerDocument;
  let handing = false;
  const following = () => rig.mode === "follow" && !rig.free;
  // Taps (docs/tasks/034-claude-karte.md). Registered before onTouchDown, which stops touch events while following,
  // and skips the pointerdown that onTouchMove sends when it hands a finger to MapControls.
  const TAP_MS = 500;
  const taps = new Map<number, { x: number; y: number; t: number }>();
  let tapSpoiled = false;
  const onTapDown = (e: PointerEvent) => {
    if (handing || e.target !== canvas || !o.onTap) return;
    if (taps.size) tapSpoiled = true; // a second finger: pinch, not a tap
    taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  };
  const onTapMove = (e: PointerEvent) => {
    const t = taps.get(e.pointerId);
    if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > DRAG_PX) tapSpoiled = true;
  };
  const onTapUp = (e: PointerEvent) => {
    const t = taps.get(e.pointerId);
    if (!t) return;
    taps.delete(e.pointerId);
    const ok = !tapSpoiled && e.type === "pointerup" && performance.now() - t.t <= TAP_MS && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= DRAG_PX;
    if (!taps.size) tapSpoiled = false;
    if (ok) o.onTap?.(e.clientX, e.clientY);
  };
  doc.addEventListener("pointerdown", onTapDown, { capture: true });
  doc.addEventListener("pointermove", onTapMove);
  doc.addEventListener("pointerup", onTapUp);
  doc.addEventListener("pointercancel", onTapUp);
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  // On the document in the capture phase, so it runs before MapControls' listener on the canvas in every browser.
  const onTouchDown = (e: PointerEvent) => {
    if (handing || e.target !== canvas || e.pointerType !== "touch" || (!gesture.active && !following())) return;
    e.stopImmediatePropagation();
    gesture.down(e.pointerId, e.clientX, e.clientY);
  };
  const onTouchMove = (e: PointerEvent) => {
    const r = gesture.move(e.pointerId, e.clientX, e.clientY);
    if (r.type === "zoom" && following()) {
      rig.zoom(r.factor);
      dirty = true;
    } else if (r.type === "drag") {
      onGrab();
      // MapControls takes this finger over from here, as if it had just touched down.
      handing = true;
      const { pointerId, pointerType, clientX, clientY, isPrimary } = e;
      // `view`: without it pageX/pageY ignore the scroll offset, and MapControls pans the map by it on the next move.
      canvas.dispatchEvent(new PointerEvent("pointerdown", { view: doc.defaultView, pointerId, pointerType, clientX, clientY, isPrimary, button: 0, buttons: 1, bubbles: true }));
      handing = false;
    }
  };
  const onTouchUp = (e: PointerEvent) => gesture.up(e.pointerId);
  doc.addEventListener("pointerdown", onTouchDown, { capture: true });
  doc.addEventListener("pointermove", onTouchMove);
  doc.addEventListener("pointerup", onTouchUp);
  doc.addEventListener("pointercancel", onTouchUp);
  const onControlsChange = () => (dirty = true);
  controls.addEventListener("change", onControlsChange);

  let insetKey = "";
  let coveredRight = 0;
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const insets = o.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const { overviewRight = 0 } = insets;
    const key = `${insets.top} ${insets.right} ${insets.bottom} ${insets.left} ${overviewRight}`;
    if (!w || !h || (w === width && h === height && key === insetKey)) return;
    if (w !== width || h !== height) renderer.setSize(w, h, false);
    width = w;
    height = h;
    insetKey = key;
    camera.aspect = w / h;
    // The camera target sits in the middle of the free area, the overview fills the free area.
    const free = viewFrame(w, h, insets);
    if (free.offsetX || free.offsetY) camera.setViewOffset(w, h, free.offsetX, free.offsetY, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    rig.setFov(free.fovDeg);
    coveredRight = insets.right + overviewRight;
    const share = overviewRight / Math.max(1, w - insets.left - insets.right);
    const overview = fitOverview(track.xy, free.aspect, OVERVIEW_MARGIN, free.fovDeg, OVERVIEW_TILT, share);
    const above = fitOverview(track.xy, free.aspect, OVERVIEW_MARGIN, free.fovDeg, FLAT_TILT, share);
    rig.setOverview(overview, above);
    controls.maxDistance = Math.max(overview.dist, above.dist) * FREE_OUT;
    dirty = true;
  }

  const projected = new Vector3();
  const project = (x: number, y: number, up = 0): [number, number] | null => {
    projected.set(...toThree(x, y, up)).project(camera);
    if (projected.z > 1 || projected.z < -1) return null;
    return [((projected.x + 1) / 2) * width, ((1 - projected.y) / 2) * height];
  };

  function frame(now: number, force = false) {
    o.tick?.(now);
    resize();
    const gap = lastNow ? (now - lastNow) / 1000 : 0;
    lastNow = now;
    const dt = Math.min(MAX_DT, gap);

    const km = sample ? Math.max(0, Math.min(lastKm, sample.km)) : 0;
    const at = track.at(km);
    // Seen from the side the point ahead would push the runner out of the middle, so at the sea the camera looks at the runner.
    const sea = sample ? seaAt(km) : undefined;
    const ahead = track.at(km + ((1 - (sea && !rig.flat ? sea.weight : 0)) * LOOK_AHEAD_M) / 1000);
    const heading = headingOf(at);
    // After a gap (hidden tab) or a jump there is nothing to catch up with: be there.
    runnerHeading = runnerHeading === null || !animate || gap > 0.25 ? heading : turnToward(runnerHeading, heading, dt, RUNNER_TURN, 10);
    const moving = sample !== null && km !== drawnKm;

    const still = !animate && !dirty && !moving && !rig.moving && !dolly && !layers.some((l) => l.busy?.());
    if (still && !force) return;
    drawnKm = sample ? km : -1;
    dirty = false;

    let look: Anchor["look"];
    if (rig.free) {
      if (dolly) {
        dolly.elapsed += dt;
        const k = ease(Math.min(1, dolly.elapsed / DOLLY_S));
        setCameraDist(Math.exp(Math.log(dolly.from) + (Math.log(dolly.to) - Math.log(dolly.from)) * k));
        if (k >= 1) dolly = null;
      }
      // The map must not get lost: the point looked at stays on the course area, and far out the camera looks down.
      const t = controls.target.clone().clamp(area.min, area.max);
      camera.position.add(t).sub(controls.target);
      controls.target.copy(t);
      controls.maxPolarAngle = Math.PI / 2 - freeTilt(camera.position.distanceTo(t), controls.maxDistance);
      controls.update();
      pose = poseOfCamera();
    } else {
      look = sample ? (lookAt(marks, km) ?? glanceAt(km)) : undefined;
      // The rig gets the real gap, so it can tell a hidden tab from a slow frame.
      pose = rig.step(gap, { x: ahead.x, y: ahead.y, heading, look, sea });
      applyPose(pose);
    }
    // At a landmark the camera is far back and nearly level (package 047). Depth, fog and tiles then go by a short
    // distance, or the view reaches 3 km over the roofs: fog from 1 km, the landmark stands well before it.
    // Following and zoomed out they stay as at the usual distance: flat at the sea, the view back over the city would
    // otherwise break the triangle budget. In the city the camera looks down too steeply to see that far.
    const depth = pose.lift && look?.tilt !== undefined ? FOLLOW_DIST_M + (GLANCE_DEPTH_M - FOLLOW_DIST_M) * Math.min(1, 4 * look.weight) : pose.lift ? (look ? (heldDepth = momentDepth(Math.hypot(camera.position.x - look.x, camera.position.z + look.y), pose.dist)) : rig.free ? heldDepth : MOMENT_DEPTH_M) : !rig.free && pose.dist <= FOLLOW_MAX_M ? FOLLOW_DIST_M : Infinity;
    // A hand on the map in the moment keeps the depth it had, or the fog would jump back by 300 m in one frame.
    const seen = Math.min(pose.dist, depth);
    city.setDistance(camera, scene, seen);
    closeUp = seen <= FINE_UNTIL_M;
    if (sights) sights.object!.visible = closeUp;
    landmarks.setNear(closeUp);
    camera.updateMatrixWorld();

    const f: Frame = {
      now,
      dt,
      sample,
      runner: sample ? { x: at.x, y: at.y, heading: runnerHeading } : null,
      moving,
      spots,
      pose,
      mode: rig.mode,
      free: rig.free,
      width,
      height,
      coveredRight,
      figureScale: figureScale(pose.dist, height, pose.tilt),
      pinScale: pinScale(pose.dist, height),
      animate,
      project,
    };
    for (const l of layers) l.frame?.(f);

    const a = performance.now();
    renderer.render(scene, camera);
    frameMs = 0.9 * frameMs + 0.1 * (performance.now() - a);
  }

  function setColors() {
    const tokens = o.tokens();
    city.setColors(tokens as CityColors, scene);
    for (const l of layers) l.setColors?.(tokens, o.dark());
    dirty = true;
  }

  function add(layer: Layer) {
    layers.push(layer);
    if (layer.object) scene.add(layer.object);
    if (ready) layer.setColors?.(o.tokens(), o.dark());
    dirty = true;
  }

  let ready = false;
  // Streets as narrow as their trees say, without the trees that would stand on a lane, on the course or on what lies beside it.
  const fit = fitRoads(o.scene.trees, o.details?.streets ?? [], track.xy.flat(), RIBBON_M, { clear: besideBand(track, o.course), crossings: o.details?.crossings });
  const standing = new Set<string>();
  for (let i = 0; i < fit.trees.length; i += 2) standing.add(`${fit.trees[i]},${fit.trees[i + 1]}`);
  const palms: number[] = [];
  for (let i = 0, p = o.details?.palms ?? []; i < p.length; i += 2) if (standing.has(`${p[i]},${p[i + 1]}`)) palms.push(p[i], p[i + 1]);
  const seaLayer = createSea(o.scene, o.details?.sand ?? []);
  if (seaLayer) add(seaLayer);
  if (o.details) add(createDetails({ ...o.details, streets: fit.streets, crossings: fit.crossings }));
  add(createRibbon(track, o.course.km));
  add(createSeaRails(track, o.course.km, o.course.seaKm ?? []));
  add(createWater(track, o.course.waterKm ?? [], o.course.seaKm ?? []));
  add(createTrees(fit.trees, palms));
  add(landmarks);
  if (sights) add(sights);
  const actors = createActors(track);
  add(actors);
  setColors();
  ready = true;

  // Not visible or tab in the background: no frames at all.
  let onScreen = true;
  const seen = watchOnScreen(canvas, (on) => (onScreen = on));
  renderer.setAnimationLoop((now) => {
    if (onScreen) frame(now);
  });

  /** Client coordinates to normalised device coordinates. The view offset is part of the projection matrix. */
  const ndc = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    return new Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  };

  return {
    update(next, nextSpots) {
      sample = next;
      // With reduced motion only a change draws a new frame. The page hands over new objects every time, so compare what shows.
      const same = nextSpots.length === spots.length && nextSpots.every((n, i) => (["id", "name", "km", "passed"] as const).every((k) => n[k] === spots[i][k]));
      if (!same) dirty = true;
      spots = nextSpots;
    },
    zoom(factor) {
      dirty = true;
      if (rig.mode === "follow" && !rig.free) return rig.zoom(factor);
      if (!rig.free) onGrab();
      const from = camera.position.distanceTo(controls.target);
      const to = Math.max(controls.minDistance, Math.min(controls.maxDistance, from * factor));
      if (animate) dolly = { from, to, elapsed: 0 };
      else setCameraDist(to);
    },
    setFlat(next) {
      dolly = null;
      if (rig.free) {
        rig.setMode(rig.mode, poseOfCamera());
        state();
      }
      rig.setFlat(next);
      dirty = true;
    },
    groundAt(cx, cy) {
      camera.updateMatrixWorld();
      ray.setFromCamera(ndc(cx, cy), camera);
      const hit = ray.ray.intersectPlane(ground, new Vector3());
      return hit ? [hit.x, -hit.z] : null;
    },
    screenOf(x, y) {
      camera.updateMatrixWorld();
      const v = new Vector3(...toThree(x, y)).project(camera);
      const r = canvas.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    },
    get flat() {
      return rig.flat;
    },
    setMode(mode) {
      dolly = null;
      const changed = mode !== rig.mode || rig.free;
      rig.setMode(mode, rig.free ? poseOfCamera() : undefined);
      dirty = true;
      if (changed) state();
    },
    get mode() {
      return rig.mode;
    },
    get free() {
      return rig.free;
    },
    setColors,
    setBib(text) {
      actors.setBib(text);
      dirty = true;
    },
    add,
    render: (now = performance.now()) => frame(now, true),
    stats: () => ({
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      frameMs,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      closeUp,
    }),
    dispose() {
      renderer.setAnimationLoop(null);
      seen.disconnect();
      controls.removeEventListener("start", onGrab);
      doc.removeEventListener("pointerdown", onTapDown, { capture: true });
      doc.removeEventListener("pointermove", onTapMove);
      doc.removeEventListener("pointerup", onTapUp);
      doc.removeEventListener("pointercancel", onTapUp);
      doc.removeEventListener("pointerdown", onTouchDown, { capture: true });
      doc.removeEventListener("pointermove", onTouchMove);
      doc.removeEventListener("pointerup", onTouchUp);
      doc.removeEventListener("pointercancel", onTouchUp);
      controls.removeEventListener("change", onControlsChange);
      controls.dispose();
      for (const l of layers) {
        if (l.object) scene.remove(l.object);
        l.dispose();
      }
      city.dispose();
      renderer.dispose();
    },
  };
}
