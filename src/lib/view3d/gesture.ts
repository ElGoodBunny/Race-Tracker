// Touch on the 3D map: which finger scrolls the page and which moves the map (docs/decisions/2027-01-01-scrollen-auf-der-karte.md).
// One finger up or down belongs to the page. One finger sideways moves the map, from then on in any direction.
// Two fingers zoom: while the camera follows the runner the follow distance, without taking the camera (step 8),
// otherwise they go to the free camera. Pure logic, view.ts feeds it the pointer events.

/** A finger has to move this far (CSS px) before it counts as dragging. Below the 10 px after which iOS scrolls. */
export const DRAG_PX = 8;

export interface Finger {
  id: number;
  x: number;
  y: number;
}

export type GestureResult =
  | { type: "none" }
  /** Multiply the follow distance by this: below 1 is closer. */
  | { type: "zoom"; factor: number }
  /** These fingers move the map from here on: hand them to the free camera. Comes once per finger. */
  | { type: "hand"; fingers: Finger[] };

export interface MapGesture {
  /** following: the camera is at the runner, two fingers zoom there. */
  down(id: number, x: number, y: number, following: boolean): GestureResult;
  move(id: number, x: number, y: number): GestureResult;
  up(id: number): void;
  /** Forget all fingers, for a touch whose end never came. */
  reset(): void;
  /** The map has this touch until all fingers are up, so the page must not scroll with it. */
  readonly taken: boolean;
}

const NONE: GestureResult = { type: "none" };

export function createMapGesture(): MapGesture {
  /** scrolls: this finger went up or down first, the browser scrolls the page with it. Decided once, like there. */
  const fingers = new Map<number, Finger & { startX: number; startY: number; scrolls: boolean }>();
  // Who has the touch. Once it is not the page any more, it stays that way until all fingers are up.
  let owner: "page" | "zoom" | "camera" = "page";

  const spread = () => {
    if (fingers.size !== 2) return 0;
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const hand = (list: Iterable<Finger>): GestureResult => {
    owner = "camera";
    return { type: "hand", fingers: [...list].map(({ id, x, y }) => ({ id, x, y })) };
  };

  return {
    down(id, x, y, following) {
      const f = { id, x, y, startX: x, startY: y, scrolls: false };
      fingers.set(id, f);
      if (owner === "camera") return hand([f]);
      if (owner === "page" && fingers.size > 1) {
        if (!following) return hand(fingers.values());
        owner = "zoom";
      }
      return NONE;
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f || owner === "camera") return NONE;
      const before = spread();
      f.x = x;
      f.y = y;
      if (owner === "zoom") {
        const after = spread();
        return before > 0 && after > 0 ? { type: "zoom", factor: before / after } : NONE;
      }
      const dx = Math.abs(x - f.startX);
      const dy = Math.abs(y - f.startY);
      if (f.scrolls || Math.hypot(dx, dy) <= DRAG_PX) return NONE;
      if (dx > dy) return hand([f]);
      f.scrolls = true;
      return NONE;
    },
    up(id) {
      fingers.delete(id);
      if (fingers.size === 0) owner = "page";
    },
    reset() {
      fingers.clear();
      owner = "page";
    },
    get taken() {
      return owner !== "page";
    },
  };
}
