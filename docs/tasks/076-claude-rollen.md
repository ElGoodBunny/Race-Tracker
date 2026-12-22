# 076 Rollen und Vorlage
Besitzer: claude
Status: erledigt
Branch: claude/076-rollen (von `phase-2`, nach dem Merge von 075)
Roadmap: keine Zeile, Arbeitsweise (`docs/decisions/2026-12-18-agentensystem.md`, Abschnitte "Die Rollen", "Übergabe", "Was nie automatisch läuft")

## Worum es geht
Der Entwurf beschreibt sieben Rollen. Damit eine Sitzung sie als Subagenten starten kann, braucht jede einen eigenen Auftragstext, den der Subagent als Einziges neben dem Paket bekommt. Dazu kommen zwei neue Abschnitte in der Paketvorlage sowie die zwei Dateien, über die das System mit Dima spricht.

Dieses Paket ändert Regeldateien. Risiko hoch: Der Gegenleser prüft jede Zeile gegen `AGENTS.md`, bevor gemerged wird.

Lies vorher:
- `docs/decisions/2026-12-18-agentensystem.md` ganz
- `AGENTS.md` und `GEMINI.md`
- `docs/tasks/075-claude-tor-skript.md`: Aufruf und Ausgabe des Tor-Skripts

## Auftrag
1. Ordner `docs/agents/` mit einer Datei pro Rolle: `disponent.md`, `planer.md`, `umsetzer.md`, `sichtpruefer.md`, `gegenleser.md`, `integrator.md`, `auswerter.md`. Jede Datei hat dieselben Überschriften in dieser Reihenfolge: `## Modell`, `## Du bekommst`, `## Du entscheidest`, `## Ablauf`, `## Du gibst weiter`, `## Du darfst nicht`, `## Wann du aufhörst`. Inhalt aus dem Entwurf, in du-Form, ohne Verweis auf den Entwurf: Der Subagent liest nur seine Datei, `AGENTS.md`, `CLAUDE.md` und das Paket
2. Feste Werte, die in den Dateien stehen müssen:
   - Disponent: keine Pakete außerhalb von `docs/ROADMAP.md` und `docs/VISION.md`, vor jedem neuen Paket im Code prüfen, ob der Punkt erledigt ist. Keine Obergrenze pro Lauf (Dima, 18.12.): Der Lauf endet, wenn alles Übrige blockiert ist. Nach Status `review` startet er das Tor-Skript aus dem Hauptordner (Stand `phase-2`) mit dem Worktree des Pakets als Arbeitsordner: `node "<Hauptordner>/scripts/gate.ts" <paketdatei> --write`. Die Liste der erlaubten Dateien liest das Skript aus dem Stand auf `phase-2`, dorthin kommt die Paketdatei vor dem Bau (Review, Runde 1, Entscheidung A). Den Abschnitt committet er. Die Tore laufen nie zweimal gleichzeitig (Port 4331). Ausnahme: Ändert ein Paket das Tor-Skript selbst, läuft die Fassung des Pakets und zwei Gegenleser prüfen. Am Ende jedes Laufs genau eine Mitteilung auf Dimas Handy
   - Planer: trägt das neue Paket unter `## Pakete` in `AGENTS.md` ein, sonst ändert er dort nichts
   - Planer: jeder Pfad unter "Erlaubte Dateien" einzeln in Backticks, jeder Prüfpunkt ein Befehl oder ein Messwert
   - Umsetzer: `npm ci` und `npm test` grün vor der ersten Änderung, roter Test zuerst, am Ende `node scripts/gate.ts <paketdatei>` ohne `--write` zur eigenen Kontrolle (`--only-git` für die schnellen Tore), höchstens drei Runden. Den Abschnitt `## Tore` schreibt er nie selbst. Schreibt er in einem Test über das Abschalten von Tests, zerlegt er Wörter wie skip im Testtext, sonst schlägt das Tor `tests bleiben` an
   - Sichtprüfer: 1280 × 900 und 390 × 844, hell und dunkel, JPEG mit Qualität 80 und höchstens 1200 px Breite, Konsole wörtlich
   - Gegenleser: bekommt `git diff phase-2...<branch>` und das Paket ohne `## Ergebnis`, macht die Mutationsprobe, höchstens zwei Runden
   - Integrator (Dima, 18.12.: "claude darf auch in mein github account mergen"): nur bei Urteil abgenommen und grünen Toren, immer ein Paket nach dem anderen. Hat sich `phase-2` bewegt, holt er es in den Branch und der Disponent lässt die Tore neu laufen. Der Merge läuft im Hauptordner, wo `phase-2` ausgecheckt ist, mit `git merge --no-ff`, und nur, wenn `git status --short` dort leer ist. Sonst Status `blockiert` und Eintrag in `DIMA.md`. Danach Haken in `docs/ROADMAP.md`, Paketzeile in `AGENTS.md` auf erledigt, `git push origin phase-2`. Nie `main`, nie der Remote `gitlab`, kein Force-Push, keine Branches oder Worktrees löschen
   - Auswerter: höchstens drei Vorschläge pro Runde, ändert selbst keine Regeldatei und kein Tor
3. `docs/tasks/DIMA.md` mit Kopf und Vorlage für einen Eintrag (Was, Warum, Optionen mit Empfehlung, hängt an Paket, Antwort). Erste Einträge: die offenen Punkte mit "Offen: … (Dima)" aus `docs/ROADMAP.md`
4. `docs/tasks/LOG.md` mit Kopf und einer Tabelle: Paket, Datum, Klasse, Risiko, Modell, Tor-Runden, Review-Runden, Befunde, geparkt weil, Fehler nach dem Merge
5. `AGENTS.md`:
   - Vorlage: `## Annahmen` nach `## Nicht Teil des Pakets`, `## Tore` vor `## Review`
   - Abschnitt "Bevor du anfängst", Punkt 2: Satz anhängen, dass unter "Erlaubte Dateien" jeder Pfad einzeln in Backticks steht, weil `scripts/gate.ts` nur diese liest
   - Neuer Abschnitt `## Ablauf ohne Dima` nach `## Ablauf`, höchstens zwölf Zeilen: Rollen mit Verweis auf `docs/agents/`, Tore über das Skript, Rückfragen in `docs/tasks/DIMA.md`, der Integrator merged nach `phase-2` und pusht zu `origin`. Die Verbote "Kein Push, kein Merge" unter "Grenzen" gelten für alle anderen Rollen weiter
   - Abschnitt "Ablauf", Punkt 5: Dima merged nur noch, was kein Integrator abgenommen hat
   - Tabu-Liste unter "Grenzen" ergänzen: `scripts/gate.ts`, `scripts/lib/gate.ts`, `vitest.config.ts`, `playwright.config.ts`, `docs/agents/`
