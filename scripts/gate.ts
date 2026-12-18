// Gates for a work package (docs/tasks/075-claude-tor-skript.md): files, tests, checks, audit, gitleaks, one exit code.
// Judges the agent that built the package, so it trusts neither the current file list nor a clean working tree.
//
// Usage: node scripts/gate.ts <package file> [options]
//   --base <branch>      branch the work package started from, default phase-2
//   --list-from <commit> commit to read "Erlaubte Dateien" from, must be an ancestor of HEAD. Default: the merge base if it
//                        holds the package file, else the first commit after it (one parent, the merge base)
//   --only-git           run only the gates that read git (sauber, dateien, tests bleiben, rls), not with --write
//   --write              also write the section "## Tore" into the package file
// Run it in the worktree of the package. The section goes to stdout, the exit code is 1 when a gate is red.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  addedSkips,
  deletedTests,
  gateSection,
  isTestFile,
  migrationWithoutRls,
  onlyPackageLines,
  outsideAllowed,
  parseAllowedFiles,
  parseNameStatus,
  skippedInReport,
  testDelta,
  withGateSection,
  type GateResult,
} from "./lib/gate.ts";

const { values: a, positionals } = parseArgs({
  options: {
    base: { type: "string", default: "phase-2" },
    "list-from": { type: "string" },
    "only-git": { type: "boolean", default: false },
    write: { type: "boolean", default: false },
  },
  allowPositionals: true,
});
if (positionals.length !== 1) {
  console.error("Usage: node scripts/gate.ts <package file> [--base phase-2] [--list-from <commit>] [--only-git] [--write]");
  process.exit(2);
}
if (a["only-git"] && a.write) {
  console.error("--only-git runs a part of the gates, so it must not write the section. Drop one of the two");
  process.exit(2);
}
const taskPath = relative(process.cwd(), resolve(positionals[0])).split("\\").join("/");

const MIN = 60_000;
const KEEP = 64 * 1024;
const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;

interface Run {
  code: number | null;
  out: string;
  timedOut: boolean;
  missing: boolean;
}

/** Runs a command in its own process group, so a timeout also ends what it started (the preview server of e2e). */
function run(cmd: string, args: string[], timeoutMs = 10 * MIN): Promise<Run> {
  return new Promise((done) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], detached: true });
    let out = "";
    let timedOut = false;
    let missing = false;
    const take = (d: Buffer) => {
      out = (out + d.toString("utf8")).slice(-KEEP);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, timeoutMs);
    child.on("error", (e: NodeJS.ErrnoException) => {
      missing = e.code === "ENOENT";
      out += String(e.message);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code, out: out.replace(ANSI, ""), timedOut, missing });
    });
  });
}

/** git with the output kept whole and stderr apart. Throws on an exit code outside okCodes or after 60 s. */
function git(args: string[], okCodes = [0]): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn("git", args, { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const timer = setTimeout(() => child.kill("SIGKILL"), 60_000);
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => {
      clearTimeout(timer);
      fail(new Error(`git ${args.join(" ")}: ${e.message}`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (signal) return fail(new Error(`git ${args.join(" ")}: Zeit überschritten`));
      if (code === null || !okCodes.includes(code)) {
        return fail(new Error(`git ${args.join(" ")} endete mit ${code}: ${Buffer.concat(err).toString("utf8").trim()}`));
      }
      done(Buffer.concat(out).toString("utf8"));
    });
  });
}
/** Exit code 0 is true, 1 is false, anything else throws. */
const gitTest = async (...args: string[]) => {
  try {
    await git(args);
    return true;
  } catch (e) {
    if (/endete mit 1:/.test(String(e))) return false;
    throw e;
  }
};
// Same diff text whatever the user's git config says: fixed prefixes, no external diff, no filters, no quoting of names.
const CONF = ["-c", "core.quotePath=false", "-c", "diff.mnemonicPrefix=false", "-c", "diff.noprefix=false"];
const DIFF = ["--no-ext-diff", "--no-textconv", "--text", "--no-color", "--no-renames"];
const gitDiff = (...args: string[]) => git([...CONF, "diff", ...DIFF, ...args]);

const results: GateResult[] = [];
const add = (name: string, problems: string[]) =>
  results.push({ name, state: problems.length ? "rot" : "bestanden", tail: problems.join("\n") });

/** Command gate: `retries` extra attempts after a red one, a pass on a later attempt is "zweiter Anlauf". */
async function command(name: string, cmd: string, args: string[], retries: number, timeoutMs = 10 * MIN) {
  let last: Run | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    last = await run(cmd, args, timeoutMs);
    if (last.code === 0 && !last.timedOut) {
      results.push({ name, state: attempt === 0 ? "bestanden" : "zweiter Anlauf", tail: "" });
      return;
    }
  }
  const r = last!;
  const why = r.timedOut ? "Zeit überschritten\n" : r.missing ? `${cmd} fehlt\n` : "";
  results.push({ name, state: "rot", tail: why + r.out });
}

/** Text of the package file the list of allowed files is read from, or null when it cannot be determined.
 *  Never the working tree and never "the commit that added the file": a second history could add it again with a longer list. */
