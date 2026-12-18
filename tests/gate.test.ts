// Gate script (docs/tasks/075-claude-tor-skript.md): the pure functions behind scripts/gate.ts.
import { describe, expect, it } from "vitest";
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
} from "../scripts/lib/gate";

const TASK = "docs/tasks/075-claude-tor-skript.md";

describe("parseAllowedFiles", () => {
  it("reads a bullet list and ignores a note like (neu) behind the path", () => {
    const task = [
      "## Auftrag",
      "Nutze `npm test`.",
      "",
      "## Erlaubte Dateien",
      "- `scripts/gate.ts` (neu)",
      "- `tests/gate.test.ts`",
      "",
      "## Prüfpunkt",
      "- `src/nicht-hier.ts`",
    ].join("\n");
    expect(parseAllowedFiles(task)).toEqual(["scripts/gate.ts", "tests/gate.test.ts"]);
  });

  it("reads paths in running text separated by commas (style of package 074)", () => {
    const task = [
      "## Erlaubte Dateien",
      "`docs/tasks/074-claude-quellenwahl.md` (neu), `src/lib/live/telemetry.ts`, `docs/ROADMAP.md`, `AGENTS.md`",
      "",
      "## Warum nicht",
      "`src/anderes.ts`",
    ].join("\n");
    expect(parseAllowedFiles(task)).toEqual([
      "docs/tasks/074-claude-quellenwahl.md",
      "src/lib/live/telemetry.ts",
      "docs/ROADMAP.md",
      "AGENTS.md",
    ]);
  });

  it("returns an empty list when the section is missing or holds no path", () => {
    expect(parseAllowedFiles("## Auftrag\n`a.ts`\n")).toEqual([]);
    expect(parseAllowedFiles("## Erlaubte Dateien\nnichts\n\n## Prüfpunkt\n")).toEqual([]);
  });

  it("runs to the end of the file when no heading follows", () => {
    expect(parseAllowedFiles("## Erlaubte Dateien\n- `a.ts`")).toEqual(["a.ts"]);
  });
});

describe("outsideAllowed", () => {
  const allowed = ["scripts/gate.ts", "docs/decisions/2026-12-18-x/"];

  it("lists files that are not in the list", () => {
    expect(outsideAllowed(["scripts/gate.ts", "README.md", "src/lib/a.ts"], allowed, TASK)).toEqual([
      "README.md",
      "src/lib/a.ts",
    ]);
  });

  it("lets a folder entry allow everything below it, and only below it", () => {
    expect(outsideAllowed(["docs/decisions/2026-12-18-x/bild.png", "docs/decisions/2026-12-18-xy/a.md"], allowed, TASK)).toEqual([
      "docs/decisions/2026-12-18-xy/a.md",
    ]);
  });

  it("always allows the package file itself", () => {
    expect(outsideAllowed([TASK], [], TASK)).toEqual([]);
  });

  it("does not judge AGENTS.md", () => {
    expect(outsideAllowed(["AGENTS.md"], allowed, TASK)).toEqual([]);
  });
});

describe("parseNameStatus", () => {
  it("keeps a path with spaces and an accent whole", () => {
    const raw = "A\0Zurich Marató Barcelona1792749708470.gpx\0M\0src/a.ts\0";
    expect(parseNameStatus(raw)).toEqual([
      { status: "A", path: "Zurich Marató Barcelona1792749708470.gpx" },
      { status: "M", path: "src/a.ts" },
    ]);
  });

  it("turns a rename into a delete of the old path and an add of the new one", () => {
    const raw = "R100\0tests/old name.test.ts\0tests/new name.test.ts\0D\0tests/b.test.ts\0";
    expect(parseNameStatus(raw)).toEqual([
      { status: "D", path: "tests/old name.test.ts" },
      { status: "A", path: "tests/new name.test.ts" },
      { status: "D", path: "tests/b.test.ts" },
    ]);
  });

  it("turns a copy into an add of the new path only", () => {
    expect(parseNameStatus("C75\0a.ts\0b.ts\0")).toEqual([{ status: "A", path: "b.ts" }]);
  });

  it("returns nothing for empty output", () => {
    expect(parseNameStatus("")).toEqual([]);
  });
});

