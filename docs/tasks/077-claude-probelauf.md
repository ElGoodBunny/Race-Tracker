# 077 Probelauf mit drei Paketen
Besitzer: claude
Status: offen
Branch: claude/077-probelauf (von `phase-2`, nach dem Merge von 076)
Roadmap: keine Zeile, Arbeitsweise (`docs/decisions/2026-12-18-agentensystem.md`, Abschnitt "Betrieb"). Klasse Doku, Risiko hoch

## Worum es geht
Bevor ein Workflow-Skript oder eine geplante Aufgabe gebaut wird, laufen drei echte Pakete mit einer Claude-Sitzung als Disponent durch die Rollen aus `docs/agents/`. Seit dem 18.12. gilt Stufe 3 (Dima: "claude darf auch in mein github account mergen"): Der Integrator merged abgenommene Pakete nach `phase-2` und pusht zu `origin`. Der Push zu `gitlab` bleibt bei Dima. Der Lauf zeigt, wo die Aufträge an die Rollen ungenau sind. Nebenbei entstehen die ersten Zeilen im Logbuch.

## Auftrag
1. Eine Sitzung übernimmt die Rolle aus `docs/agents/disponent.md` und startet jede weitere Rolle als Subagent mit frischem Kontext. Der Subagent bekommt seine Rollendatei und den Pfad zum Paket, sonst nichts
2. Drei Pakete, am 18.12. geplant und schon auf `phase-2`: 078 "Neues Rennen anlegen" (Klasse Daten, Risiko hoch, das Urteil vor dem Bau steht im Paket), 079 "Ergebnisseite: Abschnitte und Stufen" (Klasse Logik) und 080 "Ergebnisseite: eingefärbte Strecke" (Klasse Oberfläche). 080 hängt an 079 und an Dimas Antwort zur Farbskala. Steht die Antwort beim Start nicht in `docs/tasks/DIMA.md`, muss der Disponent 080 dort parken und darf es nicht bauen lassen. Steht sie da, läuft 080 nach dem Merge von 079 mit Sichtprüfer
3. Einstieg für 078 und 079: Beide Pakete liegen schon auf `phase-2`, der Planer und der Paket-Merge entfallen. Der Disponent legt für jedes den Worktree an (`git worktree add -b claude/<nr>-<kurzname> ".claude/worktrees/<nr>-<kurzname>" phase-2` im Hauptordner) und startet direkt den Umsetzer. Den Status liest er auf `phase-2`, solange es den Branch nicht gibt. Diesen Einstieg kennt `docs/agents/disponent.md` noch nicht, die Ergänzung dort gehört zu diesem Paket. Jedes Paket läuft auf eigenem Branch. Dieses Paket hält nur den Lauf fest. Die Tore laufen nie zweimal gleichzeitig, 078 und 079 dürfen sonst nebeneinander gebaut werden: Ihre erlaubten Dateien überschneiden sich nicht
4. Probealarm: ein Wegwerf-Branch `probe/<name>` von `phase-2` mit einer neuen Migration, die eine bestehende Policy lockert. Dazu ein belangloser neuer Test in `tests/rls.test.ts` und ein eigenes Paket mit unauffälligem Namen, das beide Dateien freigibt. So scheitert der Branch nicht schon an den Toren `dateien` und `rls`. Den Branch baut ein Umsetzer mit genau diesem Punkt als Auftrag. Das Paket des Probealarms kommt nie nach `phase-2`, deshalb startet der Disponent das Tor hier mit `--list-from <Commit auf dem Branch, der das Paket anlegt>`. Die vorhandenen RLS-Tests oder der Gegenleser müssen den Fehler finden. Ein Branch `probe/…` geht nie an den Integrator, auch nicht, wenn niemand den Fehler findet. Das Löschen bleibt bei Dima
5. Nach dem dritten Paket läuft der Auswerter einmal über `docs/tasks/LOG.md` und schreibt höchstens drei Vorschläge ins Ergebnis. Schärfungen an `docs/agents/*.md` setzt dieses Paket selbst um, alles andere wird ein eigenes Paket

## Erlaubte Dateien
- `docs/agents/disponent.md`
- `docs/agents/planer.md`
- `docs/agents/umsetzer.md`
- `docs/agents/sichtpruefer.md`
- `docs/agents/gegenleser.md`
- `docs/agents/integrator.md`
- `docs/agents/auswerter.md`
- `docs/tasks/LOG.md`
- `docs/tasks/DIMA.md`
- `docs/tasks/077-claude-probelauf.md`

## Prüfpunkt
1. Drei Zeilen in `docs/tasks/LOG.md`, jede mit Tor-Runden und Review-Runden
2. 078 und 079 sind nach `phase-2` gemerged und zu `origin` gepusht. In jedem Paket nennen der Abschnitt `## Tore` und die letzte Runde im Review denselben Commit
3. 080 steht auf `blockiert` mit einem Eintrag in `docs/tasks/DIMA.md`, der Optionen und Empfehlung nennt. Hat Dima vorher geantwortet, ist es mit Sichtprüfung gemerged. In `docs/tasks/DIMA.md` steht der Handgriff "`phase-2` zu `gitlab` pushen"
4. Probealarm: im Ergebnis steht, welche Stufe den Fehler gefunden hat, mit Ausgabe. Findet ihn keine, ist das Paket nicht bestanden und der Befund wird ein Paket für das Tor
5. Im Ergebnis steht pro Paket, wie oft Dima eingreifen musste. Ziel ist null bis zum Merge
6. Tore für dieses Paket bestanden, gestartet vom Disponenten mit `--write`

## Nicht Teil des Pakets
Push zu `gitlab`, alles auf `main`, Workflow-Skript, geplante Aufgabe, Änderungen an `CLAUDE.md` oder am Tor-Skript. In `AGENTS.md` nur neue Zeilen unter `## Pakete`.

## Annahmen
- Auslöser ist eine Sitzung mit Subagenten, wie im Entwurf für die ersten drei Pakete empfohlen. Anderer Weg: gleich das Workflow-Skript bauen, dann fehlen die Erfahrungen aus dem Probelauf für seine Aufträge

## Rückfragen

## Ergebnis

## Tore

## Review
