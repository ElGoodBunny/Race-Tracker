// Runner, pins and confetti in the 3D view, built from src/lib/figures.ts (docs/decisions/2026-11-13-3d-konzept.md).
// A layer like the others: view.ts hands it the frame, it places the figures. It decides nothing about the race:
// where the runner is and which spots are passed comes in with the frame.

import { Group, InstancedMesh, Mesh, type Material, type Object3D, type Texture } from "three";
import { createConfetti, createPin, createRunner, createSpectator, figurePalette, type Confetti, type FigurePalette, type Runner, type Spectator } from "../figures";
import { bibTexture } from "./bib";
import { ease, pinOffset, type Mode } from "./camera";
import type { Frame, Layer, SpotState } from "./layer";
import { toThree, type Track } from "./world";

/** Stride of the running animation when the source has no cadence, in steps per minute. */
const DEFAULT_CADENCE = 170;
/** The figure runs at full swing at this pace (seconds per km) and faster. */
const FULL_SWING_PACE = 330;
/** Seconds from standing to full stride and back, on the one easing curve (docs/DESIGN.md: 500 ms for position). */
const STRIDE_BLEND_S = 0.5;
/** Pose held with reduced motion: one leg forward with the knee bent, the other pushing off. */
const STILL_PHASE = Math.PI / 4;

/** Running animation between frames. phase 0..2π per two steps, run 0 standing to 1 running, amp the swing at full run. */
export interface Stride {
  phase: number;
  run: number;
  amp: number;
  /** What the figure shows: amp along the easing curve of run. */
  swing: number;
}

export interface StrideInput {
  dt: number;
  moving: boolean;
  animate: boolean;
  pace: number | null;
  cad: number | null;
}

/**
 * Next frame of the running animation (docs/tasks/059-claude-laufanimation.md). The legs take the measured cadence in
 * wall time, at every replay speed: the figure is drawn about 12 times a person's size, so its feet slide over the
 * ground at 1× and glide at 60× whatever the rhythm, and a rhythm tied to the ground would be slow motion at 1× and
 * flicker at 60×. Without a pace the runner stands. Standing and running blend over STRIDE_BLEND_S. With reduced motion
 * the figure holds one stride pose, also when it stops, and never moves its legs.
 */
export function stride(s: Stride, i: StrideInput): Stride {
  const running = i.moving && i.pace !== null;
  const amp = running ? Math.min(1, FULL_SWING_PACE / i.pace!) : s.amp;
  // The view draws nothing more once the runner stops with reduced motion, so the pose must not depend on stopping:
  // it changes only while running. Before the first run the figure stands.
  if (!i.animate) return { phase: STILL_PHASE, run: 0, amp, swing: amp };
  let run = s.run + ((running ? 1 : -1) * i.dt) / STRIDE_BLEND_S;
  // Snap the ends, so a float rest of 1e-16 does not keep the legs turning.
  run = run < 1e-6 ? 0 : run > 1 - 1e-6 ? 1 : run;
  // A watch may send 0 while the runner moves: that is no cadence.
  const steps = i.cad && i.cad > 0 ? i.cad : DEFAULT_CADENCE;
  const phase = run > 0 ? (s.phase + i.dt * (steps / 60) * Math.PI) % (2 * Math.PI) : s.phase;
  return { phase, run, amp, swing: amp * ease(run) };
}

/**
 * Where the pin of a spot stands, to the right of the direction of travel: (dy, -dx). Far enough out that the runner
 * passes beside it at both scales, so it moves out when the camera zooms out. Labels use it too.
 */
export function pinPosition(track: Track, km: number, figureScale: number, pinScale: number): { x: number; y: number } {
  const at = track.at(km);
  const off = pinOffset(figureScale, pinScale);
  return { x: at.x + at.dy * off, y: at.y - at.dx * off };
}

/** Spots at most this far behind the first one of a group stand together (docs/tasks/038-claude-spots.md). */
const CROWD_KM = 0.05;
const CROWD_MAX = 4;
/** Groups are only placed this close to the runner, and never more figures than this. */
const CROWD_NEAR_KM = 0.6;
const FIGURES_MAX = 8;
/** Spectators against the runner: about 27 units tall instead of 38. */
const SPECTATOR_SCALE = 0.8;
/** Bursts in the air at the same time, one per passed spot. */
const CONFETTI_MAX = 3;

export interface Crowd {
  /** km of the first spot: the group stands at its pin. */
  km: number;
  /** One figure per spot. */
  ids: string[];
}

/**
 * Who stands at the course: one figure per spot, spots close together as one group, only while following and only
 * near the runner. The nearest groups first up to FIGURES_MAX figures, returned in course order.
 */
