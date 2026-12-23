# Vergessener oder später Start
Datum: 2026-12-23. Auftrag: Lead, mit dem Advisor entschieden. Ergänzt `2026-12-22-live-kachel-spots.md` und `2026-12-02-handy-quelle.md`.

## Problem
Drückt am Renntag niemand "Start", rechnete die Kachel ab dem geplanten Start, die 3D-Ansicht zeigte weiter den Probelauf aus Hamburg. Telemetrie zählte gar nicht, und der Server verwarf ab 10 Minuten nach dem geplanten Start jeden Punkt.

## Entscheidung
- **Eine Startzeit für die ganze Seite:** der gedrückte Start, sonst der geplante, so wie `estimate()` es schon rechnet. `estimate.ts` ist unverändert.
- **3D-Ansicht** (`liveRun` in `src/lib/live/spots.ts`): Mit gedrücktem Start wie bisher. Ohne ist sie live, solange die Schätzung läuft oder kurz vor dem Ziel steht. Vor dem Start und in der Phase "Keine Daten" läuft der Probelauf. Geprüft wird jede Sekunde, weil sich um 8:30 keine Zeile ändert. Im HUD steht dann "geplanter Start".
- **Ziel ohne gedrückten Start:** Trägt die Crew die offizielle Zielzeit ein, bleibt 3D am Ziel stehen und springt nicht in den Probelauf. Ein Rennen mit Ergebnis in der Rennkonfiguration (Hamburg) bleibt bei der Aufzeichnung.
- **Telemetrie** zählt ohne gedrückten Start ab dem geplanten, genau so lange, wie 3D live ist.
- **Später Druck:** Kachel, Spots, Zeiten und 3D springen zusammen auf den gedrückten Start. Spots vor dem Läufer sind wieder offen, der Sprung löst kein Konfetti aus.
- **"Keine Daten":** Die Kachel zeigt nur noch, was feststeht: Tag und Zeit des Starts und die Zielzeit. Keine km, keine Laufzeit, keine Prognose.
- **Ohne Verbindung oder Rennzeile** bleibt 3D beim Probelauf. Nach dem geplanten Start sagen Kachel und Hero dann "Keine Daten", statt daneben km zu zählen. Während des Ladens steht dort weiter die Schätzung, sonst würde der Text bei jedem Öffnen springen.
- **Einstellungen:** Ist ein Start ohne Ziel älter als 7 h, steht dort, dass der Server alle Punkte verwirft und Start und Ziel zurückgesetzt werden müssen. Das trifft einen vergessenen Teststart vom Vortag. Das Feld für den LiveTrack-Link ist weg, LiveTrack ist als Quelle verworfen (`2026-12-03-livetrack-messung.md`). Tabelle, Datenbankfunktionen und RLS-Tests bleiben.

## Zeitfenster auf dem Server
`raceWindow` nimmt ohne gedrückten Start jetzt Punkte von 10 min vor bis 7 h nach dem geplanten Start an, vorher 10 min in beide Richtungen. Ein eingetragenes Ziel schließt das Fenster früher.

**Damit werden mehr Positionen öffentlich**, denn `telemetry` kann jeder lesen. Das ist vertretbar:
- Verworfene Punkte sind für immer weg. Ein vergessener Knopf hätte die Live-Daten des ganzen Rennens gekostet.
- Länger als mit gedrücktem Start ist das Fenster nicht, dort gelten schon 7 h.
- 300 m Abstand zur Strecke, Genauigkeit bis 100 m und das Verbot von Zukunftszeiten bleiben.
- Es geht nur um Dimas eigene Position am Renntag. Der Datenschutztext sagt "Während des Rennens" und nennt kein Zeitfenster, er bleibt richtig.

Rest: Startet Dima nicht und läuft das Handy trotzdem an der Strecke, ist die Position bis zu 7 h öffentlich. Dann Overland und Datenfeld aus lassen oder den geplanten Start ändern.

**Deploy macht Dima:** Das neue Fenster gilt erst, wenn die Function `phone` neu deployt ist. `connectiq` (PR 4) nutzt dieselbe Funktion aus `_shared/phone.ts` und muss mit diesem Stand deployt werden.

## Verbindung
Schließt der Server den Kanal der Telemetrie, öffnet nach 10 s ein neuer, wie bei `subscribeRace`. Wird der Tab wieder sichtbar oder das Gerät wieder online, laden beide einmal nach. Steht der Kanal gerade nicht, lädt stattdessen das nächste Abonnieren.

## Bekannte Grenzen
- Ein später Druck setzt den Start auf den Moment des Drucks, nicht auf die Startmatte. Wer 5 min zu spät drückt, verschiebt Laufzeit und Ankunftszeiten um 5 min.
- Meldungen aufs Handy (Function `milestones`) brauchen weiter den gedrückten Start.
- "Ich bin im Ziel" geht nur mit gedrücktem Start. Ohne ihn bleibt die offizielle Zielzeit unter "Offizielle Zwischenzeit".
- In den ersten 30 s nach dem Start steht 3D schon bei etwa 0,1 km, weil die Ansicht 30 s hinter der Uhr läuft. Danach sind beide gleich.
