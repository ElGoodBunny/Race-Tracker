// HTML labels over the runner and the spot pins (docs/decisions/2026-11-13-3d-konzept.md, step 10).
// A layer without a 3D object: view.ts calls it after the camera of the frame is set, and it moves every label
// with `transform` to where frame.project puts its anchor. So a label is never one frame behind its figure.
// Which labels are shown is placeLabels, a pure function: the runner wins, overlapping labels of lower priority
// are hidden, and there is a budget per mode.

import { pinProfile } from "../figures";
import { fmtKm, fmtPace } from "../format";
import { pinPosition } from "./actors";
import { FIGURE_UNITS, RUNNER_SIDE_UNITS, metresForPixels } from "./camera";
import type { Layer } from "./layer";
import type { Track } from "./world";

/** Space between the anchor (top of the figure) and the bottom of the label, in CSS pixels. */
export const LABEL_GAP_PX = 8;
/** At most this many labels at once (docs/decisions/2026-11-13-3d-konzept.md, "Budget"). */
export const MAX_LABELS = { follow: 12, overview: 8 } as const;
/** Height of a pin in figure units, the top of its balloon. */
const PIN_UNITS = Math.max(...pinProfile().map(([, y]) => y));

/** A label to place: anchor x, y in CSS pixels (bottom centre, LABEL_GAP_PX below the box), size and priority. */
export interface LabelBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  priority: number;
}

/**
 * Which labels to show: highest priority first, a label is left out when its anchor is outside the view or its box
 * overlaps one already placed. At most max labels. Boxes that only touch do not overlap.
 */
export function placeLabels(boxes: readonly LabelBox[], width: number, height: number, max: number): Set<string> {
  const placed: { l: number; t: number; r: number; b: number }[] = [];
  const shown = new Set<string>();
  for (const b of [...boxes].sort((p, q) => q.priority - p.priority)) {
    if (shown.size >= max) break;
    if (b.x < 0 || b.x > width || b.y < 0 || b.y > height) continue;
    const r = { l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y - LABEL_GAP_PX - b.h, b: b.y - LABEL_GAP_PX };
    if (placed.some((p) => r.l < p.r && p.l < r.r && r.t < p.b && p.t < r.b)) continue;
    placed.push(r);
    shown.add(b.id);
  }
  return shown;
}

/** Least space between a label and the left or right edge of the view, in CSS pixels (docs/tasks/041-claude-label-rand.md). */
export const EDGE_PX = 8;

/**
 * Centre x of a label of width w over an anchor at x, pushed sideways so the label stays inside a view of the given
 * width, and left of what covers its right edge. Anchors outside the view stay as they are, placeLabels leaves those
 * labels out. A label wider than the view is centred.
 */
export function keepInside(x: number, w: number, width: number, coveredRight = 0): number {
  if (x < 0 || x > width) return x;
  const lo = w / 2 + EDGE_PX;
  const hi = width - coveredRight - w / 2 - EDGE_PX;
  return lo > hi ? (width - coveredRight) / 2 : Math.min(hi, Math.max(lo, x));
}

/** Whether the label at the anchor `mark` lies on the runner, who stands from feet to head on screen and is `half` pixels wide to each side. */
export function onRunner(mark: Pick<LabelBox, "x" | "y" | "w" | "h">, feet: readonly [number, number], head: readonly [number, number], half: number): boolean {
  return (
    Math.abs(mark.x - feet[0]) < mark.w / 2 + half &&
    mark.y - LABEL_GAP_PX > Math.min(feet[1], head[1]) - half &&
    mark.y - LABEL_GAP_PX - mark.h < Math.max(feet[1], head[1])
  );
}

/** A tap at most this many CSS pixels from a pin's balloon hits the pin (docs/tasks/038-claude-spots.md). */
export const PIN_TAP_PX = 24;
/** How long a tapped spot name stays in the overview. */
export const TAP_LABEL_MS = 4000;
/** Centre of the balloon in figure units (pinProfile: radius 11 around 30). */
const BALLOON_UNITS = 30;

/** The pin nearest to x, y within maxPx, as its id, or null. Points are balloon centres in CSS pixels. */
export function pinAt(pins: readonly { id: string; x: number; y: number }[], x: number, y: number, maxPx = PIN_TAP_PX): string | null {
  let best: string | null = null;
  let bestD = maxPx;
  for (const p of pins) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestD) [best, bestD] = [p.id, d];
  }
  return best;
}