export function crowds(spots: readonly SpotState[], runnerKm: number, mode: Mode): Crowd[] {
  if (mode !== "follow") return [];
  const groups: Crowd[] = [];
  for (const s of [...spots].sort((a, b) => a.km - b.km)) {
    const last = groups.at(-1);
    if (last && s.km - last.km <= CROWD_KM) {
      if (last.ids.length < CROWD_MAX) last.ids.push(s.id);
    } else groups.push({ km: s.km, ids: [s.id] });
  }
  const out: Crowd[] = [];
  let figures = 0;
  for (const g of groups.filter((c) => Math.abs(c.km - runnerKm) <= CROWD_NEAR_KM).sort((a, b) => Math.abs(a.km - runnerKm) - Math.abs(b.km - runnerKm))) {
    if (figures + g.ids.length > FIGURES_MAX) break;
    figures += g.ids.length;
    out.push(g);
  }
  return out.sort((a, b) => a.km - b.km);
}

/** Shirt, skin, hair and hair style of a spot's figure, from its id alone (FNV-1a), so it never changes while the spot exists. */
export function spectatorLook(id: string, p: FigurePalette): { shirt: string; skin: string; hair: string; style: 0 | 1 | 2 } {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
  const pick = <T>(list: readonly T[], shift: number) => list[(h >>> shift) % list.length];
  return { shirt: pick(p.flags, 0), skin: pick(p.skin, 8), hair: pick(p.hair, 16), style: pick([0, 1, 2] as const, 24) };
}

/** Order of the figures layer: after the course band, which is drawn over the buildings from far away (4.5 and 4.6). */
const ORDER = 6;

/**
 * three.js sorts by the order of the innermost group, so every group inside a figure needs the layer's order.
 * Otherwise the runner (order 0) is drawn before the band and the band lies over him (package 039).
 */
function ordered<T extends Object3D>(o: T): T {
  o.traverse((c) => {
    if (c instanceof Group) c.renderOrder = ORDER;
  });
  return o;
}

function disposeTree(o: Object3D) {
  o.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    c.geometry.dispose();
    for (const m of ([] as Material[]).concat(c.material)) m.dispose();
    // The matrices and colours of the instances are not part of the geometry.
    if (c instanceof InstancedMesh) c.dispose();
  });
}

export interface Actors extends Layer {
  /** Number on the runner's shirt, null for none. The page calls it once the font is loaded (package 054). */
  setBib(text: string | null): void;
}

