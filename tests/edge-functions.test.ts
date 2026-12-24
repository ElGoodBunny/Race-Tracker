// Edge Functions load their packages themselves, npm audit only sees package-lock.json. Same version in both, so the
// audit in .gitlab-ci.yml covers what the functions run.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sameToken } from "../supabase/functions/_shared/token";

const DIR = "supabase/functions";
const lock = JSON.parse(readFileSync("package-lock.json", "utf8")).packages as Record<string, { version: string }>;
const imports = readdirSync(DIR, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts"))
  .flatMap((f) => [...readFileSync(`${DIR}/${f}`, "utf8").matchAll(/["'](?:npm|jsr):\/?((?:@[^/"']+\/)?[^@/"']+)(?:@([^/"']+))?[^"']*["']/g)].map((m) => ({ file: f, name: m[1], version: m[2] })));

describe("packages of the edge functions", () => {
  it("finds the imports", () => {
    expect(imports.map((i) => i.name)).toEqual(expect.arrayContaining(["@supabase/supabase-js", "web-push"]));
  });

  it.each(imports)("$file loads $name in the version of package-lock.json", ({ name, version }) => {
    expect(version).toBe(lock[`node_modules/${name}`]?.version);
  });
});

describe("sameToken", () => {
  it("accepts only the same token", async () => {
    expect(await sameToken("geheim-1", "geheim-1")).toBe(true);
    for (const wrong of ["", "geheim-2", "geheim-", "geheim-11", "Geheim-1"]) expect(await sameToken(wrong, "geheim-1")).toBe(false);
  });
});
