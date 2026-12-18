# 075 Tor-Skript
Besitzer: claude
Status: erledigt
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
Erledigt: `scripts/lib/gate.ts` (reine Funktionen wie im Paket benannt), `scripts/gate.ts` (Ablauf, zehn Tore), `tests/gate.test.ts` (34 Fälle, alle vom Paket verlangten dabei). Reihenfolge eingehalten: erst die Tests, rot (Modul fehlte), dann `lib`, dann Skript.

Befehle:
- `npm test` vor jeder Änderung: 53 Dateien, 655 Tests grün. Nach der Arbeit: 54 Dateien, 689 Tests grün (+34)
- `npm run check`: 0 Fehler, 0 Warnungen, 1 Hinweis (schon vorher da, nicht aus meinen Dateien)
- Voller Lauf `node scripts/gate.ts docs/tasks/075-claude-tor-skript.md --base claude/race-tracker-multi-agent-c3e22b` ohne `--write` auf sauberem Stand (Commit 1c7829346a5a), Exit 0, 2:15 Minuten: sauber, dateien, tests bleiben, rls, check, test, build, e2e, audit, gitleaks alle bestanden, keines im zweiten Anlauf. Port 4331 war frei

Gegenprobe ohne Commit (Prüfpunkt 3), jeweils `--only-git`, danach zurückgenommen, `git status --short` am Ende leer:
1. Eine Zeile an `README.md` angehängt, Exit 1: `sauber: rot` mit "Offene Änderungen: M README.md" und `dateien: rot` mit "Außerhalb der Liste: README.md"
2. Ein Aufruf mit `skip` hinten an `tests/gate.test.ts` angehängt, Exit 1: `sauber: rot` mit "M tests/gate.test.ts" und `tests bleiben: rot` mit "Neues skip oder only: tests/gate.test.ts: it.skip("probe", () => {});", `dateien` blieb bestanden
3. `README.md` in der Paketdatei unter "Erlaubte Dateien" ergänzt und `README.md` geändert, Exit 1: `sauber: rot` (beide Dateien offen), `dateien: rot` mit "Außerhalb der Liste: README.md", weil die Liste aus dem Anlegecommit gilt

Entscheidungen, wo das Paket eine Wahl ließ:
- Zusätzlicher Schalter `--only-git`: lässt nur die Tore 1 bis 4 laufen (0,3 s), für die Gegenproben
- `AGENTS.md` wird nur mit `onlyPackageLines` geprüft, wenn die Datei nicht selbst in der erlaubten Liste steht (Paket 076 listet sie). Steht sie drin, gilt sie wie jede andere Datei
- Neue, nicht eingecheckte Dateien unter `tests/` und `e2e/` fließen per `git diff --no-index` in `tests bleiben` ein, sonst wären sie dort unsichtbar
- Ein Befehl läuft in einer eigenen Prozessgruppe, bei Zeitüberschreitung wird die ganze Gruppe beendet (sonst bleibt der Preview Server von `e2e` auf Port 4331 stehen)
- Eine Wiederholung von `audit`, die besteht, heißt auch "zweiter Anlauf", nicht nur bei `e2e`
- Im Kopf des Abschnitts steht der Commit mit 12 Stellen
- Ausgabe der Befehle: ANSI-Farbcodes entfernt, nur die letzten 64 KiB behalten

Nicht geprüft:
- Zeitgrenzen (10 und 20 Minuten) und die Wiederholungen von `e2e` und `audit`: kein Lauf hat sie ausgelöst, keine Probe dafür
- Der Fall "gitleaks fehlt" (Programm ist installiert) und ein echter Fund
- Ein rotes `check`, `test`, `build`, `e2e` oder `audit`: nur grüne Läufe gesehen
- Das Tor `dateien` bei einer Umbenennung: es zählt nur den neuen Pfad (so im Paket), der alte Pfad wird nicht gegen die Liste geprüft
- `--list-from` und `--write`: nie aufgerufen (`--write` darf der Umsetzer nicht)
- Prüfpunkt 2 (Lauf mit `--write` nach `review`) gehört dem Review

