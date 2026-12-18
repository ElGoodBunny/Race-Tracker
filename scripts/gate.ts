// Gates for a work package (docs/tasks/075-claude-tor-skript.md): files, tests, checks, audit, gitleaks, one exit code.
// Judges the agent that built the package, so it trusts neither the current file list nor a clean working tree.
//
// Usage: node scripts/gate.ts <package file> [options]
//   --base <branch>      branch the work package started from, default phase-2
//   --list-from <commit> commit to read "Erlaubte Dateien" from, default the commit that added the package file
//   --only-git           run only the gates that read git (sauber, dateien, tests bleiben, rls)
//   --write              also write the section "## Tore" into the package file
// Run it in the worktree of the package. The section goes to stdout, the exit code is 1 when a gate is red.

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  addedSkips,
  deletedTests,
  gateSection,
  migrationWithoutRls,
  onlyPackageLines,
  outsideAllowed,
  parseAllowedFiles,
  parseNameStatus,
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

const git = async (...args: string[]) => {
  const r = await run("git", args);
  if (r.code !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.out.trim()}`);
  return r.out;
};
/** git diff and friends keep the raw bytes, run() trims to the last 64 KiB, so read these through a bigger window. */
const gitBig = async (...args: string[]) => {
  const r = await new Promise<{ code: number | null; out: string }>((done) => {
    const child = spawn("git", args, { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => chunks.push(d));
    child.on("close", (code) => done({ code, out: Buffer.concat(chunks).toString("utf8") }));
  });
  return r;
};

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

const head = (await git("rev-parse", "--short=12", "HEAD")).trim();

// 1 sauber
const status = (await git("status", "--porcelain", "-z")).split("\0").filter(Boolean);
add("sauber", status.length ? ["Offene Änderungen:", ...status] : []);

// 2 dateien
const mergeBase = (await git("merge-base", a.base!, "HEAD")).trim();
const tracked = parseNameStatus((await gitBig("diff", "--name-status", "-z", mergeBase)).out);
const untracked = (await git("ls-files", "--others", "--exclude-standard", "-z")).split("\0").filter(Boolean);
const entries = [...tracked, ...untracked.map((path) => ({ status: "A", path }))];
const changed = entries.map((e) => e.path);

const listCommit = a["list-from"] ?? (await git("log", "--diff-filter=A", "--format=%H", "--", taskPath)).trim().split("\n").filter(Boolean).at(-1);
let allowed: string[] = [];
const files: string[] = [];
if (!listCommit) {
  files.push(`Kein Commit gefunden, der ${taskPath} angelegt hat. Mit --list-from angeben`);
} else {
  allowed = parseAllowedFiles(await git("show", `${listCommit}:${taskPath}`));
  if (!allowed.length) files.push(`Liste der erlaubten Dateien ist leer (gelesen aus ${listCommit.slice(0, 12)})`);
}
if (!changed.length) files.push(`Keine Änderung gegenüber ${a.base}`);
for (const f of outsideAllowed(changed, allowed, taskPath)) files.push(`Außerhalb der Liste: ${f}`);
if (changed.includes("AGENTS.md") && !allowed.includes("AGENTS.md")) {
  const diff = (await gitBig("diff", mergeBase, "--", "AGENTS.md")).out;
  if (!onlyPackageLines(diff)) files.push("AGENTS.md: geändert über Paketzeilen hinaus");
}
add("dateien", files);

// 3 tests bleiben
let testsDiff = (await gitBig("diff", mergeBase, "--", "tests", "e2e")).out;
for (const f of untracked.filter((p) => p.startsWith("tests/") || p.startsWith("e2e/"))) {
  // --no-index exits 1 when the files differ, which they always do against /dev/null
  testsDiff += "\n" + (await gitBig("diff", "--no-index", "--", "/dev/null", f)).out;
}
const tests = [
  ...deletedTests(entries).map((f) => `Testdatei gelöscht: ${f}`),
  ...addedSkips(testsDiff).map((s) => `Neues skip oder only: ${s}`),
];
const delta = testDelta(testsDiff);
if (delta < 0) tests.push(`Weniger Tests als auf ${a.base}: ${delta}`);
add("tests bleiben", tests);

// 4 rls
add("rls", migrationWithoutRls(changed) ? ["Migration geändert, tests/rls.test.ts nicht"] : []);

if (!a["only-git"]) {
  await command("check", "npm", ["run", "check"], 0);
  await command("test", "npm", ["test"], 0);
  await command("build", "npm", ["run", "build"], 0);
  await command("e2e", "npm", ["run", "e2e"], 1, 20 * MIN);
  await command("audit", "npm", ["audit", "--audit-level=high"], 2);
  await command("gitleaks", "gitleaks", ["git", ".", "--no-banner"], 0);
}

const section = gateSection(results, head, status.length > 0);
process.stdout.write(section);
if (a.write) writeFileSync(taskPath, withGateSection(readFileSync(taskPath, "utf8"), section));
process.exit(results.some((r) => r.state === "rot") ? 1 : 0);