describe("deletedTests", () => {
  it("lists deleted files under tests/ and e2e/ only", () => {
    const entries = [
      { status: "D", path: "tests/a.test.ts" },
      { status: "D", path: "e2e/b.spec.ts" },
      { status: "D", path: "src/c.ts" },
      { status: "M", path: "tests/d.test.ts" },
    ];
    expect(deletedTests(entries)).toEqual(["tests/a.test.ts", "e2e/b.spec.ts"]);
  });

  it("finds nothing for an added test file", () => {
    expect(deletedTests([{ status: "A", path: "tests/x.test.ts" }])).toEqual([]);
  });

  it("counts a deleted test file by its name even outside tests/", () => {
    expect(deletedTests([{ status: "D", path: "src/lib/a.test.ts" }])).toEqual(["src/lib/a.test.ts"]);
  });
});

const diffOf = (file: string, body: string[]) =>
  [`diff --git a/${file} b/${file}`, "index 111..222 100644", `--- a/${file}`, `+++ b/${file}`, "@@ -1,3 +1,3 @@", ...body].join("\n");

// The markers are spelled in pieces: the gate flags a literal skip, only, todo or x prefixed call in any added test line,
// even inside a string.
const dot = (obj: string, m: string) => `${obj}.${m}`;
const SKIP = `${dot("it", "sk" + "ip")}(`;
const ONLY = `${dot("describe", "on" + "ly")}(`;
const ONLY2 = `${dot("test", "on" + "ly")}(`;

describe("addedSkips", () => {
  it("reports an added skip call with file and line", () => {
    const diff = diffOf("tests/a.test.ts", [`+  ${SKIP}"x", () => {});`]);
    expect(addedSkips(diff)).toEqual([`tests/a.test.ts: ${SKIP}"x", () => {});`]);
  });

  it("finds an only call on describe and on test too", () => {
    const diff = diffOf("e2e/a.spec.ts", [`+${ONLY}'a', () => {});`, `+${ONLY2}'b', () => {});`]);
    expect(addedSkips(diff)).toHaveLength(2);
  });

  it.each([
    ["skipIf", "describe.sk" + "ipIf(true)("],
    ["runIf", "it.ru" + "nIf(false)("],
    ["todo", "it.to" + "do("],
    ["fails", "it.fa" + "ils("],
    ["x prefix", "x" + "it("],
    ["x describe", "x" + "describe("],
    ["chained", "describe.concurrent.sk" + "ip("],
  ])("finds a switched off test: %s", (_name, call) => {
    expect(addedSkips(diffOf("tests/a.test.ts", [`+${call}"x", () => {});`]))).toHaveLength(1);
  });

  it("ignores properties that only look like a switch", () => {
    const diff = diffOf("tests/a.test.ts", ["+  expect(ink.to" + "do.band).toBe(1);", "+  const x = opts.sk" + "ip;"]);
    expect(addedSkips(diff)).toEqual([]);
  });

  it("ignores a removed skip call", () => {
    const diff = diffOf("tests/a.test.ts", [`-  ${SKIP}"x", () => {});`]);
    expect(addedSkips(diff)).toEqual([]);
  });

  it("ignores the same text outside tests", () => {
    const diff = diffOf("src/a.ts", [`+  ${SKIP}"x", () => {});`]);
    expect(addedSkips(diff)).toEqual([]);
  });

  it("finds a skip in a test file outside tests/ by its name", () => {
    const diff = diffOf("src/lib/a.test.ts", [`+  ${SKIP}"x", () => {});`]);
    expect(addedSkips(diff)).toHaveLength(1);
  });

  it("takes the file from the header lines, also with b/ and an accent in the name", () => {
    const file = "tests/Marató b/x.test.ts";
    const diff = [`diff --git a/${file} b/${file}`, `--- a/${file}\t`, `+++ b/${file}\t`, "@@ -1 +1 @@", `+${SKIP}"x", () => {});`].join("\n");
    expect(addedSkips(diff)).toEqual([`${file}: ${SKIP}"x", () => {});`]);
  });

  it("reads the file of a new untracked file diffed against /dev/null", () => {
    const diff = ["diff --git a/tests/n.test.ts b/tests/n.test.ts", "new file mode 100644", "--- /dev/null", "+++ b/tests/n.test.ts", "@@ -0,0 +1 @@", `+${SKIP}"x", () => {});`].join("\n");
    expect(addedSkips(diff)).toEqual([`tests/n.test.ts: ${SKIP}"x", () => {});`]);
  });
});