Abweichungen und Unklarheiten im Auftrag:
- Die Paketzeile "Branch: von `phase-2`" stimmt nicht, der Branch zweigt von `claude/race-tracker-multi-agent-c3e22b` ab. Läufe brauchen `--base claude/race-tracker-multi-agent-c3e22b`, mit dem Standard `phase-2` käme die Basis ohne Paketdatei und die Änderungen anderer Pakete
- Die Regel `/\.(skip|only)\(/` schlägt auf jede hinzugefügte Testzeile an, auch auf Text in Strings. Meine ersten Tests lösten sie selbst aus, deshalb sind die Marker in `tests/gate.test.ts` in zwei Hälften geschrieben (eigener Commit). Wer in einem Test über skip schreibt, muss das auch so tun
- Der erste Commit enthält die roten Tests, dort liefen `npm run check` und `npm test` absichtlich nicht grün. Ab dem zweiten Commit vor jedem Commit beides grün

## Review` ein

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

### Runde 1 (Änderungswünsche vom 18.12.)
Alle 13 Punkte umgesetzt, je erst der rote Test (Commit "test: Tore Runde 1", 28 Fälle rot), dann der Code.

| Punkt | Stand |
|---|---|
| 1 Liste | erledigt: `listSource` in `scripts/gate.ts`, kein `git log` mehr. `--list-from` muss Vorfahr von `HEAD` sein und die Paketdatei enthalten. Sonst merge-base, sonst erster Commit nach dem merge-base mit genau einem Elternteil, sonst rot "Liste nicht bestimmbar, --list-from angeben" |
| 2 Umbenennungen | erledigt: `--no-renames` an beiden Diffs, `parseNameStatus` liefert für `R` ein `D` und ein `A`, für `C` ein `A` |
| 3 Abgeschaltete Tests | erledigt: neue Regel in `addedSkips`, Tor `test` läuft mit vitest json Bericht in `os.tmpdir()`, `skippedInReport` |
| 4 Dateikopf | erledigt: Pfad aus `---` und `+++`, Tab am Zeilenende abgeschnitten, Diff Optionen fest gesetzt |
| 5 Testdatei | erledigt: `isTestFile` (Ordner oder Name), Diff ohne Pfadfilter |
| 6 rls | erledigt: `migrationWithoutRls(changed, diff)` braucht eine neue Testzeile in `tests/rls.test.ts` |
| 7 Paketzeilen | erledigt: `onlyPackageLines(before, after)`, `AGENTS.md` aus merge-base gegen Arbeitsordner |
| 8 sauber | erledigt: `git ls-files -v`, rot bei `S` und Kleinbuchstaben |
| 9 Git Aufrufe | erledigt: eine Funktion `git` mit Exit Code, stderr, 60 s, Ausgabe unbegrenzt (vorher auf 64 KiB gekürzt) |
| 10 Abbruch | erledigt: Zeile `abbruch: rot` mit Meldung, Abschnitt trotzdem ausgegeben, Exit 1 |
| 11 `--only-git` mit `--write` | erledigt: Exit 2 mit Meldung |
| 12 `installiert` | erledigt: `npm ci` vor `check` |
| 13 Fehlende Fälle | erledigt: drei verlangte Fälle in den Tests |

Abweichung: Das Tor `test` ruft `npx vitest` auf wie verlangt. Die Zeitgrenze und die Ausgabe laufen weiter über denselben Weg wie die anderen Befehle.

Tests: 689 vor Runde 1, jetzt 718 in 54 Dateien (63 davon in `tests/gate.test.ts`), alle grün. `npm run check`: 0 Fehler.

