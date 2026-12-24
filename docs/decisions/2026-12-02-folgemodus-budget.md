# Folgemodus im Budget (Paket 066)
02.12.2026, gemessen auf Stand `9cd9410` (`phase-2`) plus Paket-Commit, ohne Änderung am Code.

## Ausgangslage
Paket 035 hat am 25.11. im Folgemodus bei 1280 × 800 an drei Stellen mehr als 120.000 Dreiecke gemessen: km 21,0 mit 133.993, km 40,5 mit 141.348, km 41,4 mit 122.142. Der Auftrag zu 066 ging von diesen Zahlen aus.

## Ursache
Damals wurde eine 400-m-Kachel ganz gezeichnet, sobald ein Zipfel davon im Bild lag. Bis zu 109.000 Dreiecke waren Gebäude in 15 bis 16 solchen Kacheln. Paket 036 (Commit `c830de1`, in `phase-2`) zeichnet im Folgemodus seitdem 200-m-Zellen auf denselben Puffern (`FINE_UNTIL_M` in `scene.ts`). Hochhäuser und Bäume waren nicht die Ursache. Bäume enden bei 300 m Kameraabstand und sind auf 1.600 begrenzt.

## Entscheidung
Keine Änderung am Code. Die Messung zeigt, dass der Folgemodus über das ganze Replay unter 120.000 bleibt, auch im Moment vor der Sagrada Família (Paket 047). Dort fährt die Kamera am Desktop bis 378 m und am Handy bis 672 m zurück. Eine weitere Vereinfachung hätte nur Bild gekostet, ohne dass eine Grenze verletzt ist.

Neu ist ein Wächter: `e2e/follow-budget.e2e.ts` prüft auf `/barcelona-2027` bei 1280 × 800 die drei Stellen von damals und den Moment bei km 13,83. Grenze 120.000. Gegenprobe mit 70.000 wird rot: "km 21: 75987 Dreiecke, Grenze 70000".

## Gemessen
`/barcelona-2027`, gebauter Stand, Chrome headless mit Metal, `__live.seek(t)`, Pause, 1,8 s warten (im Moment 5 s), `__live.view.stats()`.

| Fall | 25.11. (035) | 02.12. |
| --- | --- | --- |
| km 21,0 | 133.993 | 76.263 (t 6300 s, km 20,95) |
| km 40,5 | 141.348 | 89.015 (t 12330 s, km 40,51) |
| km 41,4 | 122.142 | 70.204 (t 12600 s, km 41,33) |
| Ganzes Replay alle 45 s, 286 Stellen | | 26.481 bis 89.642, keine über 120.000 |
| Moment Sagrada Família, km 13,2 bis 14,03 alle 10 s, Desktop | | bis 92.661 (km 13,83), bis 84 Aufrufe |
| Dasselbe, Handy 390 × 844 | | bis 65.021 (km 13,87), bis 62 Aufrufe |
| Ganzes Replay alle 150 s, Handy 390 × 844, 86 Stellen | | bis 70.325 (km 33,37), bis 60 Aufrufe |
| Übersicht | 382.055 | 387.387, 188 Aufrufe |

Die Übersicht ist seit 035 um 5.332 Dreiecke gewachsen (Sagrada-Modell mit 6.224 Dreiecken statt 9 OSM-Gebäuden), bleibt unter 400.000.

## Bilder (Stand 02.12., kein Vorher, der Code ist unverändert)
| | Hell | Dunkel |
| --- | --- | --- |
| km 21 | [km21-hell.jpg](2026-12-02-folgemodus-budget/km21-hell.jpg) | [km21-dunkel.jpg](2026-12-02-folgemodus-budget/km21-dunkel.jpg) |
| km 40,5 | [km40-5-hell.jpg](2026-12-02-folgemodus-budget/km40-5-hell.jpg) | [km40-5-dunkel.jpg](2026-12-02-folgemodus-budget/km40-5-dunkel.jpg) |

## Offen
60 Bilder pro Sekunde auf Dimas Handy (Schritt 15). Die Zeichenaufrufe im Moment (bis 84 am Desktop) liegen über 60, das ist seit Paket 047 von Dima angenommen.