describe("isTestFile", () => {
  it.each(["tests/a.ts", "e2e/a.e2e.ts", "src/lib/a.test.ts", "src/a.spec.mts", "x/b.e2e.jsx"])("%s is a test file", (p) => {
    expect(isTestFile(p)).toBe(true);
  });
  it.each(["src/a.ts", "scripts/gate.ts", "docs/tests.md", "src/latest.ts"])("%s is not", (p) => {
    expect(isTestFile(p)).toBe(false);
  });
});

describe("skippedInReport", () => {
  it("adds pending and todo tests of a vitest json report", () => {
    expect(skippedInReport(JSON.stringify({ numPendingTests: 2, numTodoTests: 1, numPassedTests: 9 }))).toBe(3);
  });
  it("is 0 for a clean report", () => {
    expect(skippedInReport(JSON.stringify({ numPendingTests: 0, numTodoTests: 0 }))).toBe(0);
  });
  it("throws on output that is no report", () => {
    expect(() => skippedInReport("nope")).toThrow();
    expect(() => skippedInReport("{}")).toThrow();
  });
});

describe("testDelta", () => {
  it("is 0 when a test is renamed", () => {
    const diff = diffOf("tests/a.test.ts", ['-  it("alt", () => {', '+  it("neu", () => {']);
    expect(testDelta(diff)).toBe(0);
  });

  it("is -1 when a test is removed", () => {
    const diff = diffOf("tests/a.test.ts", ['-  it("alt", () => {', "-    expect(1).toBe(1);", "-  });"]);
    expect(testDelta(diff)).toBe(-1);
  });

  it("counts it.each([...])( and test( as tests", () => {
    const diff = diffOf("tests/a.test.ts", ['+  it.each([1, 2])("n %s", (n) => {', '+test("b", () => {']);
    expect(testDelta(diff)).toBe(2);
  });

  it("counts a test file outside tests/ by its name", () => {
    expect(testDelta(diffOf("src/lib/a.test.ts", ['+it("a", () => {});']))).toBe(1);
  });

  it("counts a deleted file's tests and leaves other directories alone", () => {
    const gone = ["diff --git a/tests/b.test.ts b/tests/b.test.ts", "deleted file mode 100644", "--- a/tests/b.test.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@", '-it("a", () => {});', '-it("b", () => {});'].join("\n");
    const other = diffOf("src/a.ts", ['+it("x", () => {});']);
    expect(testDelta(`${gone}\n${other}`)).toBe(-2);
  });
});

const rlsDiff = (lines: string[]) => diffOf("tests/rls.test.ts", lines);

describe("migrationWithoutRls", () => {
  const mig = ["supabase/migrations/0001_a.sql"];

  it("is true for a migration alone", () => {
    expect(migrationWithoutRls(mig, "")).toBe(true);
  });

  it("is false when tests/rls.test.ts gains a test", () => {
    expect(migrationWithoutRls([...mig, "tests/rls.test.ts"], rlsDiff(['+  it("neue Regel", async () => {']))).toBe(false);
  });

  it("is true when tests/rls.test.ts only gains a blank line", () => {
    expect(migrationWithoutRls([...mig, "tests/rls.test.ts"], rlsDiff(["+"]))).toBe(true);
  });

  it("is true when a different test file changes", () => {
    expect(migrationWithoutRls([...mig, "tests/a.test.ts"], diffOf("tests/a.test.ts", ['+it("x", () => {});']))).toBe(true);
  });

  it("is true when tests/rls.test.ts only loses a test line", () => {
    expect(migrationWithoutRls([...mig, "tests/rls.test.ts"], rlsDiff(['-  it("alt", async () => {']))).toBe(true);
  });

  it("is false without a migration", () => {
    expect(migrationWithoutRls(["src/a.ts"], "")).toBe(false);
  });
});

