# 076 Rollen und Vorlage
Besitzer: claude
Status: review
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
   - Disponent: keine Pakete außerhalb von `docs/ROADMAP.md` und `docs/VISION.md`, vor jedem neuen Paket im Code prüfen, ob der Punkt erledigt ist. Keine Obergrenze pro Lauf (Dima, 18.12.): Der Lauf endet, wenn alles Übrige blockiert ist. Er merkt sich den Commit, mit dem der Planer das Paket angelegt hat. Nach Status `review` startet er das Tor-Skript aus dem Hauptordner (Stand `phase-2`) mit dem Worktree des Pakets als Arbeitsordner: `node "<Hauptordner>/scripts/gate.ts" <paketdatei> --list-from <Commit des Planers> --write`. Den Abschnitt committet er. Die Tore laufen nie zweimal gleichzeitig (Port 4331). Ausnahme: Ändert ein Paket das Tor-Skript selbst, läuft die Fassung des Pakets und zwei Gegenleser prüfen. Am Ende jedes Laufs genau eine Mitteilung auf Dimas Handy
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
1  disponent  den Commit, mit dem der Planer das Paket angelegt hat
1  disponent  das Tor-Skript aus dem Hauptordner (Stand `phase-2`) mit dem Worktree des Pakets als Arbeitsordner
1  disponent  node "<Hauptordner>/scripts/gate.ts" <paketdatei> --list-from <Commit des Planers> --write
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
1  integrator  nur, wenn `git status --short` dort leer ist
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

## Tore

## Review
