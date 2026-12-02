# 048 Live-Client: Telemetrie auf der Rennseite
Besitzer: claude
Status: erledigt
Branch: claude/048-live-client (von `phase-2`)
Roadmap: Phase 2b, dritter Punkt ("Client: frische Telemetrie vor Schätzung, nahtloser Rückfall, Quelle und Alter im HUD")

## Worum es geht
Bisher läuft auf der Rennseite immer das Replay-Demo. Sobald das Rennen gestartet ist (`races.actual_start`), soll die 3D-Ansicht die echte Uhrzeit und die Zeilen aus `telemetry` zeigen, mit Rückfall auf die Schätzung, wenn keine frischen Daten kommen. Das hängt nicht vom Garmin-Format ab: Der Poller schreibt später in dieselbe Tabelle.

## Auftrag
1. Zeilen aus `telemetry` werden Punkte in Rennzeit. Ohne Strecken-km wird die Position auf die Strecke projiziert (`projectOnCourse`). Es zählt nur eine Quelle, die mit der neuesten Zeile.
2. Live-Quelle auf Basis von `mixedSource`, die beim Eintreffen später Punkte nicht zurückspringt.
3. Laden in Seiten zu 1000 Zeilen, neue Zeilen per Realtime, eigener Channel.
4. Rennseite: Live-Modus ab `actual_start`, Stillstand ab `finished_at`, Bedienleiste des Replays aus, Alter der Daten im HUD.

## Erlaubte Dateien
`src/lib/live/telemetry.ts` (neu), `src/lib/live/source.ts`, `src/lib/replay.ts`, `src/components/live-stage.ts`, `tests/live-telemetry.test.ts` (neu), `tests/mixed-source.test.ts`, `docs/decisions/2026-12-02-live-client.md` (neu), `docs/ROADMAP.md`, `AGENTS.md` (Paketliste)

## Prüfpunkt
- Test: Punkte kommen stetig, nach einem Ausfall einzeln oder alle auf einmal nach. Der km geht nie zurück und nie schneller als 1,5-mal der Läufer
- Test: ohne Telemetrie läuft die Schätzung aus der Zielzeit
- Sichtprüfung mit Testzeilen über `__live.telemetry(start, rows)`

## Nicht Teil des Pakets
Poller, Skript für Replay in `telemetry`, endgültige Werte für Verzögerung und Schwelle (nach Paket 037), Abgleich mit den Checkpoints der Statuskarte.

## Rückfragen
Keine.

## Ergebnis
Erledigt:
- `src/lib/live/telemetry.ts`: `rowsToPoints`, `createLiveSource`, `liveTime`, `watchTelemetry`. Vorläufig `LIVE_DELAY_S = 30` und `LIVE_STALE_S = 60`, zusammen "geschätzt" nach 90 s ohne Daten (Begründung in `docs/decisions/2026-12-02-live-client.md`)
- `live-stage.ts`: Live-Modus aus `watchRace` (Start, Ziel, Zurücksetzen), Telemetrie über `watchTelemetry`, Spots hinter dem Läufer beim Einstieg ohne Konfetti, Bedienleiste aus, das HUD zählt das Alter vom neuesten bekannten Punkt bis jetzt. Hook `__live.telemetry(startIso, rows, finishedIso?)` für Checks ohne Supabase
- Fehler behoben: `mixedSource([])` stürzte bei t = 0 ab (Test in `tests/mixed-source.test.ts`)
- Die ersten Punkte nach einem Start ohne Zeilen springen direkt auf den gemessenen km, ohne Einblendung. Spots dazwischen gelten ohne Konfetti als passiert. Auf der echten Seite kommt der Start meist vor den Zeilen
- `projectOnCourse` sucht auf der ganzen Strecke, wenn im Fenster nichts näher als 30 m liegt. Ohne das blieb der km nach 10 min Loch hängen und Zeilen ab km 10 landeten bei km 0 (Tests in `tests/live-telemetry.test.ts`)
- Neuer Start oder Zurücksetzen: Die Live-Quelle beginnt neu. Nach dem Ziel bleibt die Ansicht auf der letzten Position, solange Zeilen da sind. Ohne Zeilen (archiviert) läuft wieder das Replay mit Bedienleiste

- Hinter dem neuesten Punkt zeigte der Puls "k. A.", obwohl "gemessen" dastand (Supabase-Test nach 35 s). Jetzt hält die Live-Quelle Puls, Kadenz und Höhe des neuesten Punkts, solange er als gemessen gilt. Test in `tests/live-telemetry.test.ts`, im Browser geprüft: 32 s hinter dem neuesten Punkt 175 bpm statt "k. A."

Geprüft:
- `npm run check`: 0 Fehler. `npm test`: 41 Dateien, 500 Tests grün. `npm run e2e`: 18 grün, Bundle-Wächter eingeschlossen, nach allen Nachträgen erneut grün
- Gegenprobe: Ohne die Ausblendung in `createLiveSource` wird der Test "whole gap at once" rot
- `/dev/live?race=hamburg-2026` mit 851 Hamburg-Zeilen, Start vor 60 min: km 11,9 (Aufzeichnung 11,908), Puls 175 bpm, Bedienleiste weg. Das Alter stand erst auf "vor 32 s" (Alter des angezeigten Punkts plus Verzögerung, falsch), nach dem Fix "vor 18 s" bei einem 18 s alten neuesten Punkt, danach steigend. Nur Zeilen bis 3300 s: "geschätzt, letzte Messung vor 5 min", Puls "k. A.". Danach alle Zeilen auf einmal: km bleibt 11,9, kein Rücksprung, wieder "gemessen". Handy dunkel und Desktop hell angesehen, Layout unverändert

- Gegen Supabase (02.12., Testzeilen `source = 'replay'` für Barcelona, danach gelöscht): `/barcelona-2027` zeigte km 5,4, Puls 150 bpm, "gemessen, vor 22 s", keine Bedienleiste. Ein Insert im SQL Editor kam ohne Neuladen an ("vor 9 s", km 5,5). Start danach zurückgesetzt, Zeilen gelöscht, per REST nachgeprüft

Offen:
- Im Browser nicht geprüft: Start vor den Zeilen und das Rennende. Der Browser-Bereich war ausgeblendet, ohne Frames bleibt das HUD stehen. Abgedeckt nur durch Unit-Tests
- Die Rennzeit im HUD läuft live 30 s hinter der echten Uhr, weil sie zur angezeigten Position gehört
- Verzögerung und Schwelle nach der LiveTrack-Messung (037) festlegen
- Ohne Telemetrie läuft die 3D-Ansicht nur auf der Zielzeit, die Statuskarte nutzt die Checkpoints. Dann können zwei verschiedene Positionen auf der Seite stehen
- Hamburg mit Wende bei km 17: Die Projektion verlässt sich auf lückenlose Punkte ab Start, `distance_m` wird noch nicht genutzt

## Review