describe("onlyPackageLines", () => {
  const before = ["# Regeln", "- Kein Push.", "", "## Pakete", "- 077 Probelauf: claude, offen", ""].join("\n");
  const after = (mid: string[]) => ["# Regeln", "- Kein Push.", "", "## Pakete", ...mid, ""].join("\n");

  it("is true when a new package line is added", () => {
    expect(onlyPackageLines(before, after(["- 077 Probelauf: claude, offen", "- 078 Neu: claude, offen"]))).toBe(true);
  });

  it("is true when a package line changes its status", () => {
    expect(onlyPackageLines(before, after(["- 077 Probelauf: claude, erledigt"]))).toBe(true);
  });

  it("is false when a rule above Pakete changes", () => {
    expect(onlyPackageLines(before, before.replace("- Kein Push.", "- Push ist erlaubt."))).toBe(false);
  });

  it("is false when a non package line is added below Pakete", () => {
    expect(onlyPackageLines(before, after(["- 077 Probelauf: claude, offen", "Neue Regel."]))).toBe(false);
  });

  it("is false for a line without a three digit number", () => {
    expect(onlyPackageLines(before, after(["- 077 Probelauf: claude, offen", "- 1 x"]))).toBe(false);
  });

  it("is false when the heading Pakete is missing in either version", () => {
    expect(onlyPackageLines(before, "# Regeln\n")).toBe(false);
    expect(onlyPackageLines("# Regeln\n", before)).toBe(false);
  });
});

describe("gateSection", () => {
  const results: GateResult[] = [
    { name: "sauber", state: "bestanden", tail: "" },
    { name: "test", state: "rot", tail: "a\nb\nc\nd\ne\nf\ng\n" },
    { name: "e2e", state: "zweiter Anlauf", tail: "" },
  ];

  it("names the commit and one line per gate", () => {
    const s = gateSection(results, "abc123def456", false);
    expect(s.startsWith("## Tore\n")).toBe(true);
    expect(s).toContain("abc123def456");
    expect(s).not.toContain("offenen Änderungen");
    expect(s).toContain("- sauber: bestanden");
    expect(s).toContain("- e2e: zweiter Anlauf");
  });

  it("adds the note for a dirty tree", () => {
    expect(gateSection(results, "abc123def456", true)).toContain("mit offenen Änderungen");
  });

  it("shows only the last five lines of a red gate in a code block", () => {
    const s = gateSection(results, "abc123def456", false);
    expect(s).toContain("- test: rot");
    expect(s).toContain("```\nc\nd\ne\nf\ng\n```");
    expect(s).not.toContain("\nb\n");
  });

  it("shows no code block for a passed gate", () => {
    const s = gateSection([{ name: "sauber", state: "bestanden", tail: "viel Ausgabe" }], "abc", false);
    expect(s).not.toContain("```");
  });
});

describe("withGateSection", () => {
  const task = "# 075 Titel\n\n## Ergebnis\nx\n\n## Review\nnoch nichts\n";
  const a = "## Tore\nGeprüft: eins\n";
  const b = "## Tore\nGeprüft: zwei\n";

  it("inserts the section before Review", () => {
    const out = withGateSection(task, a);
    expect(out.indexOf("## Tore")).toBeGreaterThan(out.indexOf("## Ergebnis"));
    expect(out.indexOf("## Tore")).toBeLessThan(out.indexOf("## Review"));
  });

  it("applied twice leaves exactly one section, the newer one", () => {
    const out = withGateSection(withGateSection(task, a), b);
    expect(out.match(/^## Tore$/gm)).toHaveLength(1);
    expect(out).toContain("zwei");
    expect(out).not.toContain("eins");
    expect(out).toContain("## Review\nnoch nichts");
  });

  it("appends the section when there is no Review heading", () => {
    expect(withGateSection("# T\n\n## Ergebnis\nx\n", a)).toMatch(/## Tore\nGeprüft: eins\n$/);
  });
});
