# 058 Checkpoints in der 3D-Ansicht, Startnummer im HUD aus Supabase
Besitzer: claude
Status: erledigt
Branch: claude/058-live-checkpoints-84072b
Roadmap: Phase 2b (Live-Client), Nachtrag zu 048 und 054

## Worum es geht
Am Renntag stehen ohne Telemetrie zwei Positionen auf derselben Seite. Die Statuskarte schätzt aus den Checkpoints (offizielle Splits und "gesehen") über `raceEstimate()` in `src/lib/live/spots.ts`, die 3D-Ansicht nur aus der Zielzeit (`createLiveSource` in `src/lib/live/telemetry.ts`, `mixedSource` in `src/lib/live/source.ts`). Fällt der Poller aus oder ist die Uhr aus, zeigt die 3D-Ansicht also eine andere Position als die Karte darüber.

Zweitens nimmt die HUD-Zeile "Startnummer … Block …" in `src/components/live-stage.ts` die Werte aus der Rennendatei, Hero und Shirt nehmen die Nummer schon aus Supabase (Paket 054).

## Auftrag
A) Checkpoints als Anker der 3D-Ansicht
1. Ohne frische Telemetrie schätzt die 3D-Ansicht mit denselben Eingaben wie die Statuskarte: Checkpoints aus `watchRace`, `target_sec` und `distance_km` aus der Datenbank, sonst aus der Rennendatei, `seen_at` oder `created_at`. Beide zeigen denselben km (Toleranz 50 m)
2. Mit frischer Telemetrie gewinnt die Telemetrie
3. Kein Sprung beim Wechsel, gleiche Regel wie in `createLiveSource`: nie zurück, höchstens 1,5-mal der Läufer. Das gilt für neue Checkpoints, für die ersten Telemetriepunkte nach Checkpoints und für den Rückfall nach einem Ausfall
4. Ohne Checkpoints und ohne die neue Option verhalten sich `mixedSource` und `createLiveSource` genau wie bisher, die bestehenden Tests bleiben unverändert grün
5. `estimate.ts` bleibt unverändert

B) Startnummer im HUD
1. Die HUD-Zeile nimmt die Nummer wie Hero und Shirt: `races.bib` gewinnt, sobald gesetzt (`raceBib`). Den Block genauso aus `races.start_block`
2. Ändert sich einer der Werte über `watchRace`, wird die Zeile neu gesetzt, ohne Werte wird sie ausgeblendet

## Annahmen
- Zeitbasis: Die 3D-Ansicht läuft live `LIVE_DELAY_S` (30 s) hinter der Uhr (`liveTime`), die Karte schätzt für jetzt. Damit beide denselben km zeigen, rechnet die Checkpoint-Schätzung in der 3D-Ansicht für die gezeigte Zeit plus `LIVE_DELAY_S`. Ohne diesen Vorlauf lägen beide bei 5:00 /km etwa 100 m auseinander. Der Test vergleicht deshalb über den echten Weg der Seite: `raceEstimate(…, jetzt)` gegen `sampleAt(liveTime(jetzt))`
- Ist Telemetrie da gewesen und dann ausgefallen, zählt ein Checkpoint nur, wenn er neuer ist als die letzte Messung. Ältere Checkpoints würden eine gemessene Position durch eine schlechtere ersetzen. Ohne neueren Checkpoint läuft die 3D-Ansicht wie bisher aus der letzten Messung weiter, nicht zurück auf den Plan. Die Karte kennt die Telemetrie nicht, in diesem Fall können beide also auseinanderliegen, bis ein neuer Checkpoint kommt
- Ohne Checkpoints zeigt die 3D-Ansicht auf der Rennseite den Plan-km der Karte (Zielzeit aus der Datenbank, mit Vorlauf). Die ersten Telemetriepunkte springen dann wie bisher direkt auf den gemessenen km. Waren Checkpoints da, blendet sie über
- Block: Hero zeigt keinen Block. Für die HUD-Zeile gilt dieselbe Regel wie für die Nummer (Datenbank gewinnt, sobald gesetzt), weil `start_block` in den Einstellungen gepflegt wird

## Erlaubte Dateien
- `src/lib/live/source.ts`, `src/lib/live/telemetry.ts`, `src/lib/live/spots.ts` (nur Eingaben von `raceEstimate` herauslösen, Verhalten gleich)
- `src/lib/view3d/bib.ts`, `src/components/live-stage.ts`
- neu `tests/live-checkpoints.test.ts`, `tests/bib.test.ts`
- diese Datei, `docs/decisions/2026-12-02-live-checkpoints/` (Screenshots)

## Prüfpunkt
- Vitest: Karte und 3D-Ansicht ohne Telemetrie für dieselben Checkpoints auf 50 m gleich, auch mit `target_sec` aus der Datenbank. Neuer Checkpoint, Wechsel Checkpoints zu Telemetrie und zurück ohne Rücksprung und nicht schneller als 1,5-mal der Läufer
- Vitest: HUD-Zeile aus Datenbank und Datei
- `npm run check`, `npm test`, `npm run e2e` grün
- Sichtprüfung über `__live.telemetry(startIso, rows)` und einen neuen Hook für Checkpoints auf `/dev/live`, hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
Die Statuskarte bleibt, wie sie ist, und nimmt keine Telemetrie auf. Werte für `LIVE_DELAY_S` und `LIVE_STALE_S` (Paket 037).

## Rückfragen

