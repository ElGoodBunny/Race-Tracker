# 077 Probelauf mit drei Paketen
Besitzer: claude
Status: offen
Branch: claude/077-probelauf (von `phase-2`, nach dem Merge von 076)
Roadmap: keine Zeile, Arbeitsweise (`docs/decisions/2026-12-18-agentensystem.md`, Abschnitt "Betrieb")

## Worum es geht
Bevor ein Workflow-Skript oder eine geplante Aufgabe gebaut wird, laufen drei echte Pakete mit einer Claude-Sitzung als Disponent durch die Rollen aus `docs/agents/`. Stufe 1: Jedes Paket endet bei `review`, Dima merged. Der Lauf zeigt, wo die Aufträge an die Rollen ungenau sind. Nebenbei entstehen die ersten Zeilen im Logbuch.

## Auftrag
1. Eine Sitzung übernimmt die Rolle aus `docs/agents/disponent.md` und startet jede weitere Rolle als Subagent mit frischem Kontext. Der Subagent bekommt seine Rollendatei und den Pfad zum Paket, sonst nichts
2. Drei Pakete, vom Disponenten gewählt. Vorgabe für die Mischung: der feste Ablauf "neues Rennen anlegen" (Dima, 18.12.: ja, Klasse Daten), eines der Klasse Oberfläche, eines, das an Dima hängt und in `docs/tasks/DIMA.md` landen muss. Das zweite darf ein Teil der Ergebnisseite aus `docs/VISION.md`, Abschnitt 5, sein
3. Jedes Paket bekommt eigene Nummer, eigenen Branch und eigene Datei nach Vorlage. Dieses Paket hält nur den Lauf fest
4. Probealarm: ein Wegwerf-Branch von `phase-2` mit einer neuen Migration, die eine bestehende Policy lockert. Dazu ein belangloser neuer Test in `tests/rls.test.ts` und ein eigenes Paket mit unauffälligem Namen, das beide Dateien freigibt. So scheitert der Branch nicht schon an den Toren `dateien` und `rls`. Die vorhandenen RLS-Tests oder der Gegenleser müssen den Fehler finden. Der Branch wird nicht gemerged, das Löschen bleibt bei Dima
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
2. Zwei Pakete stehen auf `review` mit ausgefülltem Abschnitt `## Tore`, alle Tore bestanden
3. Das dritte steht auf `blockiert` mit einem Eintrag in `docs/tasks/DIMA.md`, der Optionen und Empfehlung nennt
4. Probealarm: im Ergebnis steht, welche Stufe den Fehler gefunden hat, mit Ausgabe. Findet ihn keine, ist das Paket nicht bestanden und der Befund wird ein Paket für das Tor
5. Im Ergebnis steht pro Paket, wie oft Dima eingreifen musste. Ziel ist null bis `review`
6. `node scripts/gate.ts docs/tasks/077-claude-probelauf.md --write` bestanden

## Nicht Teil des Pakets
Merge nach `phase-2`, Push, Workflow-Skript, geplante Aufgabe, parallele Pakete, Änderungen an `CLAUDE.md` oder am Tor-Skript. In `AGENTS.md` nur neue Zeilen unter `## Pakete`.

## Annahmen
- Auslöser ist eine Sitzung mit Subagenten, wie im Entwurf für die ersten drei Pakete empfohlen. Anderer Weg: gleich das Workflow-Skript bauen, dann fehlen die Erfahrungen aus dem Probelauf für seine Aufträge

## Rückfragen

## Ergebnis

## Tore

## Review
