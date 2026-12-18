# 075 Tor-Skript
Besitzer: claude
Status: in Arbeit
Branch: claude/075-tor-skript (von `phase-2`)
Roadmap: keine Zeile, Arbeitsweise (`docs/decisions/2026-12-18-agentensystem.md`, Abschnitt "Tore")

## Worum es geht
Heute startet jeder Agent `npm test`, `npm run check` und `npm run e2e` selbst und schreibt das Ergebnis von Hand ins Paket. Ob er nur die erlaubten Dateien angefasst hat, prüft erst das Review. Ein Skript soll beides übernehmen und mit einem Exit-Code antworten. Das ist die Voraussetzung dafür, dass ein Paket ohne Dima bis `review` läuft.

Das Skript prüft den Agenten, der das Paket gebaut hat. Es darf sich deshalb auf nichts verlassen, was dieser Agent nach dem Start noch ändern kann: weder auf die Dateiliste im aktuellen Stand noch auf einen sauberen Arbeitsordner.

Lies vorher:
- `docs/decisions/2026-12-18-agentensystem.md`, Abschnitte "Tore" und "Fehler"
- `scripts/lib/replay-telemetry.ts` und `tests/replay-telemetry.test.ts`: so sind reine Funktionen für ein Skript hier geschnitten und getestet
- `.gitlab-ci.yml`: Befehle für Audit und gitleaks

## Auftrag
Zwei Dateien: reine Funktionen in `scripts/lib/gate.ts`, der Ablauf mit `git` und `npm` in `scripts/gate.ts`. Kommentare im Code auf Englisch wie im Rest von `scripts/`.

Aufruf im Worktree des Pakets: `node scripts/gate.ts <paketdatei> [--base phase-2] [--list-from <commit>] [--write]`.

Geprüft wird der Arbeitsordner samt neuer, noch nicht eingecheckter Dateien gegen die gemeinsame Basis `git merge-base <base> HEAD`. So fällt auch auf, was nicht committet ist.

Die Liste der erlaubten Dateien kommt nicht aus dem aktuellen Stand der Paketdatei. Sie wird aus dem Commit gelesen, der die Paketdatei angelegt hat (`git log --diff-filter=A --format=%H -- <paketdatei>`, ältester Treffer). Hat der Planer die Liste später erweitert, nennt der Aufrufer diesen Commit mit `--list-from`.

### Reine Funktionen (`scripts/lib/gate.ts`)
- `parseAllowedFiles(task: string): string[]`: alle Pfade in Backticks aus dem Abschnitt `## Erlaubte Dateien` bis zur nächsten Überschrift `## `. Fehlt der Abschnitt oder steht kein Pfad drin: leere Liste
- `outsideAllowed(changed: string[], allowed: string[], taskPath: string): string[]`: geänderte Dateien, die nicht in der Liste stehen. Ein Eintrag mit `/` am Ende erlaubt alles darunter. Die Paketdatei selbst ist immer erlaubt. `AGENTS.md` wird hier nicht bewertet, dafür gibt es `onlyPackageLines`
- `parseNameStatus(raw: string): { status: string; path: string }[]`: Ausgabe von `git diff --name-status -z`. Bei Umbenennung zählt der neue Pfad
- `deletedTests(entries): string[]`: Einträge mit Status `D` unter `tests/` oder `e2e/`
- `addedSkips(diff: string): string[]`: hinzugefügte Zeilen unter `tests/` oder `e2e/`, die auf `/\.(skip|only)\(/` passen, als `datei: zeile`
- `testDelta(diff: string): number`: hinzugefügte minus entfernte Zeilen unter `tests/` oder `e2e/`, die auf `/^\s*(it|test)(\.each\(.*\))?\(/` passen
- `migrationWithoutRls(changed: string[]): boolean`: wahr, wenn ein Pfad mit `supabase/migrations/` beginnt und `tests/rls.test.ts` fehlt
- `onlyPackageLines(diff: string): boolean`: wahr, wenn im Diff von `AGENTS.md` jede hinzugefügte oder entfernte Zeile eine Paketzeile ist (`/^- \d{3} /`). So darf der Planer ein neues Paket unter `## Pakete` eintragen, ohne dass `AGENTS.md` in der Liste steht
- `gateSection(results: GateResult[], head: string, dirty: boolean): string`: der Abschnitt `## Tore` als Markdown. Erste Zeile nennt den geprüften Commit, bei `dirty` mit dem Zusatz "mit offenen Änderungen". `GateResult` ist `{ name: string; state: "bestanden" | "rot" | "zweiter Anlauf"; tail: string }`. Pro Tor eine Zeile, bei `rot` darunter die letzten fünf Zeilen der Ausgabe als Codeblock
- `withGateSection(task: string, section: string): string`: ersetzt einen vorhandenen Abschnitt `## Tore`, sonst fügt es ihn vor `## Review` ein

