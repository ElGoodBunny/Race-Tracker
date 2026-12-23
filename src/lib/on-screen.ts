/**
 * Tells whether el is on screen, at the start and on every change. Scrolled out and in again within a frame, the observer
 * reports both at once, oldest first: only the last entry says how it is now.
 */
export function watchOnScreen(el: Element, onChange: (on: boolean) => void): IntersectionObserver {
  const observer = new IntersectionObserver((entries) => onChange(entries[entries.length - 1].isIntersecting));
  observer.observe(el);
  return observer;
}