6. `CLAUDE.md`, Abschnitt "Wo was liegt": je eine Zeile für `docs/agents/` und `scripts/gate.ts`

## Erlaubte Dateien
- `docs/agents/disponent.md`
- `docs/agents/planer.md`
- `docs/agents/umsetzer.md`
- `docs/agents/sichtpruefer.md`
- `docs/agents/gegenleser.md`
- `docs/agents/integrator.md`
- `docs/agents/auswerter.md`
- `docs/tasks/DIMA.md`
- `docs/tasks/LOG.md`
- `AGENTS.md`
- `CLAUDE.md`
- `docs/tasks/076-claude-rollen.md`

## Prüfpunkt
1. `grep -c '^## ' docs/agents/*.md` ergibt für jede der sieben Dateien 7
2. Jeder feste Wert aus Auftrag 2 steht wörtlich in seiner Datei, einzeln per `grep` belegt
3. Keine Datei in `docs/agents/` erlaubt etwas, das `AGENTS.md` unter "Grenzen" verbietet. Gegenleser prüft das Zeile für Zeile
4. Tore bestanden, gestartet vom Disponenten mit `--write`
5. Texte: keine Gedankenstriche, kein Komma vor "und" in Aufzählungen

## Nicht Teil des Pakets
Agenten-Dateien in `.claude/agents/`, ein Workflow-Skript, eine geplante Aufgabe, Codex als Gegenleser (Dima, 18.12.: Codex gibt es nur in der Basisversion), der Satz "zwei Agenten" am Anfang von `AGENTS.md`.

## Annahmen
- Die Aufträge liegen als normale Dateien in `docs/agents/` und nicht als Agenten-Typen in `.claude/agents/`. So kann sie später auch ein Workflow-Skript laden. `.claude/` im Hauptordner bleibt den Worktrees vorbehalten. Anderer Weg: `.claude/agents/`, dann legt Claude Code Modell und Werkzeuge pro Rolle fest. Nicht geprüft: ob Änderungen dort ohne Neustart der Sitzung greifen
- Die Mitteilung aufs Handy schickt die Sitzung des Disponenten mit dem Werkzeug der App. Nicht geprüft: ob eine geplante Aufgabe das auch kann
- Umsetzer, 18.12.: `docs/tasks/DIMA.md` und `docs/tasks/LOG.md` schreibt nur der Disponent, im Hauptordner auf `phase-2`, mit eigenem Commit und ohne Push. Die anderen Rollen geben ihre Rückfragen über den Abschnitt "Rückfragen" im Paket. So schreibt nie mehr als eine Rolle in die beiden Dateien und Dima findet sie im Hauptordner. Anderer Weg: ein eigenes Paket pro Lauf, das beide Dateien freigibt (so macht es Paket 077). Dafür steht ein Satz im Disponenten
- Den Worktree für ein neues Paket legt der Disponent mit `git worktree add` von `phase-2` an. Worktrees der App starten auf dem alten `main` (am 18.12. per `git` gesehen). Anderer Weg: die App anlegen lassen und mit `git merge --ff-only phase-2` vorspulen
- Klasse und Risiko stehen im Paket in der Kopfzeile "Roadmap". Die Vorlage hat dafür kein eigenes Feld und der Auftrag gibt nur "Annahmen" und "Tore" als neue Abschnitte frei. Anderer Weg: zwei neue Kopfzeilen in der Vorlage
- Der Befund des Sichtprüfers steht unter "Review" mit der Zwischenüberschrift "Sichtprüfung", weil der Gegenleser "Ergebnis" nicht liest. Die Bilder liegen in einem Ordner, den der Planer freigibt. Anderer Weg: ein eigener Abschnitt in der Vorlage
- Nach jedem Commit, der mehr als die Paketdatei ändert, laufen die Tore neu. Das trifft die Bilder des Sichtprüfers und das Hereinholen von `phase-2`. Der Integrator prüft das vor dem Merge mit `git diff --name-only`
- Modell des Auswerters: Sonnet, mittlerer Aufwand. Der Entwurf nennt keines, das ist Dimas Standard für alles außer Sicherheit, Migrationen und Architektur
- Erste Einträge in `DIMA.md`: Wörtlich passt "Offen: … (Dima)" nur auf eine Zeile der Roadmap (Limit pro IP, Paket 024). Ich habe alle Vermerke "Offen: …" genommen, die auf einen Handgriff oder eine Entscheidung von Dima warten. Daraus sind fünf Einträge geworden. Nicht aufgenommen: "Offen: Kadenz-Einheit aus LiveTrack" (hängt an Paket 037 von Gemini, nicht direkt an Dima), "Deploy, Secret und Einrichtung offen" bei Paket 072 (kein Vermerk mit "Offen:") und die offenen Kästchen selbst wie Domain oder die Messung auf dem Handy. Anderer Weg: nur die eine Zeile
- Kennt der Disponent in einem neuen Lauf den Commit des Planers nicht mehr, sucht er ihn nicht im Branch. Das Paket wird `blockiert`. Jeder Commit im Branch kann vom Umsetzer stammen, genau diese Lücke hat das Review von 075 zweimal gefunden. Anderer Weg: den Commit an einer Stelle festhalten, die der Umsetzer nicht schreiben kann, siehe "Offen" im Ergebnis

## Rückfragen

## Ergebnis
Stand 18.12., Umsetzer auf Branch `claude/076-rollen-2738fc`.