async function listSource(mergeBase: string): Promise<string | null> {
  const show = (c: string) => git(["show", `${c}:${taskPath}`]);
  const has = (c: string) => gitTest("cat-file", "-e", `${c}:${taskPath}`);
  if (a["list-from"]) {
    if (!(await gitTest("merge-base", "--is-ancestor", a["list-from"], "HEAD")) || !(await has(a["list-from"]))) return null;
    return show(a["list-from"]);
  }
  if (await has(mergeBase)) return show(mergeBase);
  const first = (await git(["rev-list", "--reverse", "--topo-order", "--ancestry-path", `${mergeBase}..HEAD`])).split("\n")[0];
  if (!first) return null;
  const parents = (await git(["rev-list", "--parents", "-n", "1", first])).trim().split(" ").slice(1);
  if (parents.length !== 1 || parents[0] !== mergeBase || !(await has(first))) return null;
  return show(first);
}

let head = "unbekannt";
let dirty = false;
let tmp: string | undefined;
try {
  head = (await git(["rev-parse", "--short=12", "HEAD"])).trim();

  // 1 sauber: clean tree, and no file hidden from git with skip-worktree or assume-unchanged
  const status = (await git(["status", "--porcelain", "-z"])).split("\0").filter(Boolean);
  dirty = status.length > 0;
  const hidden = (await git(["ls-files", "-v", "-z"])).split("\0").filter((l) => /^[a-zS]/.test(l));
  add("sauber", [...(status.length ? ["Offene Änderungen:", ...status] : []), ...hidden.map((l) => `Vor git versteckt: ${l.slice(2)}`)]);

  // 2 dateien
  const mergeBase = (await git(["merge-base", a.base!, "HEAD"])).trim();
  const tracked = parseNameStatus(await gitDiff("--name-status", "-z", mergeBase));
  const untracked = (await git(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean);
  const entries = [...tracked, ...untracked.map((path) => ({ status: "A", path }))];
  const changed = entries.map((e) => e.path);

  const files: string[] = [];
  const listText = await listSource(mergeBase);
  let allowed: string[] = [];
  if (listText === null) {
    files.push("Liste nicht bestimmbar, --list-from angeben");
  } else {
    allowed = parseAllowedFiles(listText);
    if (!allowed.length) files.push("Liste der erlaubten Dateien ist leer");
  }
  if (!changed.length) files.push(`Keine Änderung gegenüber ${a.base}`);
  for (const f of outsideAllowed(changed, allowed, taskPath)) files.push(`Außerhalb der Liste: ${f}`);
  if (changed.includes("AGENTS.md") && !allowed.includes("AGENTS.md")) {
    let same = false;
    try {
      same = onlyPackageLines(await git(["show", `${mergeBase}:AGENTS.md`]), readFileSync("AGENTS.md", "utf8"));
    } catch {
      // deleted or new AGENTS.md: not a package line change
    }
    if (!same) files.push("AGENTS.md: geändert über Paketzeilen hinaus");
  }
  add("dateien", files);

  // 3 tests bleiben: the whole diff, the functions pick the test files
  let diff = await gitDiff(mergeBase);
  for (const f of untracked.filter(isTestFile)) {
    // --no-index exits 1 when the files differ, which they always do against /dev/null
    diff += "\n" + (await git([...CONF, "diff", ...DIFF, "--no-index", "--", "/dev/null", f], [0, 1]));
  }
  const tests = [
    ...deletedTests(entries).map((f) => `Testdatei gelöscht: ${f}`),
    ...addedSkips(diff).map((s) => `Test abgeschaltet: ${s}`),
  ];
  const delta = testDelta(diff);
  if (delta < 0) tests.push(`Weniger Tests als auf ${a.base}: ${delta}`);
  add("tests bleiben", tests);

  // 4 rls
  add("rls", migrationWithoutRls(changed, diff) ? ["Migration geändert, aber kein neuer Test in tests/rls.test.ts"] : []);

  if (!a["only-git"]) {
    // npm ci first: the agent may have changed node_modules, so the npm gates must not trust it
    await command("installiert", "npm", ["ci"], 0);
    await command("check", "npm", ["run", "check"], 0);
    tmp = mkdtempSync(join(tmpdir(), "gate-"));
    const report = join(tmp, "vitest.json");
    await command("test", "npx", ["vitest", "run", "--reporter=default", "--reporter=json", `--outputFile=${report}`], 0);
    const test = results[results.length - 1];
    if (test.state !== "rot") {
      let skipped = 0;
      try {
        skipped = skippedInReport(readFileSync(report, "utf8"));
      } catch (e) {
        test.state = "rot";
        test.tail = `Bericht nicht lesbar: ${(e as Error).message}`;
      }
      if (skipped > 0) {
        test.state = "rot";
        test.tail = `Übersprungene oder offene Tests: ${skipped}`;
      }
    }
    await command("build", "npm", ["run", "build"], 0);
    await command("e2e", "npm", ["run", "e2e"], 1, 20 * MIN);
    await command("audit", "npm", ["audit", "--audit-level=high"], 2);
    await command("gitleaks", "gitleaks", ["git", ".", "--no-banner"], 0);
  }
} catch (e) {
  results.push({ name: "abbruch", state: "rot", tail: (e as Error).message });
} finally {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}

const section = gateSection(results, head, dirty);
process.stdout.write(section);
if (a.write) writeFileSync(taskPath, withGateSection(readFileSync(taskPath, "utf8"), section));
process.exit(results.some((r) => r.state === "rot") ? 1 : 0);
