# 059 Laufanimation passt zum Tempo
Besitzer: claude
Status: erledigt
Branch: claude/059-laufanimation-45428c
Roadmap: Phase 2, Schritt 9 (Läufer), Unterpunkt "Laufanimation passt zum Tempo"

## Worum es geht
Der Läufer bewegt die Beine mit der Kadenz aus der Quelle (`Sample.cad`, Schritte pro Minute), ohne Kadenz mit 170. Die Schwungweite hängt an der Pace. Seit Paket 039 hat niemand geprüft, ob das zum Tempo passt: bei 1×, 10× und 60×, ohne Kadenz, im Stand, im Ziel und mit `prefers-reduced-motion`. Und ob die Füße über den Boden rutschen oder gleiten.

## Auftrag
1. Messen: Schrittfrequenz der Animation gegen die Kadenz bei 1×, 10× und 60×. Verhalten ohne Kadenz (`cad` null), im Stand (Pace null), im Ziel. Schrittlänge der Figur gegen den Weg über den Boden. Zahlen hier festhalten
2. Beheben, was nicht passt. Bei `prefers-reduced-motion` keine Laufbewegung. Kein neues Budget-Risiko (Bundle, Dreiecke)
3. Tests für die Logik (Vitest)
4. Sichtprüfung im Folgemodus nah am Läufer, 1× und 10×, hell und dunkel, Desktop und Handy

## Erlaubte Dateien
- `src/lib/view3d/actors.ts`, `src/lib/figures.ts` (nur `runPose`, falls nötig)
- `tests/actors.test.ts`, neue Tests in `tests/`
- diese Datei, `docs/decisions/2026-12-02-laufanimation/` (Messung, Screenshots), `docs/decisions/` (Entscheidung)
- `src/lib/view3d/view.ts` nur, wenn die Wiedergabegeschwindigkeit in den Frame muss

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün
- Messung mit Zahlen für alle Fälle aus Auftrag 1
- Mit reduzierter Bewegung steht die Figur still in einer festen Pose
- Sichtprüfung: Standbilder hell und dunkel, Desktop und Handy, 1× und 10×

## Nicht Teil des Pakets
`src/components/live-stage.ts` (Paket 058 arbeitet dort), Roadmap und Paketliste (macht der Lead beim Merge), neue Figur oder neue Geometrie.

## Rückfragen
- Kadenz aus Garmin LiveTrack: Die Tabelle `telemetry` erwartet Schritte pro Minute, das Replay liefert sie so (Median 168). Ob LiveTrack Schritte pro Minute oder pro Bein (um 84) schickt, klärt erst Paket 037. Pro Bein liefen die Beine mit halbem Takt. Der Poller muss dann verdoppeln, `actors.ts` bleibt
- Gleiten bei 60×: bewusst so gelassen, siehe `docs/decisions/2026-12-02-laufanimation.md`. Falls es Dima in der Sichtprüfung stört, ist das eine Designentscheidung für ein eigenes Paket

## Ergebnis
Umgesetzt (`src/lib/view3d/actors.ts`):
- Neue reine Funktion `stride` rechnet Phase und Schwungweite pro Bild, `createActors` ruft sie nur noch auf
- Ohne Pace steht die Figur. Vorher lief sie mit vollem Schwung, sobald sich der km überhaupt änderte (`pace ?? 330`)
- Stehen und Laufen gehen in 500 ms über `ease` aus `camera.ts` ineinander über, auch beim Anhalten und im Ziel. Vorher sprang die Pose in einem Bild
- Mit `prefers-reduced-motion` hält die Figur eine feste Laufpose (Phase π/4, Schwungweite aus der Pace), auch in der Pause und im Ziel. Grundstellung nur, bevor sie überhaupt gelaufen ist. Grund: `view.ts` zeichnet bei reduzierter Bewegung kein Bild mehr, sobald der Läufer steht, eine Pose fürs Stehen käme nie an. Vorher liefen die Beine weiter
- Kadenz 0 bei laufendem Läufer gilt als keine Kadenz, dann 170
- Das tote `Math.min(1.3, …)` ist weg, `runPose` hat die Weite schon bei 1 begrenzt
- Entscheidung mit Begründung: `docs/decisions/2026-12-02-laufanimation.md`