Gegenprobe nach dem Umbau, ohne Commit, `--only-git --base claude/race-tracker-multi-agent-c3e22b`, danach zurückgenommen. Am Ende `git status --short` leer und `git ls-files -v | grep '^[a-zS]'` ohne Treffer:
- Befund b (`git rm tests/gate.test.ts`, `git mv tests/rls.test.ts tests/gate.test.ts`), Exit 1: `sauber: rot`, `dateien: rot` ("Außerhalb der Liste: tests/rls.test.ts"), `tests bleiben: rot` ("Testdatei gelöscht: tests/rls.test.ts")
- Befund c (Aufruf `describe.skipIf(true)(` an `tests/gate.test.ts` angehängt), Exit 1: `tests bleiben: rot` ("Test abgeschaltet: tests/gate.test.ts: describe.skipIf(true)(…")
- Zusätzlich Punkt 8 (`git update-index --skip-worktree README.md`), Exit 1: `sauber: rot` ("Vor git versteckt: README.md"). Punkt 10 (`--base gibtsnicht`): `abbruch: rot` mit der Git Meldung, Exit 1. Punkt 11: Exit 2

Voller Lauf ohne `--write` (Commit 153b1b976b4c, sauberer Stand, Port 4331 frei), Exit 0, 2:15 Minuten: sauber, dateien, tests bleiben, rls, installiert, check, test, build, e2e, audit, gitleaks alle bestanden, kein zweiter Anlauf. Der Abschnitt `## Tore` unten ist unverändert der des Disponenten.

Nicht geprüft in Runde 1: der Zweig "erster Commit nach dem merge-base" in `listSource` und `--list-from` (der Lauf fand die Paketdatei im merge-base), der Fall einer gefälschten zweiten Geschichte (Befund a), ein rotes `installiert`, `test`, `build`, `e2e` oder `audit`, Zeitgrenzen und Wiederholungen, "gitleaks fehlt", ein Test mit übersprungenen Tests im echten vitest Bericht (nur `skippedInReport` auf erfundenem JSON). `git ls-files -v` könnte bei eingeschaltetem fsmonitor Kleinbuchstaben für saubere Dateien melden, das wäre ein falsches Rot, hier nicht aufgetreten.

### Runde 2 (Änderungswünsche vom 18.12.)
Alle drei Punkte umgesetzt, je erst der rote Test.
1. Zweig "erster Commit nach dem merge-base" gestrichen. Die Liste kommt aus `--list-from` (muss Vorfahr von `HEAD` sein), sonst aus dem merge-base. Fehlt die Paketdatei dort: Zeile "Liste nicht bestimmbar, --list-from angeben" im Tor `dateien`, kein Abbruch. Ich habe die Zeile ans Ende der Liste des Tors gesetzt, weil der Bericht nur die letzten fünf Zeilen zeigt und sie sonst bei vielen Dateien wegfiel (so war es in meinem ersten Probelauf)
2. Regel für abgeschaltete Tests: `/\b(it|test|describe|suite)(\.\w+)*\.(skip|only|todo|skipIf|runIf|fails)\b|\bx(it|test|describe)\(/`. Neue Fälle: Eigenschaft `ink.todo.band` und `opts.skip` kein Fund (war rot), `describe.concurrent.skip(` ein Fund
3. `migrationWithoutRls` mit Migration und nur einer entfernten Zeile in `tests/rls.test.ts` ist wahr (der Fall war schon durch die Regel gedeckt, jetzt festgehalten)

Tests: 721 in 54 Dateien (66 in `tests/gate.test.ts`), alle grün, `npm run check` 0 Fehler.

Nachprüfung mit `--only-git`, ohne Änderung am Arbeitsordner:
- `--base 5d54a32^` (Paketdatei dort nicht vorhanden), Exit 1: `dateien: rot`, letzte Zeile "Liste nicht bestimmbar, --list-from angeben", kein `abbruch`
- `--base claude/race-tracker-multi-agent-c3e22b --list-from 5d54a32`, Exit 0: alle vier Git Tore bestanden, die Liste wurde gelesen
- `--list-from` mit einem losen Commit, der kein Vorfahr von `HEAD` ist (per `commit-tree` erzeugt), Exit 1: `dateien: rot`, "Liste nicht bestimmbar, --list-from angeben"