Zuerst ein Befund, der den Integrator betrifft: Im Hauptordner ist `git status --short` heute nicht leer. Nur lesend geprüft mit `git -C "<Hauptordner>" status --short`:
```
?? .claude/
?? "Claude outputs/"
?? brag-output/
```
`git check-ignore -v` kennt nur `.claude/worktrees/` (aus `.git/info/exclude`), die beiden anderen Ordner und der Rest von `.claude/` sind nicht ignoriert. Der feste Wert "nur, wenn `git status --short` dort leer ist" steht wörtlich im Integrator. So wie der Hauptordner jetzt aussieht, endet damit jeder Lauf des Integrators bei `blockiert`. Optionen: A) drei Zeilen in `.git/info/exclude` des Hauptordners (`.claude/`, `Claude outputs/`, `brag-output/`), das ändert keine Datei im Repo. B) dieselben Zeilen in `.gitignore` über ein Paket. C) die Bedingung auf `git status --short --untracked-files=no` lockern. Empfehlung: A, weil die Bedingung dann streng bleibt. Ich habe nichts davon getan, der Hauptordner ist nicht mein Ordner.

Erledigt:
- Sieben Rollendateien in `docs/agents/`, jede mit den sieben Überschriften in der verlangten Reihenfolge und einem Absatz davor, der das System in fünf Sätzen erklärt
- `docs/tasks/DIMA.md` mit Kopf, Vorlage und fünf Einträgen aus der Roadmap. `docs/tasks/LOG.md` mit Kopf, Erklärung der Spalten und leerer Tabelle
- `AGENTS.md`: Satz zu den Backticks in "Bevor du anfängst", fünf neue Einträge in der Tabu-Liste, Punkt 5 im Ablauf, neuer Abschnitt "Ablauf ohne Dima" (9 Zeilen mit Überschrift), Vorlage mit "Annahmen" und "Tore"
- `CLAUDE.md`: zwei Zeilen unter "Wo was liegt"

Vor der ersten Änderung: `npm ci` Exit 0, `npm test` 53 Dateien und 655 Tests grün. Danach nur Markdown geändert, deshalb kein weiterer Lauf von `npm run check` und `npm test`.

Prüfpunkt 1, `grep -c '^## ' docs/agents/*.md`:
```
docs/agents/auswerter.md:7
docs/agents/disponent.md:7
docs/agents/gegenleser.md:7
docs/agents/integrator.md:7
docs/agents/planer.md:7
docs/agents/sichtpruefer.md:7
docs/agents/umsetzer.md:7
```
Reihenfolge in allen sieben gleich (`grep '^## '` je Datei verglichen): Modell, Du bekommst, Du entscheidest, Ablauf, Du gibst weiter, Du darfst nicht, Wann du aufhörst.

