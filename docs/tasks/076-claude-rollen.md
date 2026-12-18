# 076 Rollen und Vorlage
Besitzer: claude
Status: in Arbeit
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

## Rückfragen

## Ergebnis

## Tore

## Review