/** km marks at most this far ahead of or behind the runner (docs/tasks/040-claude-km-marken.md, like the spectators). */
const KM_MARK_NEAR = 0.6;

/** The whole km to mark while following: within KM_MARK_NEAR of the runner, not the start, not the finish or past it. */
export function kmMarks(runnerKm: number, distanceKm: number): number[] {
  const marks: number[] = [];
  for (let k = Math.max(1, Math.ceil(runnerKm - KM_MARK_NEAR)); k <= runnerKm + KM_MARK_NEAR && k < distanceKm; k++) marks.push(k);
  return marks;
}

/** A span in a label: "mono" for numbers, "label-name" for the runner's name. */
interface Part {
  text: string;
  cls: string;
}
const mono = (text: string): Part => ({ text, cls: "mono" });

interface Label {
  el: HTMLElement;
  text: string;
  w: number;
  h: number;
  shown: boolean;
}

export interface LabelOptions {
  /** Name over the runner, for example "Dima". */
  name: string;
  /** Length of the course, for the km marks. */
  distanceKm: number;
}

/**
 * Labels as a layer. The elements go into container, which lies exactly over the canvas. Styles come from the page:
 * every label has the class "label" and a text style, the runner's also "label-runner". Numbers are in spans with the class "mono",
 * the runner's name in one with "label-name".
 */
export interface Labels extends Layer {
  /**
   * A tap at x, y in CSS pixels from the top left of the view. On a pin its name shows for TAP_LABEL_MS, also in the
   * overview, and the result is the spot id: the tap belongs to the pin, not to the course below. null: no pin.
   */
  tap(x: number, y: number): string | null;
}