/** makeBib draws the number. The default needs a document, tests pass their own. */
export function createActors(track: Track, makeBib: (text: string, bg: string, ink: string) => Texture = bibTexture): Actors {
  const group = new Group();
  group.renderOrder = ORDER;
  let flags: string[] = [];
  let palette: FigurePalette | null = null;
  let runner: Runner | null = null;
  let bib: string | null = null;
  /** Materials do not free their map, so the layer keeps the texture and frees it itself. */
  let bibTex: Texture | null = null;
  /** Each burst keeps the km of the spot whose pin it came from. */
  let confetti: { c: Confetti; km: number | null; at: number }[] = [];
  let bursts = 0;
  let gait: Stride = { phase: 0, run: 0, amp: 0, swing: 0 };
  const pins = new Map<string, { group: Group; passed: boolean; km: number }>();
  /** Spectators by spot id, with the km of the group they stand in and their place in it. */
  const fans = new Map<string, { s: Spectator; km: number; slot: number; of: number }>();

  const clearPins = () => {
    for (const p of pins.values()) {
      group.remove(p.group);
      disposeTree(p.group);
    }
    pins.clear();
  };

  const clearFans = () => {
    for (const f of fans.values()) {
      group.remove(f.s.group);
      disposeTree(f.s.group);
    }
    fans.clear();
  };

  /** Builds the figures of the groups near the runner, drops the others, and stands them beside their pin facing the course. */
  function syncFans(list: Crowd[], f: Frame) {
    const want = new Map(list.flatMap((c) => c.ids.map((id, slot) => [id, { km: c.km, slot, of: c.ids.length }] as const)));
    for (const [id, fan] of fans) {
      const w = want.get(id);
      if (w && w.km === fan.km && w.slot === fan.slot && w.of === fan.of) continue;
      group.remove(fan.s.group);
      disposeTree(fan.s.group);
      fans.delete(id);
    }
    if (!palette) return;
    for (const [id, w] of want) {
      let fan = fans.get(id);
      if (!fan) {
        const s = createSpectator(palette, spectatorLook(id, palette));
        ordered(s.group);
        s.group.name = "spectator";
        group.add(s.group);
        fan = { s, ...w };
        fans.set(id, fan);
      }
      const at = track.at(fan.km);
      const pin = pinPosition(track, fan.km, f.figureScale, f.pinScale);
      const scale = SPECTATOR_SCALE * f.figureScale;
      // In a row behind the pin, on the same line beside the course: further out they would stand in the houses.
      // Units are figure units like the pin offset (pin radius 11, a figure about 13 wide).
      const along = -(11 * f.pinScale + (8 + fan.slot * 13) * scale);
      fan.s.group.position.set(...toThree(pin.x + at.dx * along, pin.y + at.dy * along));
      // They face +x: turn them towards the course, against the side the pins stand on.
      fan.s.group.rotation.y = Math.atan2(at.dx, -at.dy);
      fan.s.group.scale.setScalar(scale);
      if (f.animate) fan.s.cheer(f.now / 1000);
    }
  }

  /** Builds the runner from the palette and the bib, in place of the old one. Position and pose come with the next frame. */
  function buildRunner() {
    if (!palette) return;
    if (runner) {
      group.remove(runner.group);
      disposeTree(runner.group);
    }
    bibTex?.dispose();
    bibTex = bib ? makeBib(bib, palette.bib, palette.bibInk) : null;
    runner = createRunner(palette, bibTex ?? undefined);
    ordered(runner.group);
    runner.group.visible = false;
    group.add(runner.group);
  }

  function syncPins(spots: readonly SpotState[], figureScale: number, scale: number, animate: boolean, now: number) {
    for (const [id, p] of pins) {
      const s = spots.find((x) => x.id === id);
      if (s && s.km === p.km) continue;
      group.remove(p.group);
      disposeTree(p.group);
      pins.delete(id);
    }
    spots.forEach((s, i) => {
      let p = pins.get(s.id);
      if (!p) {
        p = { group: ordered(createPin(flags[i % flags.length])), passed: s.passed, km: s.km };
        group.add(p.group);
        pins.set(s.id, p);
      }
      const { x, y } = pinPosition(track, s.km, figureScale, scale);
      p.group.position.set(...toThree(x, y));
      p.group.scale.setScalar(scale);
      // Confetti exactly when events.ts reports the spot as passed. A spot that arrives already passed stays quiet, and
      // so do the ones a jump in time skipped.
      if (s.passedNow && !p.passed && animate && confetti.length) {
        // A free burst, or else the oldest one.
        const b = confetti.find((x) => x.c.active() === 0) ?? confetti.reduce((a, x) => (x.at < a.at ? x : a));
        b.km = s.km;
        b.at = now + bursts++ / 1e6;
        b.c.burst(0, 34, 0);
      }
      p.passed = s.passed;
    });
  }

  return {
    object: group,
    frame(f) {
      if (!runner) return;
      syncPins(f.spots, f.figureScale, f.pinScale, f.animate, f.now);
      syncFans(crowds(f.spots, f.sample?.km ?? -Infinity, f.mode), f);
      // Where the pin is in this frame and at its scale, not as at the burst: a flight from the overview would
      // otherwise leave huge pieces far beside the course.
      for (const b of confetti) {
        // An idle burst would still cost a draw call with all pieces at scale 0.
        b.c.mesh.visible = b.c.active() > 0;
        if (b.km === null) continue;
        const { x, y } = pinPosition(track, b.km, f.figureScale, f.pinScale);
        b.c.mesh.position.set(...toThree(x, y));
        b.c.mesh.scale.setScalar(f.pinScale);
        b.c.step(f.dt);
      }
      runner.group.visible = f.runner !== null;
      if (!f.runner || !f.sample) return;
      runner.group.position.set(...toThree(f.runner.x, f.runner.y));
      runner.group.rotation.y = f.runner.heading;
      runner.group.scale.setScalar(f.figureScale);
      gait = stride(gait, { dt: f.dt, moving: f.moving, animate: f.animate, pace: f.sample.pace, cad: f.sample.cad });
      runner.pose(gait.phase, gait.swing);
      runner.pulse(f.now / 1000, f.animate);
    },
    setColors(tokens, dark) {
      // Figure colours sit in many small materials. Rebuilding the few figures is simpler than recolouring them.
      palette = figurePalette(tokens, dark);
      flags = palette.flags;
      buildRunner();
      for (const b of confetti) {
        group.remove(b.c.mesh);
        disposeTree(b.c.mesh);
      }
      confetti = Array.from({ length: CONFETTI_MAX }, () => ({ c: createConfetti(flags), km: null, at: -Infinity }));
      for (const b of confetti) group.add(b.c.mesh);
      clearPins();
      clearFans();
    },
    setBib(text) {
      if (text === bib) return;
      bib = text;
      buildRunner();
    },
    busy: () => confetti.some((b) => b.c.active() > 0),
    dispose() {
      disposeTree(group);
      bibTex?.dispose();
      bibTex = null;
    },
  };
}
