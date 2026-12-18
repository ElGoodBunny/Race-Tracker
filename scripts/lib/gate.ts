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

const isTestPath = (p: string) => p.startsWith("tests/") || p.startsWith("e2e/");
const TEST_LINE = /^\s*(it|test)(\.each\(.*\))?\(/;
const SKIP_LINE = /\.(skip|only)\(/;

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

/** Output of `git diff --name-status -z`. A rename (R, C) carries two paths, the new one counts. */
export function parseNameStatus(raw: string): NameStatus[] {
  const tokens = raw.split("\0");
  const out: NameStatus[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const status = tokens[i];
    if (!status) continue;
    if (status[0] === "R" || status[0] === "C") {
      out.push({ status, path: tokens[i + 2] });
      i += 2;
    } else {
      out.push({ status, path: tokens[i + 1] });
      i += 1;
    }
  }
  return out;
}

export function deletedTests(entries: NameStatus[]): string[] {
  return entries.filter((e) => e.status === "D" && isTestPath(e.path)).map((e) => e.path);
}

/** Calls fn for each added or removed content line of a unified diff, with the file it belongs to. */
function eachChange(diff: string, fn: (file: string, sign: "+" | "-", text: string) => void): void {
  let file = "";
  let inHunk = false;
  for (const line of diff.split("\n")) {
    const header = /^diff --git a\/.+ b\/(.+)$/.exec(line);
    if (header) {
      file = header[1];
      inHunk = false;
    } else if (line.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && (line[0] === "+" || line[0] === "-")) {
      fn(file, line[0] as "+" | "-", line.slice(1));
    }
  }
}

/** Added `.skip(` and `.only(` lines under tests/ and e2e/, as "file: line". */
export function addedSkips(diff: string): string[] {
  const out: string[] = [];
  eachChange(diff, (file, sign, text) => {
    if (sign === "+" && isTestPath(file) && SKIP_LINE.test(text)) out.push(`${file}: ${text.trim()}`);
  });
  return out;
}

/** Test declarations added minus removed under tests/ and e2e/. */
export function testDelta(diff: string): number {
  let n = 0;
  eachChange(diff, (file, sign, text) => {
    if (isTestPath(file) && TEST_LINE.test(text)) n += sign === "+" ? 1 : -1;
  });
  return n;
}

export function migrationWithoutRls(changed: string[]): boolean {
  return changed.some((p) => p.startsWith("supabase/migrations/")) && !changed.includes("tests/rls.test.ts");
}

/** True when every added or removed line of the AGENTS.md diff is a package line ("- 078 ..."). */
export function onlyPackageLines(diff: string): boolean {
  let ok = true;
  eachChange(diff, (_file, _sign, text) => {
    if (!/^- \d{3} /.test(text)) ok = false;
  });
  return ok;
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
