import { describe, expect, it } from "vitest";
import { turnstileWidget, type Turnstile } from "../src/components/turnstile";

type Opts = Record<string, (arg?: string) => unknown>;

/** A loader that hands out a fake Turnstile and remembers what was rendered and reset. */
function fake(fails = 0) {
  const seen = { loads: 0, renders: 0, resets: [] as string[], opts: {} as Opts };
  const ts: Turnstile = {
    render: (_el, opts) => {
      seen.renders++;
      seen.opts = opts as Opts;
      return "w1";
    },
    reset: (id) => seen.resets.push(id),
  };
  const load = () => {
    seen.loads++;
    return seen.loads <= fails ? Promise.reject(new Error("turnstile failed")) : Promise.resolve(ts);
  };
  return { seen, load };
}
const box = {} as HTMLElement;
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("turnstileWidget", () => {
  it("does nothing without a site key", async () => {
    const { seen, load } = fake();
    const w = turnstileWidget(box, undefined, () => {}, load);
    w.mount();
    await tick();
    expect(seen.loads).toBe(0);
    expect(w.mounted()).toBe(false);
  });

  it("renders once and keeps the token until it expires", async () => {
    const { seen, load } = fake();
    const w = turnstileWidget(box, "key", () => {}, load);
    w.mount();
    w.mount();
    await tick();
    w.mount();
    expect(seen.renders).toBe(1);
    expect(w.mounted()).toBe(true);
    expect(w.token()).toBeUndefined();
    seen.opts.callback("tok");
    expect(w.token()).toBe("tok");
    seen.opts["expired-callback"]();
    expect(w.token()).toBeUndefined();
  });

  it("reset forgets the token and resets the widget", async () => {
    const { seen, load } = fake();
    const w = turnstileWidget(box, "key", () => {}, load);
    w.reset();
    expect(seen.resets).toEqual([]);
    w.mount();
    await tick();
    seen.opts.callback("tok");
    w.reset();
    expect(w.token()).toBeUndefined();
    expect(seen.resets).toEqual(["w1"]);
  });

  it("reports a widget error with its code and drops the token", async () => {
    const { seen, load } = fake();
    const errors: string[] = [];
    const w = turnstileWidget(box, "key", (t) => errors.push(t), load);
    w.mount();
    await tick();
    seen.opts.callback("tok");
    expect(seen.opts["error-callback"]("110200")).toBe(true);
    expect(w.token()).toBeUndefined();
    expect(errors).toEqual(["Die Prüfung gegen Bots hat nicht geklappt (Code 110200). Lad die Seite neu und versuch es nochmal."]);
  });

  it("reports a failed load and loads again on the next mount", async () => {
    const { seen, load } = fake(1);
    const errors: string[] = [];
    const w = turnstileWidget(box, "key", (t) => errors.push(t), load);
    w.mount();
    await tick();
    expect(errors).toEqual(["Die Prüfung gegen Bots lädt nicht. Prüf deine Verbindung."]);
    expect(w.mounted()).toBe(false);
    w.mount();
    await tick();
    expect(seen.loads).toBe(2);
    expect(w.mounted()).toBe(true);
  });
});