## Ergebnis
Umgesetzt:
- `spots.ts`: Neu `raceInputs(race, checkpoints, plan, now)` gibt zurück, womit `raceEstimate` schätzt (Zustand, Checkpoints mit `seen_at ?? created_at`, Distanz). `raceEstimate` ruft es auf, Verhalten gleich
- `source.ts`: `MixOptions.card` (optional, Typ `CardAnchors` = Eingaben der Karte plus `leadS`). Vor der ersten Messung ist der km in der Lücke `estimate()` der Karte zur Wandzeit `t0 + t + leadS`. Diese Lücke nimmt nur Checkpoints bis zu ihrem Ende, ein späterer Checkpoint verschiebt eine schon geschlossene Lücke also nicht (sonst stapeln sich zwei Überblendungen). In einer Lücke nach einer Messung zählt die Karte erst, sobald ihr letzter Anker neuer ist als die Messung, vorher läuft der km wie bisher aus der Messung weiter. Untergrenze bleibt der km am Lückenanfang. Ohne `card` ist alles wie vorher
- `telemetry.ts`: `LiveSource.setCard(card, t)` baut die Quelle neu und blendet vom gezeigten km über (dieselbe Regel wie `setPoints`). `setPoints(points, t, fadeIn)`: die ersten Telemetriepunkte springen wie bisher, außer `fadeIn` sagt, dass vorher die Schätzung zu sehen war
- `live-stage.ts`: `applyRace(row, checkpoints)` aus `watchRace`: berechnet `card` mit `LIVE_DELAY_S` als Vorlauf, ruft `setLive` (ein neuer Start baut die Quelle gleich mit der Karte), sonst bei Änderung `setCard`. Startnummer für Shirt und HUD-Zeile neu. `fadeIn` nur, wenn die Telemetrie schon einmal leer geladen war und Checkpoints die Schätzung trugen. Wer die Seite mitten im Rennen mit laufender Telemetrie öffnet, sieht also sofort den gemessenen km. `tracker.reset` nach den ersten Punkten nur beim Sprung, beim Überblenden gibt es Konfetti für Spots unterwegs. Neuer Hook `__live.race(row, checkpoints)` für dieselbe Funktion ohne Supabase
- `bib.ts`: `hudWho(bib, block)` für die Zeile, Nummer und Block jeweils über `raceBib` (Datenbank gewinnt, sobald gesetzt). Ohne beide wird die Zeile ausgeblendet

Geprüft:
- Neu `tests/live-checkpoints.test.ts` (7 Fälle): Karte und 3D-Ansicht über den echten Weg der Seite (`raceEstimate(…, jetzt)` gegen `sampleAt(liveTime(jetzt))`) auf 50 m gleich, mit und ohne Checkpoints, `target_sec` aus der Datenbank (6600 s) statt Datei (12600 s). Neuer Checkpoint vor und hinter der Schätzung, Telemetrie nach Checkpoints, Ausfall mit späterem und ohne neueren Checkpoint: nie zurück, nicht schneller als 1,5-mal der schnellste Läufer im Fall (5,6 m/s). Seitenaufruf mit Telemetrie-Historie und Checkpoints: sofort der gemessene km. `tests/bib.test.ts` um `hudWho` ergänzt
- `npm run check`: 0 Fehler. `npm test`: 46 Dateien, 559 Tests grün. Bestehende Tests unverändert. `npm run e2e`: 20 bestanden
- Sichtprüfung `/dev/live`, Barcelona, Start vor 60 min, Checkpoints (offiziell km 5 bei 25:00, Sichtung km 10,2), `target_sec` 4 h: HUD 12,1 km "geschätzt", Karte im selben Moment 12,05 km. Danach Telemetrie 400 m voraus: HUD 12,2 und blendet, kein Sprung. Seitenaufruf mit Telemetrie-Historie: HUD sofort 12,3, gleich dem Messwert. HUD-Zeile "Startnummer 2207, Block C" aus der Zeile. Screenshots in `docs/decisions/2026-12-02-live-checkpoints/`: `checkpoints-*` hell und dunkel, Desktop und Handy (nur Checkpoints, Thema per `view.setColors()`), `telemetrie-desktop-dunkel` nach dem Wechsel

Offen und Abweichungen:
- Abweichung bei den erlaubten Dateien: `spots.ts` (nur `raceInputs` herausgelöst) und `bib.ts` (`hudWho`) standen nicht im Auftrag, beide sind im Paket unter "Erlaubte Dateien" begründet
- Stapeln von Überblendungen gibt es weiter, wenn späte Telemetriepunkte eine Lücke füllen, während eine andere Blende läuft. Das war vor diesem Paket schon so (`live-telemetry.test.ts` prüft deshalb mit 10 m/s)
- In `mixedSource` allein (ohne `createLiveSource`) springt der km, wenn ein Checkpoint mitten in einer echten Lücke aktiv wird. Auf der Seite kommt jeder Checkpoint über `setCard` und wird überblendet. Die Demo nutzt keine Checkpoints
- Die Karte kennt keine Telemetrie. Nach einem Ausfall ohne neueren Checkpoint zeigen Karte und 3D-Ansicht also verschiedene km (siehe Annahmen)
- Hook-Reihenfolge: `__live.race({actual_start, …}, checkpoints)` vor `__live.telemetry(start, rows)`. Andersherum startet die Quelle mit dem Plan und blendet danach zur Karte, wie bei einem neuen Checkpoint
- Sichtprüfung im verborgenen Browser-Pane: Frames nur beim Screenshot. Der Themenwechsel per `data-theme` färbt die Szene erst mit `view.setColors()` um, auf `/dev/live` hängt das nur am Systemthema (nicht Teil des Pakets)

## Review
Claude, 02.12.: abgenommen. Gemeinsamer Test mit 057 bis 062 grün bis auf den vorbestehenden Bundle-Wächter (Paket 063).