### Ablauf (`scripts/gate.ts`)
Reihenfolge, billige Tore zuerst. Ein rotes Tor hält die späteren nicht an, damit der Bericht vollständig ist.
1. `sauber`: `git status --porcelain -z` ist leer. Sonst rot mit der Liste
2. `dateien`: `git diff --name-status -z <merge-base>` plus `git ls-files --others --exclude-standard -z`. Rot bei leerer Liste der erlaubten Dateien, bei keiner Änderung gegenüber der Basis, bei jeder Datei außerhalb der Liste und wenn `AGENTS.md` geändert ist und `onlyPackageLines` falsch liefert. `package.json` und `package-lock.json` sind damit abgedeckt
3. `tests bleiben`: `deletedTests`, `addedSkips`, `testDelta < 0` aus `git diff <merge-base> -- tests e2e`
4. `rls`: `migrationWithoutRls`
5. `check`: `npm run check`
6. `test`: `npm test`
7. `build`: `npm run build`
8. `e2e`: `npm run e2e`. Bei rot einmal wiederholen, besteht es dann: `zweiter Anlauf`
9. `audit`: `npm audit --audit-level=high`. Bei rot bis zu zweimal wiederholen
10. `gitleaks`: `gitleaks git . --no-banner`. Fehlt das Programm: rot mit "gitleaks fehlt"

Zeitgrenze pro Befehl 10 Minuten, `e2e` 20 Minuten. Überschreitung ist rot mit "Zeit überschritten". Ausgabe: der Abschnitt auf stdout, mit `--write` zusätzlich in die Paketdatei. Exit-Code 1, sobald ein Tor rot ist.

Wer das Skript startet: Der Umsetzer darf es ohne `--write` für sich laufen lassen. Der Lauf, der zählt, kommt nach Status `review` vom Disponenten mit `--write`. Er committet den Abschnitt.

## Erlaubte Dateien
- `scripts/gate.ts`
- `scripts/lib/gate.ts`
- `tests/gate.test.ts`
- `docs/tasks/075-claude-tor-skript.md`

## Prüfpunkt
1. Erst rote Tests in `tests/gate.test.ts`, dann der Code. Mindestens diese Fälle:
   - `parseAllowedFiles`: Liste mit "(neu)" hinter dem Pfad, Pfad im Fließtext mit Komma getrennt (Stil von Paket 074), Abschnitt fehlt
   - `outsideAllowed`: Datei außerhalb, Ordner-Eintrag `docs/decisions/2026-12-18-x/`, Paketdatei ohne Eintrag erlaubt
   - `parseNameStatus`: Pfad mit Leerzeichen und Akzent (`Zurich Marató Barcelona1792749708470.gpx`), Umbenennung `R100`
   - `addedSkips`: `it.skip(` hinzugefügt ist ein Fund, `it.skip(` entfernt ist keiner, derselbe Text in `src/` ist keiner
   - `testDelta`: ein Test umbenannt ergibt 0, einer entfernt ergibt −1, `it.each([...])(` zählt
   - `migrationWithoutRls`: Migration allein wahr, mit `tests/rls.test.ts` falsch
   - `onlyPackageLines`: neue Zeile `- 078 …` wahr, geänderte Zeile unter "Grenzen" falsch
   - `gateSection`: nennt den Commit, bei `dirty` den Zusatz
   - `withGateSection`: zweimal anwenden ergibt genau einen Abschnitt `## Tore`
2. Echter Lauf auf dem eigenen Branch durch das Review, nicht durch den Umsetzer: `node scripts/gate.ts docs/tasks/075-claude-tor-skript.md --write`, alle Tore bestanden, Abschnitt steht im Paket. Ausgangslage am 18.12. auf `phase-2`: gitleaks läuft im Worktree (294 Commits in 1,5 s, kein Fund), `npm audit --audit-level=high` meldet 4 Funde der Stufe moderate und keinen ab high
3. Gegenprobe ohne Commit: eine Zeile in `README.md` ändern, `sauber` und `dateien` werden rot und nennen die Datei. Zurücknehmen. In `tests/gate.test.ts` ein `it.skip(` setzen, `tests bleiben` wird rot. Zurücknehmen. In der Paketdatei `README.md` unter "Erlaubte Dateien" ergänzen und `README.md` ändern: `dateien` bleibt rot, weil die Liste aus dem ersten Commit gilt. Zurücknehmen, `git status --short` ist leer. Die drei Ausgaben ins Ergebnis
4. `npm run check` 0 Fehler

## Nicht Teil des Pakets
Sperre gegen zwei Läufe gleichzeitig (kommt mit parallelen Paketen), das Tor für Haken in `docs/ROADMAP.md` (kommt, wenn der Integrator merged), semgrep (lokal nicht installiert, bleibt in der CI), ein Eintrag in `package.json`, Änderungen an `.gitlab-ci.yml`.

## Annahmen
- `testDelta` zählt Zeilen im Diff und nicht die Tests eines echten Laufs auf `phase-2`. Das braucht keinen zweiten Checkout. Anderer Weg: `vitest --reporter=json` auf beiden Ständen vergleichen, genauer, aber doppelte Laufzeit
- Ein fehlendes gitleaks ist rot und nicht "nicht geprüft", weil die CI es verlangt

## Rückfragen

## Ergebnis

## Review