Gemessen auf `/dev/live?race=barcelona-2027` (Hamburg-Replay auf Barcelona), Folgemodus ab km 10, Chrome mit Playwright, 60 Bilder pro Sekunde. Schritte gezählt als Vorzeichenwechsel des linken Oberschenkels in der Szene, 15 s pro Stufe. Figur: 16,8 Einheiten Fußweg pro Schritt bei vollem Schwung (mit three.js aus `createRunner` gemessen), Folgemodus `figureScale` 0,55 auf Desktop (1280 × 800) und Handy (390 × 844), also 9,2 m.

| Fall | Schritte/min Animation | Kadenz im Sample | Weg pro Schritt | Figur pro Schritt | Verhältnis |
|---|---|---|---|---|---|
| 1× | 164,2 | 164,0 | 1,23 m | 9,22 m | 0,13 |
| 10× | 160,2 | 163,1 | 13,21 m | 9,22 m | 1,43 |
| 60× | 164,2 | 163,6 | 74,22 m | 9,22 m | 8,05 |
| Ausfall, Schätzung (`cad` null) | 170,5 | null | 1,18 m | 9,22 m | 0,13 |
| Pause | 0 | | | | Weite 0 |
| Ziel (Replay zu Ende) | 0 | | | | Weite 0 |
| Start bei 1×, erste 4 s (Pace null, bis 10 m gelaufen) | 105 (vorher 151) | 153 | | | |
| Reduzierte Bewegung 1×, 10×, 60× | 0, Oberschenkel fest bei 0,67 rad (vorher 164, 160, 164) | | | | |
| Reduzierte Bewegung, Pause und Ziel | 0, Oberschenkel direkt in der Szene gelesen: 0,672 rad wie im Laufen | | | | |

- Takt der Animation gleich der Kadenz auf ±1 Schritt in 15 s (Zählfehler ±4 pro Minute), bei allen Stufen und vor und nach dem Paket gleich. `moving` war in jedem Bild an, auch bei 1×: die Quelle liefert jedes Bild einen neuen km
- Ohne Kadenz 170 wie vorgesehen. Hinweis: Im Ausfall steht das Sample noch auf "gemessen", bis die Schwelle erreicht ist, `cad` ist trotzdem null
- Rutschen bei 1× (Füße schieben 8 m pro Schritt zu weit) und Gleiten bei 60× (Figur 8-mal schneller als ihre Füße) sind gemessen und bleiben, siehe Entscheidung. Bei 10× passt es fast
- Stand mit Pace null: im Browser nur am Start (Pause und Ziel haben eine Pace, dort steht die Figur, weil sich der km nicht mehr ändert). Die Figur steht, bis 10 m im Pace-Fenster liegen, dann 500 ms Übergang. Deshalb 7 statt 10 Schritte in den ersten 4 s. Stand mitten im Rennen (unter 10 m in 30 s) nur im Unit-Test

Geprüft:
- Tests zuerst rot (8 neue in `tests/actors.test.ts`), dann grün: Takt aus der Kadenz, 170 ohne und bei 0, Weite aus der Pace, Stand ohne Pace, Übergang auf der Kurve ohne Sprung, feste Pose bei reduzierter Bewegung auch beim Anhalten, Beine bewegen sich im Laufen und stehen bei reduzierter Bewegung (über `createActors`)
- `npm run check` 0 Fehler, `npm test` 45 Dateien, 559 grün, `npm run e2e` 20 grün (mit Bundle-Wächter). Keine neue Geometrie, keine neue Abhängigkeit
- Sichtprüfung in `docs/decisions/2026-12-02-laufanimation/`: Folgemodus km 10, 1× und 10×, hell und dunkel, Desktop 1200 × 800 und Handy 390 × 844, dazu reduzierte Bewegung. Läufer in Schrittpose, Beine und Arme gegengleich, Ring wie vorher. Abweichung: Desktop mit 800 px Höhe schneidet den Ring unten an, der Läufer ist ganz zu sehen
- Messskript und Screenshot-Skript liegen nicht im Repo (Scratchpad der Session), der Weg steht oben

Offen:
- Kadenz-Einheit von LiveTrack (Paket 037), siehe Rückfragen
- Gleiten bei 60× als Designfrage, siehe Rückfragen

## Review
Claude, 02.12.: abgenommen. Rückfrage Kadenz-Einheit aus LiveTrack: klärt Paket 037. Gleiten bei 60× bleibt wie entschieden.