export function createLabels(container: HTMLElement, track: Track, o: LabelOptions): Labels {
  const labels = new Map<string, Label>();
  /** Balloon centres of the last frame, for tap. */
  let balloons: { id: string; x: number; y: number }[] = [];
  /** The tapped spot, shown until `until` (frame time). `until` is null until the next frame sets it. */
  let tapped: { id: string; until: number | null } | null = null;
  // Sizes measured before Geist has loaded are too small and would let labels overlap. Measure again once it is there.
  document.fonts?.ready.then(() => {
    for (const l of labels.values()) l.text = "";
  });

  function label(id: string, runner: boolean, cls = "label caption-5"): Label {
    let l = labels.get(id);
    if (!l) {
      const el = document.createElement("div");
      el.className = runner ? "label label-runner caption-4" : cls;
      el.style.visibility = "hidden";
      container.append(el);
      l = { el, text: "", w: 0, h: 0, shown: false };
      labels.set(id, l);
    }
    return l;
  }

  /** Sets the parts (plain text, or a span with a class) and measures the label, only when the text changed. */
  function setText(l: Label, parts: (string | Part)[]) {
    const text = parts.map((p) => (typeof p === "string" ? p : `<${p.cls}>${p.text}`)).join("");
    // A label measured while the view was hidden has no size yet: measure again.
    if (text === l.text && l.w > 0) return;
    l.text = text;
    l.el.replaceChildren(
      ...parts.map((p) => {
        if (typeof p === "string") return p;
        const span = document.createElement("span");
        span.className = p.cls;
        span.textContent = p.text;
        return span;
      }),
    );
    l.w = l.el.offsetWidth;
    l.h = l.el.offsetHeight;
  }

  return {
    frame(f) {
      const boxes: LabelBox[] = [];
      const anchors = new Map<string, [number, number]>();
      const listed = new Set(f.spots.map((s) => `spot:${s.id}`));

      if (f.runner && f.sample) {
        const l = label("runner", true);
        const pace = f.sample.pace;
        setText(l, [{ text: o.name, cls: "label-name" }, " ", mono(fmtKm(f.sample.km)), " km", ...(pace ? [" · ", mono(fmtPace(pace)), "/km"] : [])]);
        const at = f.project(f.runner.x, f.runner.y, FIGURE_UNITS * f.figureScale);
        if (at) {
          anchors.set("runner", at);
          // Above every spot, below a tapped one: the user asked for that name.
          boxes.push({ id: "runner", x: at[0], y: at[1], w: l.w, h: l.h, priority: 1e12 });
        }
      }

      if (tapped) {
        tapped.until ??= f.now + TAP_LABEL_MS;
        if (f.now >= tapped.until || !listed.has(tapped.id)) tapped = null;
      }
      // Spot names while following. In the overview they would cover the whole city, there only the tapped one.
      const km = f.sample?.km ?? 0;
      balloons = [];
      for (const s of f.spots) {
        const id = `spot:${s.id}`;
        const p = pinPosition(track, s.km, f.figureScale, f.pinScale);
        const ball = f.project(p.x, p.y, BALLOON_UNITS * f.pinScale);
        if (ball) balloons.push({ id, x: ball[0], y: ball[1] });
        const isTapped = tapped?.id === id;
        if (f.mode !== "follow" && !isTapped) continue;
        const l = label(id, false);
        // Tapped: with the km, since the overview gives no other hint where the pin is.
        setText(l, isTapped ? [s.name, " ", mono(fmtKm(s.km)), " km"] : [s.name]);
        const at = f.project(p.x, p.y, PIN_UNITS * f.pinScale);
        if (!at) continue;
        anchors.set(id, at);
        // The tapped one first, even before the runner, then spots still ahead before passed ones, nearer ones first.
        boxes.push({ id, x: at[0], y: at[1], w: l.w, h: l.h, priority: isTapped ? Infinity : (s.passed ? -1e6 : 0) - Math.abs(s.km - km) });
      }

      // km marks while following, on the course at ground level. Last in priority: a mark never hides a name. Nor does it
      // lie on the runner's legs while he passes it.
      const head = anchors.get("runner");
      const feet = f.runner && f.project(f.runner.x, f.runner.y);
      const half = (RUNNER_SIDE_UNITS * f.figureScale) / metresForPixels(1, f.pose.dist, f.height);
      const marks = new Set(f.mode === "follow" && f.sample ? kmMarks(km, o.distanceKm).map((k) => `km:${k}`) : []);
      for (const id of marks) {
        const k = Number(id.slice("km:".length));
        const l = label(id, false, "label label-km caption-5");
        setText(l, [mono(String(k)), " km"]);
        const p = track.at(k);
        const at = f.project(p.x, p.y, 0);
        if (!at || (head && feet && onRunner({ x: at[0], y: at[1], w: l.w, h: l.h }, feet, head, half))) continue;
        anchors.set(id, at);
        boxes.push({ id, x: at[0], y: at[1], w: l.w, h: l.h, priority: -2e6 - Math.abs(k - km) });
      }

      // Near the left or right edge the label slides into the view instead of being cut off. It stays over its anchor
      // in height, so it still moves with the figure in the same frame. The runner's label and the one tapped in the
      // overview also stay clear of the camera bar.
      for (const b of boxes) {
        const x = keepInside(b.x, b.w, f.width, b.id === "runner" || f.mode === "overview" ? f.coveredRight : 0);
        if (x === b.x) continue;
        b.x = x;
        anchors.set(b.id, [x, b.y]);
      }

      const shown = placeLabels(boxes, f.width, f.height, MAX_LABELS[f.mode]);
      for (const [id, l] of labels) {
        if ((id.startsWith("spot:") && !listed.has(id)) || (id.startsWith("km:") && !marks.has(id))) {
          // The spot is gone from the list, or the km mark is out of reach.
          l.el.remove();
          labels.delete(id);
          continue;
        }
        const at = anchors.get(id);
        const show = shown.has(id) && at !== undefined;
        if (show) l.el.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, calc(-100% - ${LABEL_GAP_PX}px))`;
        if (show !== l.shown) {
          l.shown = show;
          l.el.style.visibility = show ? "visible" : "hidden";
        }
      }
    },
    tap(x, y) {
      const id = pinAt(balloons, x, y);
      if (!id) return null;
      tapped = { id, until: null };
      return id.slice("spot:".length);
    },
    // Keeps the loop drawing while a tapped name is up, and for the one frame that hides it again.
    busy: () => tapped !== null,
    dispose() {
      for (const l of labels.values()) l.el.remove();
      labels.clear();
    },
  };
}