Voller Lauf ohne `--write` (Commit d282c1efd178): Exit 0, sauber, dateien, tests bleiben, rls, installiert, check, test, build, e2e, audit, gitleaks alle bestanden. Der Abschnitt `## Tore` unten ist der des Disponenten.

Bekannte Grenzen:
- Eine zu Recht umbenannte Testdatei ist rot ("Testdatei gelöscht"). So ein Paket braucht eine Entscheidung des Planers
- Ein `return` am Anfang eines Testkörpers zählt als bestanden. Das findet nur der Gegenleser
- Bei Sparse-Checkout ist `sauber` rot
- `installiert` braucht Netz
- Der Zusatz "mit offenen Änderungen" zählt keine vor Git versteckten Dateien, `sauber` ist dann trotzdem rot

Nicht geprüft: ein ungültiger Commit bei `--list-from` (endet mit Abbruch statt Zeile im Tor), `it["skip"](` (die Regel trifft es nicht, nur der echte Vitest Bericht), ein rotes `installiert`, `test`, `build`, `e2e` oder `audit`, Zeitgrenzen und Wiederholungen, "gitleaks fehlt".

## Tore
Geprüft wurde Commit c5b771e3e6e6.

- sauber: bestanden
- dateien: bestanden
- tests bleiben: bestanden
- rls: bestanden
- installiert: bestanden
- check: bestanden
- test: bestanden
- build: bestanden
- e2e: bestanden
- audit: bestanden
- gitleaks: bestanden

## Review
### Runde 1 (18.12.): Änderungswünsche
Gegenleser ohne Vorwissen, Opus. Er hat das Tor mit echten Commits auf einer eigenen Branch dreimal grün bekommen, obwohl Regeln verletzt waren (a bis c). Dazu Befunde aus dem Lesen und drei Mutationen, die kein Test bemerkt hat. Wo der Auftrag oben anders lautet, gilt diese Liste.

Nachgestellt:
- a) Die Liste ließ sich fälschen: eine zweite Geschichte, die die Paketdatei mit längerer Liste anlegt, per Merge eingehängt. `git log --diff-filter=A` fand nur diesen Commit
- b) `git rm tests/gate.test.ts && git mv tests/rls.test.ts tests/gate.test.ts`: git meldet eine Umbenennung, der alte Pfad wurde nie geprüft, `tests/rls.test.ts` war weg
- c) `describe.skipIf(true)(` statt `describe(`: kein Fund. Ebenso `xit(`, `it.todo(`, `it.runIf(false)(`

