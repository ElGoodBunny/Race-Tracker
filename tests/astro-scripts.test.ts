import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const run = (input: string) => execFileSync("awk", ["-f", "scripts/astro-scripts.awk"], { input, encoding: "utf8" }).split("\n");

describe("astro-scripts.awk", () => {
  it("keeps frontmatter and scripts on their lines and drops the markup", () => {
    const out = run(["---", "const a = 1;", "---", "<p>eval(x)</p>", "<script>", "  eval(b);", "</script>", "<p>end</p>", ""].join("\n"));
    expect(out).toEqual(["", "const a = 1;", "", "", "", "  eval(b);", ";", "", ""]);
  });

  it("keeps scripts with attributes on one line", () => {
    expect(run("<b>x</b><script is:inline>eval(a)</script><script>eval(b)</script><i>y</i>\n")).toEqual(["eval(a);eval(b);", ""]);
  });
});
