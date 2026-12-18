// Pure parts of scripts/gate.ts (docs/tasks/075-claude-tor-skript.md): parsing git output and diffs, building the report.
// No git, no npm in here, so every rule is tested without a repo.

export interface NameStatus {
  status: string;
  path: string;
}

export interface GateResult {
  name: string;
  state: "bestanden" | "rot" | "zweiter Anlauf";
  /** Output of the gate, only the last five lines are shown. */
  tail: string;
}

/** A test file: lives under tests/ or e2e/, or is named like one. */
export const isTestFile = (p: string) => p.startsWith("tests/") || p.startsWith("e2e/") || /\.(test|spec|e2e)\.[cm]?[jt]sx?$/.test(p);
const TEST_LINE = /^\s*(it|test)(\.each\(.*\))?\(/;
// Every way to switch a test off: skip, only, todo, skipIf, runIf, fails on it, test, describe or suite (also chained,
// like describe.concurrent.skip), and the x prefixed forms. A bare property such as opts.skip is no switch.
const SKIP_LINE = /\b(it|test|describe|suite)(\.\w+)*\.(skip|only|todo|skipIf|runIf|fails)\b|\bx(it|test|describe)\(/;

/** Every backticked path of the section "## Erlaubte Dateien", up to the next "## " heading. */
export function parseAllowedFiles(task: string): string[] {
  const lines = task.split("\n");
  const start = lines.findIndex((l) => l.trim() === "## Erlaubte Dateien");
  if (start < 0) return [];
  const paths: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    for (const m of line.matchAll(/`([^`\s]+)`/g)) paths.push(m[1]);
  }
  return paths;
}

/** Changed files that the list does not allow. A trailing "/" allows everything below. AGENTS.md is judged by onlyPackageLines. */
export function outsideAllowed(changed: string[], allowed: string[], taskPath: string): string[] {
  return changed.filter((f) => {
    if (f === taskPath || f === "AGENTS.md") return false;
    return !allowed.some((a) => (a.endsWith("/") ? f.startsWith(a) : f === a));
  });
}

/** Output of `git diff --name-status -z`. A rename becomes a delete of the old path and an add of the new one, a copy an add. */
export function parseNameStatus(raw: string): NameStatus[] {
  const tokens = raw.split("\0");
  const out: NameStatus[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const status = tokens[i];
    if (!status) continue;
    if (status[0] === "R") {
      out.push({ status: "D", path: tokens[i + 1] }, { status: "A", path: tokens[i + 2] });
      i += 2;
    } else if (status[0] === "C") {
      out.push({ status: "A", path: tokens[i + 2] });
      i += 2;
    } else {
      out.push({ status, path: tokens[i + 1] });
      i += 1;
    }
  }
  return out;
}

export function deletedTests(entries: NameStatus[]): string[] {
  return entries.filter((e) => e.status === "D" && isTestFile(e.path)).map((e) => e.path);
}

/** Path of a "--- " or "+++ " header line: drops the a/ or b/ prefix and the tab git adds after names with spaces. */
function headerPath(line: string): string | null {
  const raw = line.slice(4).replace(/\t.*$/, "");
  if (raw === "/dev/null") return null;
  return raw.replace(/^[ab]\//, "");
}

/** Calls fn for each added or removed content line of a unified diff, with the file it belongs to (read from the
 *  header lines, not from "diff --git", whose two paths are ambiguous when a name contains " b/"). */
function eachChange(diff: string, fn: (file: string, sign: "+" | "-", text: string) => void): void {
  let oldFile: string | null = null;
  let newFile: string | null = null;
  let inHunk = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      oldFile = newFile = null;
      inHunk = false;
    } else if (!inHunk && line.startsWith("--- ")) {
      oldFile = headerPath(line);
    } else if (!inHunk && line.startsWith("+++ ")) {
      newFile = headerPath(line);
    } else if (line.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && (line[0] === "+" || line[0] === "-")) {
      fn(newFile ?? oldFile ?? "", line[0] as "+" | "-", line.slice(1));
    }
  }
}

/** Added lines in test files that switch a test off (skip, only, todo, skipIf, runIf, fails, xit), as "file: line". */
export function addedSkips(diff: string): string[] {
  const out: string[] = [];
  eachChange(diff, (file, sign, text) => {
    if (sign === "+" && isTestFile(file) && SKIP_LINE.test(text)) out.push(`${file}: ${text.trim()}`);
  });
  return out;
}

/** Test declarations added minus removed in test files. */
export function testDelta(diff: string): number {
  let n = 0;
  eachChange(diff, (file, sign, text) => {
    if (isTestFile(file) && TEST_LINE.test(text)) n += sign === "+" ? 1 : -1;
  });
  return n;
}

/** True when a migration changed and the diff adds no test line (it or test) to tests/rls.test.ts. */
export function migrationWithoutRls(changed: string[], diff: string): boolean {
  if (!changed.some((p) => p.startsWith("supabase/migrations/"))) return false;
  let added = false;
  eachChange(diff, (file, sign, text) => {
    if (file === "tests/rls.test.ts" && sign === "+" && TEST_LINE.test(text)) added = true;
  });
  return !added;
}

/** True when AGENTS.md differs only in package lines ("- 078 ...") below "## Pakete": everything up to that heading is equal. */
export function onlyPackageLines(before: string, after: string): boolean {
  const b = before.split("\n");
  const a = after.split("\n");
  const hb = b.indexOf("## Pakete");
  const ha = a.indexOf("## Pakete");
  if (hb < 0 || ha < 0 || hb !== ha) return false;
  if (b.slice(0, hb + 1).join("\n") !== a.slice(0, ha + 1).join("\n")) return false;
  const count = new Map<string, number>();
  for (const l of b.slice(hb + 1)) count.set(l, (count.get(l) ?? 0) - 1);
  for (const l of a.slice(ha + 1)) count.set(l, (count.get(l) ?? 0) + 1);
  return [...count].every(([line, n]) => n === 0 || /^- \d{3} /.test(line));
}

/** Skipped tests of a vitest json report: pending plus todo. Throws when the text is no report. */
export function skippedInReport(json: string): number {
  const r = JSON.parse(json) as { numPendingTests?: unknown; numTodoTests?: unknown };
  if (typeof r.numPendingTests !== "number" || typeof r.numTodoTests !== "number") throw new Error("Kein vitest Bericht");
  return r.numPendingTests + r.numTodoTests;
}

/** The section "## Tore" as markdown: commit, one line per gate, the last five lines under a red one. */
export function gateSection(results: GateResult[], head: string, dirty: boolean): string {
  const lines = ["## Tore", `Geprüft wurde Commit ${head}${dirty ? " mit offenen Änderungen" : ""}.`, ""];
  for (const r of results) {
    lines.push(`- ${r.name}: ${r.state}`);
    if (r.state === "rot") {
      const tail = r.tail.split("\n").filter((l) => l.trim() !== "").slice(-5);
      if (tail.length) lines.push("", "```", ...tail.map((l) => l.replaceAll("```", "'''")), "```", "");
    }
  }
  return lines.join("\n").replace(/\n+$/, "") + "\n";
}

/** Replaces the section "## Tore" of a package file, or inserts it before "## Review" (else at the end). */
export function withGateSection(task: string, section: string): string {
  const lines = task.split("\n");
  const block = section.replace(/\n+$/, "").split("\n").concat("");
  const cut = lines.findIndex((l) => l === "## Tore");
  if (cut >= 0) {
    let end = lines.findIndex((l, i) => i > cut && l.startsWith("## "));
    if (end < 0) end = lines.length;
    return [...lines.slice(0, cut), ...block, ...lines.slice(end)].join("\n");
  }
  const review = lines.findIndex((l) => l === "## Review");
  if (review >= 0) return [...lines.slice(0, review), ...block, ...lines.slice(review)].join("\n");
  return task.replace(/\n*$/, "\n\n") + block.join("\n");
}