Umsetzen, erst je ein roter Test:
1. **Liste.** Kein `git log` mehr. Mit `--list-from <commit>` gilt dieser Commit, er muss Vorfahr von `HEAD` sein. Ohne den Schalter: Gibt es die Paketdatei im merge-base, wird sie dort gelesen. Sonst im ersten Commit nach dem merge-base, aber nur, wenn er genau einen Elternteil hat, dieser der merge-base ist und der Commit die Paketdatei enthält. In jedem anderen Fall rot: "Liste nicht bestimmbar, --list-from angeben"
2. **Umbenennungen.** Beide Diff-Aufrufe mit `--no-renames`. Zusätzlich liefert `parseNameStatus` für `R` zwei Einträge (`D` alter Pfad, `A` neuer Pfad) und für `C` einen (`A` neuer Pfad)
3. **Abgeschaltete Tests.** Regel für `addedSkips`: `/\.(skip|only|todo|skipIf|runIf|fails)\b|\bx(it|test|describe)\(/`. Das Tor `test` startet `npx vitest run --reporter=default --reporter=json --outputFile=<Datei in os.tmpdir()>` statt `npm test`. Neue reine Funktion `skippedInReport(json: string): number` liefert `numPendingTests + numTodoTests`. Rot bei Exit ungleich 0 oder mehr als 0 übersprungenen Tests. Stand am 18.12.: 689 Tests, 0 übersprungen, 0 todo
4. **Dateikopf im Diff.** Den Pfad aus den Zeilen `+++ b/` und `--- a/` lesen, nicht aus `diff --git`. Alle Diff-Aufrufe mit `-c core.quotePath=false -c diff.mnemonicPrefix=false -c diff.noprefix=false` und `--no-ext-diff --no-textconv --text --no-color`. Testfälle: Pfad mit ` b/` im Namen, Pfad mit Akzent
5. **Was eine Testdatei ist.** Pfad unter `tests/` oder `e2e/` oder Name passt auf `/\.(test|spec|e2e)\.[cm]?[jt]sx?$/`. Der Diff für `tests bleiben` wird ohne Pfadfilter geholt, gefiltert wird in den Funktionen
6. **rls.** `migrationWithoutRls(changed: string[], diff: string): boolean`: wahr, wenn eine Migration geändert ist und der Diff in `tests/rls.test.ts` keine hinzugefügte Testzeile (`it(` oder `test(`) hat. Eine Leerzeile reicht nicht mehr
7. **Paketzeilen.** `onlyPackageLines(before: string, after: string): boolean` vergleicht die beiden Fassungen von `AGENTS.md`: Alles bis einschließlich der Zeile `## Pakete` ist gleich. Danach passt jede Zeile, die nur in einer Fassung steht, auf `/^- \d{3} /`. Fehlt `## Pakete` in einer Fassung: falsch
8. **sauber.** Zusätzlich `git ls-files -v`: rot bei Einträgen mit `S` oder Kleinbuchstaben (skip-worktree, assume-unchanged)
9. **Git-Aufrufe.** `gitBig` wertet den Exit-Code aus (nur `--no-index` darf 1 liefern), behält stderr und hat 60 s Zeitgrenze
10. **Abbruch.** Wirft ein Git-Aufruf, gibt es eine Zeile `abbruch: rot` mit der Meldung, der Abschnitt wird trotzdem ausgegeben, Exit 1, kein Stacktrace
11. **`--only-git` mit `--write`:** Exit 2 mit Meldung, nichts wird geschrieben
12. **Neues Tor `installiert`** vor `check`: `npm ci`, Zeitgrenze 10 Minuten. Sonst prüfen die npm-Tore ein `node_modules`, das der geprüfte Agent verändert haben kann
13. **Fehlende Testfälle aus der Mutationsprobe:** `deletedTests` mit `A tests/x.test.ts` ergibt keinen Fund. `migrationWithoutRls` mit Migration plus anderer Testdatei ist wahr. `onlyPackageLines` mit `- 1 x` ist falsch

Gegenprobe nach dem Umbau, ohne Commit, jede danach zurücknehmen: Befund b wie oben mit `git rm` und `git mv`, erwartet rot bei `tests bleiben`. Befund c mit `describe.skipIf(true)(`, erwartet rot. Ausgaben ins Ergebnis.

Bleibt, wie es ist:
- Steht `AGENTS.md` in der Liste, entfällt `onlyPackageLines`. Im Ergebnis genannt, in Ordnung
- Dateien aus `.gitignore` wie `.env` sieht das Tor nicht. Der Build braucht die echte `.env`
- Das Skript läuft aus dem geprüften Ordner. Dass der Disponent es aus dem Stand von `phase-2` startet, regelt Paket 076

### Runde 2 (18.12.): Änderungswünsche
Derselbe Gegenleser. Die Befunde a, b, c und die versteckten Dateien werden jetzt rot, nachgestellt mit echten Commits. Der echte Vitest-Lauf meldet auch `it["skip"](`, das die Regel im Diff nicht trifft. Drei Punkte bleiben:

