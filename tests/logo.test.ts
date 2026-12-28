// The logo exists in three colours and in several places (docs/decisions/2026-12-28-logo.md). These have to agree.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOGO_PATHS, LOGOS, logoSuffix } from "../src/lib/logo";

const tokens = readFileSync("src/styles/tokens.css", "utf8");
const base = readFileSync("src/layouts/Base.astro", "utf8");

describe("logo", () => {
  it.each(LOGOS)("$name: tab icon has the path and the colours of the tokens", ({ name }) => {
    const [, bg, fg] = tokens.match(new RegExp(`\\[data-logo="${name}"\\]\\{--logo-bg:(#\\w{6}); --logo-fg:(#\\w{6})\\}`))!;
    const svg = readFileSync(`public/favicon${logoSuffix(name)}.svg`, "utf8");
    expect(svg).toContain(`rx="230" fill="${bg}"`);
    expect(svg).toContain(`<path fill="${fg}" d="${LOGO_PATHS.twoLanes}"/>`);
  });
  it.each(LOGOS)("$name: has an icon for the home screen", ({ name }) => {
    expect(existsSync(`public/icon-512${logoSuffix(name)}.png`)).toBe(true);
  });
  it("the inline script in Base.astro knows the same names", () => {
    expect(base).toContain(`const names = ${JSON.stringify(LOGOS.map((l) => l.name)).replaceAll(",", ", ")};`);
  });
});