Prüfpunkt 2, je Zeile `grep -cF -e '<Wert>' docs/agents/<rolle>.md`, Ausgabe als Treffer, Rolle, Wert:
```
1  disponent  Keine Pakete außerhalb von `docs/ROADMAP.md` und `docs/VISION.md`
1  disponent  vor jedem neuen Paket im Code prüfen, ob der Punkt erledigt ist
1  disponent  keine Obergrenze pro Lauf (Dima, 18.12.)
1  disponent  Der Lauf endet, wenn alles Übrige blockiert ist
1  disponent  das Tor-Skript aus dem Hauptordner (Stand `phase-2`) mit dem Worktree des Pakets als Arbeitsordner
1  disponent  node "<Hauptordner>/scripts/gate.ts" <paketdatei> --write
1  disponent  Den Abschnitt committest du
1  disponent  Die Tore laufen nie zweimal gleichzeitig (Port 4331)
1  disponent  Ändert ein Paket das Tor-Skript selbst, läuft die Fassung des Pakets und zwei Gegenleser prüfen
1  disponent  Am Ende jedes Laufs genau eine Mitteilung auf Dimas Handy
1  planer  Trag das neue Paket unter `## Pakete` in `AGENTS.md` ein
1  planer  Sonst änderst du dort nichts
1  planer  jeder Pfad unter "Erlaubte Dateien" einzeln in Backticks, jeder Prüfpunkt ein Befehl oder ein Messwert
1  umsetzer  `npm ci` und `npm test` grün vor der ersten Änderung
1  umsetzer  Roter Test zuerst
1  umsetzer  `node scripts/gate.ts <paketdatei>` ohne `--write` zur eigenen Kontrolle (`--only-git` für die schnellen Tore)
1  umsetzer  höchstens drei Runden
1  umsetzer  Den Abschnitt `## Tore` schreibst du nie selbst
1  umsetzer  zerlegst du Wörter wie skip im Testtext, sonst schlägt das Tor `tests bleiben` an
1  sichtpruefer  1280 × 900 und 390 × 844, hell und dunkel
1  sichtpruefer  JPEG mit Qualität 80 und höchstens 1200 px Breite
2  sichtpruefer  Konsole wörtlich
1  gegenleser  `git diff phase-2...<branch>`
1  gegenleser  Das Paket ohne `## Ergebnis`
1  gegenleser  Mach die Mutationsprobe
1  gegenleser  höchstens zwei Runden
1  integrator  claude darf auch in mein github account mergen
1  integrator  nur bei Urteil abgenommen und grünen Toren
1  integrator  immer ein Paket nach dem anderen
1  integrator  Hat sich `phase-2` bewegt, holst du es in den Branch und der Disponent lässt die Tore neu laufen
1  integrator  Der Merge läuft im Hauptordner, wo `phase-2` ausgecheckt ist, mit `git merge --no-ff`
1  integrator  nur, wenn `git status --short --untracked-files=no` dort leer ist
1  integrator  Sonst Status `blockiert` und Eintrag in `DIMA.md`
1  integrator  Danach Haken in `docs/ROADMAP.md`, Paketzeile in `AGENTS.md` auf erledigt, `git push origin phase-2`
1  integrator  Nie `main`, nie der Remote `gitlab`, kein Force-Push, keine Branches oder Worktrees löschen
1  auswerter  höchstens drei Vorschläge pro Runde
1  auswerter  Du änderst selbst keine Regeldatei und kein Tor
```
Wo der Auftrag "er" schreibt, steht in der Datei die du-Form, sonst der Wortlaut. Zwei Sätze sind geteilt, damit kein Komma vor "und" steht (Integrator: "… mit `git merge --no-ff`. Er läuft nur, wenn …").

Prüfpunkt 3, selbst Zeile für Zeile gegen "Grenzen" und "Auf Dimas Mac" gelesen. Keine Rolle darf pushen, mergen oder rebasen außer dem Integrator. Diese Stellen gehen über die Grenzen hinaus und stehen so oder der Sache nach im Auftrag. Bitte im Review einzeln ansehen:
1. Integrator: `git merge --no-ff <branch>` im Hauptordner und `git push origin phase-2`
2. Integrator: `git merge phase-2` im Worktree des Pakets, wenn sich `phase-2` bewegt hat. Bei Konflikt `git merge --abort`
3. Integrator: ein Kästchen oder eine Unterzeile in `docs/ROADMAP.md`, die Paketzeile in `AGENTS.md`, Status `erledigt` im Paket, als Commit auf `phase-2`
4. Planer: eine neue Zeile unter "Pakete" in `AGENTS.md`
5. Disponent: schreibt und committet `docs/tasks/DIMA.md` und `docs/tasks/LOG.md` auf `phase-2`, ohne dass ein Paket sie freigibt. Er committet auch Dimas Antworten, wenn die Datei offen im Hauptordner liegt. Das ist meine Annahme, nicht der Auftrag
6. Disponent: legt Worktrees unter `.claude/worktrees/` im Hauptordner an und setzt im Paket den Status `blockiert`
7. Gegenleser: ändert für die Mutationsprobe kurz Dateien aus dem Diff, ohne Commit. Danach nimmt er sie zurück
8. Planer: darf Tabu-Dateien freigeben, wenn das Paket ohne sie nicht geht. 13 Einträge darf er nie freigeben (Regeldateien, Tor-Skript, Konfiguration der Tests, `package.json`, `legacy/`, Roadmap)

Prüfpunkt 4 gehört dem Disponenten. Zur eigenen Kontrolle: `node "<Worktree c3e22b>/scripts/gate.ts" docs/tasks/076-claude-rollen.md --only-git --base claude/race-tracker-multi-agent-c3e22b`, Exit 0, geprüft wurde Commit 5f73b4755994: `sauber`, `dateien`, `tests bleiben`, `rls` bestanden. Danach hat sich nur noch diese Paketdatei geändert.

Prüfpunkt 5, auf den hinzugefügten Zeilen (`git diff f1f469e -- docs/agents docs/tasks/DIMA.md docs/tasks/LOG.md AGENTS.md CLAUDE.md | grep '^+'`):
- `grep -cE '[–—]'`: 0
- `grep -cE ', (und|oder) '`: 0
- `grep -c '!'`: 0
- `grep -rn 'Entwurf\|agentensystem' docs/agents/`: kein Treffer
- `DIMA.md` Satz für Satz gegen den Musterkatalog aus dem Skill human gehalten: keine Dreierreihe, kein Slogan, kein Wort aus den Wortlisten. Ein Fund: "Keine Wahl, ein Handgriff" steht viermal. Ich habe es gelassen, es ist der feste Wert im Feld "Optionen mit Empfehlung" bei Einträgen ohne Wahl

Abweichungen vom Auftrag und vom Entwurf:
- Der Branch heißt `claude/076-rollen-2738fc` und zweigt von `claude/race-tracker-multi-agent-c3e22b` ab, nicht von `phase-2` nach dem Merge von 075
- "Keine Pakete außerhalb von Roadmap und Zielbild" hat im Disponenten drei Ausnahmen, die der Entwurf selbst verlangt: Reparaturpaket, Paket für einen wackligen Check, Wächter-Test
- Bei Risiko hoch lesen die zwei Gegenleser nacheinander, nicht parallel. Beide arbeiten im selben Worktree und die Mutationsproben würden sich stören
- Das Logbuch schreibt der Disponent. Im Entwurf macht das der Integrator, im Auftrag steht es bei ihm nicht
- "Tore auf `phase-2`" nach dem Merge fehlt. Das Tor `dateien` ist rot, wenn es keinen Unterschied zur Basis gibt. Weil der Branch `phase-2` vor dem Merge schon enthält, ist der Stand danach derselbe wie der geprüfte
- Der Satz aus dem Entwurf, in `docs/VISION.md` sei kein Kästchen abgehakt, stimmt nicht (`grep -c` ergibt 1 von 28). Im Disponenten steht deshalb nur, dass er sich auf die Kästchen nicht verlassen soll
- `LOG.md` hat unter der Tabelle einen Abschnitt für Dimas Korrekturen, weil sie nicht in die zehn Spalten passen
- Im Tor-Skript gilt der Stand, mit dem 075 nach `phase-2` gemerged wurde (`431b189`, Review Runde 2), nicht der Auftrag von 075: elf Tore mit `installiert`, `--only-git` mit `--write` ergibt Exit 2, ohne `--list-from` kommt die Liste nur noch aus dem merge-base. Daraus stammen auch zwei Sätze in den Rollen: die umbenannte Testdatei beim Planer und das `return` am Anfang eines Tests beim Gegenleser

Nicht geprüft:
- Kein Subagent hat eine der Dateien bekommen. Ob die Aufträge reichen, zeigt erst Paket 077
- `scripts/gate.ts` liegt auf diesem Branch nicht, auf `phase-2` seit `431b189` schon. Dieser Branch enthält `phase-2` nicht (`git rev-list --count HEAD..phase-2` ergibt 23). `git merge-tree --write-tree HEAD phase-2` meldet keinen Konflikt. Gemerged habe ich nichts. Den vollen Lauf mit den `npm`-Toren habe ich nicht gestartet
- `--list-from` und der Befehl `git worktree add … phase-2` aus dem Disponenten sind nicht ausprobiert
- Ob ein Subagent Browser-Werkzeuge für die Sichtprüfung hat und ob die Mitteilung aufs Handy aus der Sitzung des Disponenten geht
- Ob die fünf Einträge in `DIMA.md` noch offen sind. Sie geben die Roadmap wieder. Beim Login steht im Eintrag, dass Dima sich laut Paket 032 am 25.11. schon angemeldet hat

Offen, nicht Teil des Auftrags:
- `AGENTS.md`, "Wer was macht": "Dima: einziger, der … GitLab, GitHub und Zahlungen anfasst" passt nicht mehr zum Push des Integrators. Die Zeile war nicht freigegeben
- Laufen zwei Pakete parallel, hängen beide Planer eine Zeile ans Ende von "Pakete". Das gibt beim Hereinholen von `phase-2` einen Konflikt in `AGENTS.md`, den der Umsetzer nicht lösen darf. Paket 077 läuft ohne parallele Pakete
- Ein neuer Lauf des Disponenten findet drei Dinge nirgends wieder: den Commit des Planers, die Zahl der Tor-Runden (der Abschnitt "Tore" wird bei jedem Lauf ersetzt) sowie Klasse und Risiko älterer Pakete. Vorschlag für Paket 077: eine zweite Tabelle "Laufende Pakete" in `LOG.md` auf `phase-2`, dort kann der Umsetzer nicht schreiben
- Jeder Commit des Disponenten auf `phase-2` bewegt `phase-2`. Ein Paket, das danach zum Integrator kommt, muss `phase-2` erst hereinholen und noch einmal durch die Tore

Runde 1 (18.12.), Änderungswünsche aus dem Review umgesetzt. Commits: `27d9280` (Disponent, Integrator), `703e5cc` (Planer, Umsetzer, Gegenleser, Auswerter), `a2b4208` (`DIMA.md`), `d673b0e` (`AGENTS.md`), `cc19245` und `aac0649` (Paket-Merge Schritt 3, Umsetzer und Paketdatei), dazu die beiden Commits mit diesem Absatz.
- A1 erledigt: `planer.md`, Ablauf 8, "Du gibst weiter"
- A2 erledigt: `disponent.md`, Ablauf 6, `gegenleser.md`, Absatz "Paket vor dem Bau"
- A3 erledigt: `integrator.md`, "Paket-Merge vor dem Bau" Schritte 1 bis 3, `disponent.md`, Ablauf 7
- A4 erledigt: `--list-from` steht in keiner Rollendatei mehr. Der Auftrag dieses Pakets nennt es weiter, so wollte es die Hauptsitzung
- A5 erledigt: `planer.md`, Ablauf 9, `disponent.md`, Ablauf 8, `integrator.md`, Paket-Merge Schritt 3
- A6 erledigt: `gegenleser.md`, Ablauf 1
- 1 erledigt: `umsetzer.md`, Ablauf 7, siehe Abweichungen
- 2 erledigt: `gegenleser.md`, Ablauf 7 und "Paket vor dem Bau", `integrator.md`, Abnahme Schritt 1
- 3 erledigt: `disponent.md`, Ablauf 18 und "Du darfst nicht"
- 4 erledigt: `integrator.md`, Abnahme Schritt 4
- 5 erledigt: `integrator.md`, Absatz vor den beiden Abläufen
- 6 erledigt: `planer.md`, Ablauf 3, `gegenleser.md`, Ablauf 3
- 7 erledigt: `AGENTS.md`, "Grenzen", `planer.md`, "Du darfst nicht"
- 8 erledigt: `auswerter.md`, Ablauf 5, `disponent.md`, Ablauf 21 und "Du darfst nicht", `integrator.md`, Ablauf und "Du darfst nicht"
- 9 erledigt: `integrator.md`, Abnahme Schritte 7 und 8
- 10 erledigt: `disponent.md`, "Du darfst nicht"
- 11 erledigt: `disponent.md`, Ablauf 16
- 12 erledigt: `gegenleser.md`, Ablauf 2 und 4 sowie "Du darfst nicht", `umsetzer.md`, Ablauf 5 und "Wann du aufhörst"
- 13 erledigt: `disponent.md`, Ablauf 1 und "Wann du aufhörst"
- 14 erledigt: `disponent.md`, Absatz nach dem Ablauf
- 15 erledigt: `docs/tasks/DIMA.md`, Eintrag 3, jetzt drei Vermerke
- `AGENTS.md`: die fünf freigegebenen Zeilen im Wortlaut des Reviews. "Ablauf ohne Dima" hat eine neue Zeile zum Paket-Merge vor dem Bau, einen Satz mehr beim Planer und beim Integrator den Befehl `git push origin phase-2`. Der Abschnitt hat jetzt 10 Zeilen

Belege nach Runde 1:
- `grep -c '^## ' docs/agents/*.md`: 7 bei allen sieben Dateien, Reihenfolge der Überschriften gleich
- `grep -rn -- 'list-from\|merkt sich\|Merk dir' docs/agents AGENTS.md`: kein Treffer
- `grep -rn 'git push' docs/agents AGENTS.md | grep -v 'git push origin phase-2'`: kein Treffer. `git push` steht dreimal da, jedes Mal mit `origin phase-2`
- Hinzugefügte Zeilen seit `ae1c549` ohne die Paketdatei: 0 Gedankenstriche, 0 Kommas vor "und" oder "oder", 0 Ausrufezeichen
- `grep -rn 'Entwurf\|agentensystem' docs/agents`: kein Treffer
- Prüfpunkt 2 noch einmal: 37 Werte, keiner mit 0 Treffern. Zwei Werte des Disponenten fallen durch A weg (Commit des Planers merken, Aufruf mit `--list-from`). Der Aufruf heißt jetzt `node "<Hauptordner>/scripts/gate.ts" <paketdatei> --write`. Beim Integrator heißt der Wert jetzt "nur, wenn `git status --short --untracked-files=no` dort leer ist". Die Tabelle weiter oben zeigt den Stand vor dem Review
- `node scripts/gate.ts docs/tasks/076-claude-rollen.md --only-git`: Exit 0, `sauber`, `dateien`, `tests bleiben` und `rls` bestanden

Abweichungen vom Review:
- Punkt 1: In `umsetzer.md` steht weiter der Satz aus dem Auftrag (`node scripts/gate.ts <paketdatei>` ohne `--write`), weil Prüfpunkt 2 ihn als festen Wert verlangt. Direkt dahinter steht der Aufruf aus dem Review mit dem Skript aus dem Hauptordner
- A6: Der Befehl zeigt auch den Abschnitt "Ergebnis", den der Gegenleser nicht lesen soll. Im Auftrag steht deshalb, dass ihn dort nur interessiert, welche Abschnitte sich geändert haben
- Über A3 hinaus: Der Integrator holt `phase-2` nach jedem Paket-Merge in den Bau-Branch, nicht nur bei einer erweiterten Liste. Grund: Nach `git merge --no-ff` liegt `phase-2` einen Commit vor dem Branch. `git merge-base --is-ancestor phase-2 HEAD` scheitert dann bei jeder Abnahme einmal. In einem Wegwerf-Repo nachgestellt: Exit 1 ohne das Nachziehen, Exit 0 mit. Bei einem neuen Paket spult der Merge nur vor
- Ohne Auftrag ergänzt: `umsetzer.md` sagt jetzt, dass der Umsetzer in der Paketdatei nur Status, "Rückfragen" und "Ergebnis" schreibt. Sonst bekäme er nach A6 für jede eigene Annahme einen Änderungswunsch
- Der Befehl aus A6 auf diesem Paket zeigt Änderungen in Status, "Annahmen", "Ergebnis" und "Review". Unter "Annahmen" stehen acht Punkte von mir aus Runde 0, vor dieser Regel geschrieben
- Ohne Auftrag ergänzt: Der Umsetzer verwirft fremde offene Änderungen auch nicht. Ein Ordner-Eintrag reicht dem Gegenleser nicht als Freigabe einer Tabu-Datei. `git clean` steht auch beim Integrator unter "Du darfst nicht"
- Die Annahme zum Commit des Planers (letzter Punkt unter "Annahmen") ist durch A überholt. Ich habe sie stehen lassen, weil sich nach A6 außer Status, Rückfragen, Ergebnis, Tore und Review nichts ändern soll

Nicht geprüft in Runde 1: der Paket-Merge vor dem Bau, die Sperre mit `mkdir .git/disponent.lock` und `git restore` in der Mutationsprobe sind nicht ausprobiert. Die Tore mit `npm` habe ich nicht gestartet, geändert ist nur Markdown.

Runde 2 (18.12.), die drei Ergänzungen am Paket-Merge umgesetzt. Commit `059d082`, danach der Commit mit diesem Absatz.
- 1 erledigt: `integrator.md`, Zeile 24 (Paket-Merge Schritt 1), im Wortlaut des Reviews bis auf ein Komma, siehe Abweichungen. Ein Branch pro Paket steht auch in `disponent.md` (Zeile 31) und `planer.md` (Zeile 28)
- 2 erledigt: `integrator.md`, Zeile 25 (Paket-Merge Schritt 2). `gegenleser.md`, Zeile 34: Nach eingearbeiteten Änderungswünschen liest er noch einmal und schreibt die Überschrift neu. `disponent.md` (Zeilen 31 und 32) und `planer.md` (Zeile 28) nennen dieselbe Bedingung
- 3 erledigt: `disponent.md`, Zeile 27, siehe Abweichungen
- Tabelle der festen Werte oben neu erzeugt: 37 Zeilen, keine mit 0 Treffern, der Aufruf des Disponenten steht ohne `--list-from` da

Abgleich Paket-Merge in `disponent.md` (Ablauf 6 bis 8), `planer.md` (Ablauf 8 und 9), `gegenleser.md` ("Paket vor dem Bau") und `integrator.md` ("Paket-Merge vor dem Bau"), selbst nebeneinander gelesen. Alle vier haben dieselbe Reihenfolge: Planer committet nur Paketdatei und Paketzeile, bei Risiko hoch Urteil unter `### Vor dem Bau (<Datum>): <Urteil>`, Paket-Merge ohne Tore und ohne Push, `phase-2` in den Bau-Branch, dann der Bau auf demselben Branch. Der Schritt heißt überall "Paket-Merge", ein Branch trägt genau ein Paket.

Abweichungen vom Review in Runde 2:
- Punkt 1: Im Wortlaut steht "genau `M <paketdatei>`, und `git diff …`". Wegen der Textregel (kein Komma vor "und") sind es bei mir zwei Sätze, der zweite mit "dabei". Der Inhalt ist gleich
- Punkt 3: Der Satz steht in Ablauf 2 und nicht in Ablauf 1. Seit Runde 1 ist Ablauf 1 die Sperre, den Status liest der Disponent in Ablauf 2
- Ohne Auftrag ergänzt: Der Integrator bekommt die Paketnummer vom Disponenten, das steht bei beiden. Das Risiko liest er in der Kopfzeile "Roadmap". Im Planer steht, dass er Änderungswünsche vor dem Bau mit eigenem Commit einarbeitet
- Überholt, aber stehen gelassen: Im Absatz "Runde 1" heißt es bei A3 noch "Schritte 1 bis 3" und bei A4, der Auftrag nenne `--list-from` weiter. Der Paket-Merge hat jetzt vier Schritte, den Satz im Auftrag hat der Lead ersetzt

Nicht geprüft in Runde 2: Der Paket-Merge ist weiter nicht ausprobiert, auch nicht `git diff --name-status` gegen einen echten Planer-Branch. Die Liste "Für den Probelauf" habe ich nicht angefasst.

## Tore
Geprüft wurde Commit 52e4d862c1d6.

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

### Runde 1 (18.12., Commit ae1c549): Änderungswünsche
Gegenleser mit frischem Kontext (Opus), nur gelesen. Die Tore liefen auf `209e88e` (Stand mit `phase-2`) zur Probe grün, dieser Lauf zählt nicht. Textregeln: kein Verstoß. `docs/tasks/DIMA.md`: jeder Eintrag hat eine Fundstelle.

Eine Entscheidung vorweg, sie erledigt mehrere Befunde auf einmal.

**A. Die Paketdatei kommt vor dem Bau nach `phase-2`.** Heute legt der Planer sie auf dem Bau-Branch an und der Disponent merkt sich den Commit. Das Tor liest die Liste aber aus dem merge-base (`scripts/gate.ts`, Zeilen 155 bis 161). Dort fehlt die Datei dann, die Kontrolle des Umsetzers ohne `--list-from` ist immer rot und ein neuer Lauf des Disponenten kennt den Commit nicht mehr. Bei 078, 079 und 080 lief es am 18.12. schon anders: Paketdatei zuerst nach `phase-2`, danach der Bau. Das wird die Regel:
1. Der Planer committet auf seinem Branch nur die Paketdatei und die Paketzeile in `AGENTS.md`
2. Bei Risiko hoch liest der Gegenleser das Paket jetzt ("Vor dem Bau")
3. Der Integrator merged diesen Stand nach `phase-2`, ohne Push. Bedingung: `git diff --name-only phase-2...<branch>` zeigt nur die neue Paketdatei und `AGENTS.md`, in `AGENTS.md` nur Zeilen unter `## Pakete`. Dieser Merge braucht keine Tore
4. Der Umsetzer baut auf demselben Branch weiter. Der merge-base enthält jetzt die Paketdatei, `--list-from` entfällt überall, auch in `disponent.md` (Ablauf 6, 8 und 10) und im Auftrag dieses Pakets
5. Will der Planer die Liste später erweitern, geht das denselben Weg: eigener Branch von `phase-2`, nur die Paketdatei, Merge durch den Integrator. Danach holt der Integrator `phase-2` in den Bau-Branch. Auf dem Bau-Branch ändert niemand die Liste mit Wirkung
6. Der Gegenleser prüft als Erstes `git diff $(git merge-base phase-2 HEAD) HEAD -- <paketdatei>`. Außer Status, Rückfragen, Ergebnis, Tore und Review darf sich nichts geändert haben, sonst Änderungswunsch

**Vor dem Merge beheben**
1. `umsetzer.md`, Kontrolle zur eigenen Sicherheit: bleibt `node "<Hauptordner>/scripts/gate.ts" <paketdatei> --only-git`, ohne `--list-from`. Folgt aus A
2. Urteil und Tore hängen an einem Commit. Überschrift im Review: `### Runde <n> (<Datum>, Commit <hash>): <Urteil>`. Der Hash ist der Commit aus der ersten Zeile von "Tore". Das Urteil vor dem Bau bekommt die Überschrift `### Vor dem Bau (<Datum>): <Urteil>` und zählt nie als Abnahme. Der Integrator prüft, dass beide Hashes gleich sind
3. `disponent.md`: Der Disponent startet den Integrator nur, wenn er in diesem Lauf selbst den Tor-Lauf mit Exit 0 gesehen und das Urteil vom Gegenleser bekommen hat. Tore und Urteile, die er in der Datei vorfindet, gelten nicht und laufen neu. Sonst könnte ein Umsetzer beide Abschnitte selbst schreiben
4. `integrator.md`, Ablauf 4: "Den Konflikt löst der Umsetzer" widerspricht `umsetzer.md` (kein Merge). Neu: `git merge --abort`, Status `blockiert`, Text für `DIMA.md` an den Disponenten
5. `integrator.md`, Ablauf 5: `git status --short` ist im Hauptordner wegen dreier unverfolgter Ordner nie leer. Neu: `git status --short --untracked-files=no` ist leer
6. `planer.md`, Ablauf 3: Ein Ordner-Eintrag darf keinen Pfad der Tabu-Liste enthalten. `gegenleser.md`, Ablauf 2: Kein Pfad im Diff steht auf der Tabu-Liste, außer er ist im Paket einzeln freigegeben und begründet
7. Tabu-Liste in `AGENTS.md` ("Grenzen") ergänzen: `.github/`, `wrangler.jsonc`, `tsconfig.json`. In `planer.md` unter "nie freigeben" ergänzen: `.github/`, `wrangler.jsonc`. Geprüft am 18.12.: `.github/` gibt es auf `phase-2` nicht, auf GitHub ist nur der Copilot-Workflow registriert. Ein Push mit einem neuen Workflow liefe trotzdem mit den Rechten des Repos
8. Probealarm (`auswerter.md`, `disponent.md`, `integrator.md`): Ein Probealarm liegt auf einem Branch `probe/<name>` und geht nie an den Integrator. Der Integrator lehnt jeden Branch ab, der mit `probe/` beginnt. Nach dem Urteil bleibt der Branch liegen, das Ergebnis kommt ins Logbuch
9. GitLab (`integrator.md`, Ablauf 8): Nach jedem Push zu `origin` gibt der Integrator dem Disponenten einen Eintrag für `DIMA.md`: "`phase-2` zu `gitlab` pushen". Grund: Der Schlüssel fehlt in der Shell der Agenten, am 18.12. geprüft. Steht schon ein offener Eintrag dazu da, kommt kein zweiter. Der Befehl heißt überall `git push origin phase-2`, nie ein bloßes `git push`: Der Upstream von `phase-2` ist `gitlab`
10. `disponent.md`, "Du darfst nicht": "Einem Subagenten mehr mitgeben als seine Datei, das Paket und den Worktree" widerspricht dem eigenen Ablauf. Die Ausnahmen aufzählen: Auftragszeile für den Planer, Ausgabe eines roten Tors für den Umsetzer, Diff und Blickwinkel für den Gegenleser, Logbuch für den Auswerter
11. `disponent.md`, Ablauf 14: Der Gegenleser bekommt das Paket ohne "Ergebnis", dazu den Abschnitt "Tore". Der Satz liest sich heute auch als "ohne Tore"
12. `gegenleser.md`, Mutationsprobe: Zurück nur mit `git restore <datei>`, nie `git stash` (der Stapel gilt für alle Worktrees), `git reset` oder `git clean`. Befehle aus den Prüfpunkten nur ohne Netz und ohne Installation. `umsetzer.md`: Offene Änderungen, die nicht von dir stammen, committest du nicht, Status `blockiert`
13. Zwei Disponenten zugleich (`disponent.md`): Als erster Schritt `mkdir .git/disponent.lock` im Hauptordner. Scheitert das, läuft schon einer: nichts tun, in der Mitteilung melden. Am Ende des Laufs `rmdir .git/disponent.lock`. Bleibt die Sperre nach einem Abbruch liegen, räumt Dima sie
14. `disponent.md`, Commits auf `phase-2`: Vor jedem Commit zeigt `git diff --cached --name-only` nur `docs/tasks/DIMA.md` oder `docs/tasks/LOG.md`
15. `docs/tasks/DIMA.md`, Eintrag 3: den Teil zu Paket 018 streichen. Laut Paket 052 kam am 02.12. ein Insert per Realtime an

**Freigabe für weitere Zeilen in `AGENTS.md`.** Sie widersprechen dem neuen Abschnitt und waren im Auftrag nicht genannt. Wortlaut:
- Zeile 3: "Dima vergibt die Pakete und entscheidet bei Rückfragen. Wer merged, steht unter "Ablauf"."
- "Wer was macht", Dima: "einziger, der Keys, Logins, das Supabase-Dashboard, GitLab und Zahlungen anfasst. Bei GitHub gibt es eine Ausnahme: Der Integrator pusht `phase-2` zu `origin` (Dima, 18.12.: "claude darf auch in mein github account mergen")."
- "Bevor du anfängst", Punkt 2: nach "der Status `offen` ist" ergänzen "oder der Disponent dir das Paket für eine weitere Runde gibt"
- "Grenzen": nach "Kein Push, kein Force, kein Rebase, kein Merge." ergänzen "Einzige Ausnahme ist der Integrator, siehe "Ablauf ohne Dima"."
- "Ablauf", Punkt 2: "Dann Dima Bescheid geben, im Ablauf ohne Dima dem Disponenten."
- "Ablauf ohne Dima": die Zeilen zu Planer und Integrator an A anpassen

**Bleibt für den Probelauf (Paket 077), kein Änderungswunsch**
- Jeder Commit des Disponenten auf `phase-2` zwingt das nächste Paket zu einem Merge und neuen Toren. Eine Obergrenze dafür fehlt
- Bis zu drei Kontrollrunden beim Umsetzer und drei Runden beim Disponenten, zusammen neun Läufe
- Nach einem Änderungswunsch bei Klasse Oberfläche läuft keine neue Sichtprüfung
- Ob ein Subagent einen Browser bekommt und ob die Mitteilung aufs Handy aus der Sitzung des Disponenten geht
- `onlyPackageLines` lässt jede Zeile `- <drei Ziffern> ` durch, also auch die Zeile eines fremden Pakets

### Runde 2 (18.12., Commit b0e3b51): Änderungswünsche
Derselbe Gegenleser, nur gelesen. Die Tore sind auf `b0e3b51` alle bestanden. Von den 15 Punkten aus Runde 1 sind 14 behoben, Punkt 8 zum Teil: Wer den Branch `probe/…` baut, klärt der Probelauf. A1, A4, A5 und A6 sind behoben, die fünf Zeilen in `AGENTS.md` stehen im freigegebenen Wortlaut. Die vier Abweichungen des Umsetzers sind in Ordnung. Neue Widersprüche zwischen den Dateien: keine. Den Satz mit `--list-from` im Auftrag habe ich als Lead selbst ersetzt.

Drei Ergänzungen am Paket-Merge fehlen:
1. `integrator.md`, Paket-Merge: Die Bedingung ist zu weit. Neuer Wortlaut: "Neues Paket: `git diff --name-status phase-2...<branch>` zeigt genau `A docs/tasks/<nr>-…md` mit der Nummer aus dem Auftrag des Disponenten und `M AGENTS.md`. In `AGENTS.md` ist genau eine Zeile hinzugekommen, sie beginnt mit `- <nr> `, keine Zeile ist entfernt. Erweiterte Liste: genau `M <paketdatei>`, und `git diff phase-2...<branch> -- <paketdatei>` ändert nur Zeilen im Abschnitt "Erlaubte Dateien". Kein neuer Eintrag steht auf der Tabu-Liste." Ein Planer mit mehreren Paketen in einem Auftrag bekommt für jedes einen eigenen Branch
2. `integrator.md`, Paket-Merge: "Der Status im Paket ist `offen`. Bei Risiko hoch lautet die letzte Überschrift unter "Review" `### Vor dem Bau (<Datum>): abgenommen`. Sonst zurück an den Disponenten." Passend dazu in `gegenleser.md`: Sind seine Änderungswünsche vor dem Bau eingearbeitet, liest er noch einmal und schreibt die Überschrift neu
3. `disponent.md`, Ablauf 1: "Den Status eines Pakets liest du auf seinem Branch, nicht auf `phase-2`. Dort steht nach dem Paket-Merge bis zur Abnahme `offen`."

Dazu im Ergebnis die Tabelle der festen Werte nachziehen (Zeile mit `--list-from`).

Für den Probelauf, kein Änderungswunsch:
- Der Gegenleser nach dem Hereinholen von `phase-2` "zählt nicht als Runde" (`disponent.md`), `gegenleser.md` kennt die Ausnahme nicht
- `git merge phase-2` in den Bau-Branch nach einer erweiterten Liste läuft, ohne dass jemand prüft, ob der Worktree des Umsetzers sauber ist
- Bei Risiko normal liest vor dem Paket-Merge niemand die Liste der erlaubten Dateien

Nach dieser Runde folgt kein dritter Durchgang des Gegenlesers. Die drei Punkte prüft der Disponent selbst nach, wie bei Paket 075.

### Runde 3 (18.12., Commit 52e4d86): abgenommen
Nachprüfung durch die Hauptsitzung als Disponent, kein weiterer Durchgang des Gegenlesers. Die drei Punkte aus Runde 2 selbst gelesen:
- `docs/agents/integrator.md`, Paket-Merge, Schritt 1: genau eine neue Paketdatei mit der Nummer aus dem Auftrag, in `AGENTS.md` genau eine neue Zeile, bei erweiterter Liste nur Zeilen im Abschnitt "Erlaubte Dateien"
- `docs/agents/integrator.md`, Paket-Merge, Schritt 2: Status `offen`, bei Risiko hoch das Urteil `abgenommen` vor dem Bau. Derselbe Satz steht in `docs/agents/disponent.md`, Ablauf 7
- `docs/agents/disponent.md`, Ablauf 2: Der Status wird auf dem Branch gelesen

Die Tore liefen auf `52e4d86` alle bestanden, gestartet aus dem Hauptordner. Seitdem ist nur diese Datei geändert.

Nicht geprüft, das zeigt erst Paket 077: Keine Rolle ist bisher mit ihrer Datei als einzigem Auftrag gelaufen. Paket-Merge, Sperre und `git restore` in der Mutationsprobe sind nur gelesen. Der Integrator sucht das Risiko in der Kopfzeile "Roadmap", in Paket 078 steht es unter "Worum es geht".

Für das Logbuch: Klasse Doku, Risiko hoch, Umsetzer Fable in eigener Sitzung, Gegenleser Opus. Drei Tor-Läufe, alle grün. Zwei Review-Runden plus diese Nachprüfung. Befunde: 15 in Runde 1, darunter gefälschte Abnahme und Probealarm ohne Sperre, 3 in Runde 2. Dima musste nicht eingreifen.