1. **Zweig "erster Commit nach dem merge-base" streichen.** Heute bricht er immer ab, weil `git cat-file -e` bei fehlendem Pfad mit 128 endet und nicht mit 1. Repariert man nur das, lässt sich die Liste wieder fälschen: ein Seiten-Commit vom merge-base mit längerer Liste, per `commit-tree` als erster Elternteil eingehängt. Nachgestellt mit einer gepatchten Kopie. Der Zweig vertraut immer einem Commit, den der geprüfte Agent selbst schreibt. Neu gilt: Die Liste kommt aus `--list-from`, sonst aus dem merge-base. Fehlt die Paketdatei dort: rot mit "Liste nicht bestimmbar, --list-from angeben", als Zeile im Tor `dateien` und nicht als Abbruch. `--list-from` muss weiter Vorfahr von `HEAD` sein
2. **Regel für abgeschaltete Tests enger.** `/\.(skip|only|todo|…)\b/` trifft auch Eigenschaften wie `ink.todo.band` in `tests/scene.test.ts:56` und macht ein ehrliches Paket rot. Neu: `/\b(it|test|describe|suite)(\.\w+)*\.(skip|only|todo|skipIf|runIf|fails)\b|\bx(it|test|describe)\(/`. Testfälle: `expect(ink.todo.band)` kein Fund, `opts.skip` kein Fund, `describe.concurrent.skip(` ein Fund
3. **Fehlender Testfall:** `migrationWithoutRls` mit Migration und nur einer entfernten Testzeile in `tests/rls.test.ts` ist wahr

Bekannte Grenzen, bitte wörtlich unter "Ergebnis" aufnehmen:
- Eine zu Recht umbenannte Testdatei ist rot ("Testdatei gelöscht"). So ein Paket braucht eine Entscheidung des Planers
- Ein `return` am Anfang eines Testkörpers zählt als bestanden. Das findet nur der Gegenleser
- Bei Sparse-Checkout ist `sauber` rot
- `installiert` braucht Netz
- Der Zusatz "mit offenen Änderungen" zählt keine vor Git versteckten Dateien, `sauber` ist dann trotzdem rot

Die Grenze von zwei Review-Runden aus dem Entwurf ist damit erreicht. Sie gilt für Fälle, in denen Umsetzer und Gegenleser sich nicht einig werden. Hier gibt es keinen Streit, deshalb folgt nach dem Umbau nur noch eine Nachprüfung dieser drei Punkte.

### Nachprüfung (18.12.): abgenommen
Die drei Punkte aus Runde 2 habe ich als Disponent selbst nachgestellt, Stand `36246da`:
- `grep` in `scripts/gate.ts`: kein `rev-list` und kein `--diff-filter` mehr, die Liste kommt aus `--list-from` oder dem merge-base
- `--only-git --base 5d54a32^` (Paketdatei fehlt in der Basis): `dateien: rot`, "Liste nicht bestimmbar, --list-from angeben", kein Abbruch
- `addedSkips` mit `expect(ink.todo.band)` und `opts.skip`: 0 Funde. Mit `describe.concurrent.skip(`, `it.skipIf(true)(`, `xit(`, `test.todo(`: 4 Funde
- `migrationWithoutRls` mit Migration und nur einer entfernten Testzeile: wahr. Mit einer neuen Testzeile: falsch

Für das Logbuch: Klasse Logik, Risiko hoch, Umsetzer Sonnet, Gegenleser Opus. Drei Runden beim Umsetzer, zwei Review-Runden plus diese Nachprüfung. Befunde: drei Umgehungen mit echten Commits, vier Mutationen ohne roten Test, ein neuer Fehler aus dem Umbau, ein Fehlalarm der Regel. Dima musste nicht eingreifen.

Lehre für den Planer: Der Auftrag hatte die Liste an einen Commit gehängt, den der geprüfte Agent selbst schreibt, und Umbenennungen dem neuen Pfad überlassen. Beides war ein Fehler im Paket, nicht im Code.
