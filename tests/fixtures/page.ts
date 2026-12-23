// Tab and network of a browser for the tests of onReturn (src/lib/live/supabase.ts). Needs vi.unstubAllGlobals() after.
import { vi } from "vitest";

export function fakePage() {
  const document = Object.assign(new EventTarget(), { hidden: false });
  const window = new EventTarget();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  const tab = (hidden: boolean) => {
    document.hidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  };
  return { show: () => tab(false), hide: () => tab(true), online: () => window.dispatchEvent(new Event("online")) };
}
