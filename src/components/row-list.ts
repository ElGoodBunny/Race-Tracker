// A list that is drawn again and again (every 15 s, on every change of the race) without being rebuilt: a row stays in
// the page as long as its id is there, so a focused button keeps the focus and screen readers hear only what changed.

export interface Row<T> {
  el: HTMLElement;
  /** Shows the item, i is its place in the list. Runs on every draw, so it only touches what differs (setText). */
  update(item: T, i: number): void;
}

/** Leaves the text node alone if nothing changes, otherwise aria-live would read it out again. */
export function setText(node: Node, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

/**
 * Returns the function that draws the items, or `empty` without any. If the row with the focused button goes away, the
 * focus moves to the button that takes its place, else to the last one, and without buttons to `heading`.
 */
export function rowList<T extends { id: string }>(box: HTMLElement, make: () => Row<T>, empty: HTMLElement, heading: HTMLElement): (items: readonly T[]) => void {
  let rows = new Map<string, Row<T>>();
  const visibleButtons = () => [...box.querySelectorAll<HTMLElement>("button:not([hidden])")];
  return (items) => {
    const focused = box.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const place = focused ? visibleButtons().indexOf(focused) : -1;
    rows = new Map(items.map((item) => [item.id, rows.get(item.id) ?? make()]));
    items.forEach((item, i) => rows.get(item.id)!.update(item, i));

    const wanted = items.length ? [...rows.values()].map((r) => r.el) : [empty];
    for (const child of [...box.children]) if (!wanted.includes(child as HTMLElement)) child.remove();
    // A row that is already in place is not touched: moving it would take the focus away.
    wanted.forEach((el, i) => {
      if (box.children[i] !== el) box.insertBefore(el, box.children[i] ?? null);
    });

    if (!focused || document.activeElement === focused) return;
    const buttons = visibleButtons();
    if (!buttons.length) heading.tabIndex = -1;
    (focused.isConnected ? focused : (buttons[Math.min(place, buttons.length - 1)] ?? heading)).focus();
  };
}
