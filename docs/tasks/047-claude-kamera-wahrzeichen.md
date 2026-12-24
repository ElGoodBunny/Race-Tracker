# 047 Kamera am Wahrzeichen
Besitzer: claude
Status: erledigt
Branch: claude/047-kamera-wahrzeichen (von `phase-2`)
Roadmap: Phase 2, Schritt 14, offener Punkt "Im Folgemodus sind die Türme nicht zu sehen"

## Worum es geht
Im Folgemodus schaut die Kamera mit 30° auf einen Punkt am Boden. Die Türme der Sagrada Família (172,5 m) ragen oben aus dem Bild, das Modell aus 043 sieht man beim Vorbeilaufen nie. Dima hat am 02.12. zugestimmt: Kurz vor dem Wahrzeichen wird die Kamera flacher, zeigt die Türme und kehrt danach zurück.

## Entscheidungen
- **Wann:** abhängig vom km des Läufers, nicht von der Zeit. Gewicht 0 bis 450 m vor dem Wahrzeichen, steigt bis 300 m davor auf 1, bleibt 1 bis 150 m davor und ist am Wahrzeichen wieder 0. Beim Vorbeilaufen steht das Wahrzeichen neben der Strecke und würde den Läufer verdecken, darum endet der Moment dort (geändert, siehe Ergebnis). Der km des Wahrzeichens ist der Punkt der Strecke, der seiner Mitte am nächsten liegt
- **Wie:** die Kamera dreht sich in Richtung Wahrzeichen, wird flach (2°), schaut auf einen Punkt 70 m über dem Boden und geht weiter weg: 100 m geteilt durch den Tangens des halben senkrechten Blickwinkels der freien Fläche, am Desktop rund 380 m, am Handy rund 670 m. Tiefe, Nebel und Kacheln richten sich dann nach 180 m, sonst reicht der Blick 3 km über die Dächer. Alles mit dem Gewicht gemischt, das Drehen gedämpft wie bisher (höchstens 60° pro Sekunde)
- **Wo nicht:** bei reduzierter Bewegung, in der Übersicht, in 2D und bei freier Kamera ändert sich nichts. Zoomt Dima weiter heraus als der Moment, bleibt sein Abstand
- **Rahmen:** von 300 bis 150 m vor dem Wahrzeichen sind Läufer und Spitze des Jesusturms beide in der freien Fläche (ohne HUD, Panel und Sheet), Desktop 1200 × 900 und Handy 390 × 844. Näher dran darf die Spitze oben herausragen
- **Nur Wahrzeichen mit Modell** (heute die Sagrada Família). Hamburg ändert sich nicht

## Auftrag
1. Tests zuerst, rot: Gewicht über den km, keine Änderung bei reduzierter Bewegung, Übersicht, 2D, frei. Rahmen mit den echten Barcelona-Daten, quer 4:3 und hochkant 390 × 844. Kein Sprung beim Ein- und Ausblenden
2. `camera.ts`: Pose mit Höhe des Blickpunkts, Rig mit Ziel und Gewicht
3. `view.ts`: km des Wahrzeichens aus der Szene, Gewicht pro Bild
4. Sichtprüfung `/dev/live` Barcelona bei km 13,6, 13,75 und 13,9, hell und dunkel, Desktop und Handy. Labels, Pins und HUD weiter richtig
5. Budget an km 13,7 (Kamera weiter weg, mehr Stadt im Bild), Grenze 120.000 Dreiecke

## Erlaubte Dateien
- `src/lib/view3d/camera.ts`, `src/lib/view3d/view.ts`, neu `src/lib/view3d/moment.ts`
- `tests/camera.test.ts`, neu `tests/moment.test.ts`
- `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), `docs/decisions/2026-12-02-kamera-wahrzeichen/`, diese Datei, `docs/ROADMAP.md`, `AGENTS.md` (Paketliste)

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün
- Sichtprüfung mit Bildern: Türme beim Anlaufen im Bild, Läufer im Bild
- Budget an km 13,7 unter 120.000 Dreiecken, Zeichenaufrufe gemessen

## Nicht Teil des Pakets
Kamera an Wahrzeichen ohne Modell, Hamburg, Fassadenfiguren, eigene Animation am Wahrzeichen.

## Rückfragen

## Ergebnis
Umgesetzt:
- `moment.ts`: Gewicht über den km (`momentWeight`), km eines Wahrzeichens auf der Strecke (`landmarkKm`), Blickpunkt Sagrada Família ist der Jesusturm (`marksOf`, `lookAt`)
- `camera.ts`: Pose mit Höhe des Blickpunkts (`lift`), `Anchor.look` mit Ort und Gewicht, `rig.setFov` für den Blickwinkel der freien Fläche. Das Rig dreht gedämpft zum Wahrzeichen, wird flach, hebt den Blickpunkt und geht zurück. Nichts davon bei reduzierter Bewegung, in der Übersicht, in 2D und bei freier Kamera, ein weiterer Zoom des Nutzers bleibt
- `view.ts`: Wahrzeichen aus der Szene, Gewicht pro Bild, Blickpunkt in der Höhe, Tiefe und Nebel im Moment nach 180 m

Geprüft:
- Tests zuerst rot (Commit 7c4c03f), dann grün. `npm run check` 0 Fehler, `npm test` 476 grün, `npm run build` grün, `npm run e2e` 17 grün (darunter `labels.e2e.ts`, das mit 60× durch den Moment fährt)
- Rahmen im Test mit den gemessenen freien Flächen von `/dev/live`: Desktop Leinwand 1134 × 708, oben 118 und rechts 386 px verdeckt. Handy 340 × 606, oben 102 und unten 218 px verdeckt
- Sichtprüfung in `docs/decisions/2026-12-02-kamera-wahrzeichen/`, `/dev/live` Barcelona, hell und dunkel, Desktop und Handy: bei km 13,6 Kirche ganz mit Kreuz und Läufer in der freien Fläche, bei 13,85 wieder normal hinter dem Läufer
- Budget `/dev/live` Folgemodus, Dreiecke und Zeichenaufrufe:

| km | Desktop 1200 × 900 | Handy 390 × 844 |
|---|---|---|
| 13,0 (ohne Moment) | 46.734, 54 | 33.797, 36 |
| 13,5 (Anstieg) | 89.367, 89 | 77.060, 67 |
| 13,6 | 73.148, 81 | 61.177, 64 |
| 13,75 | 65.709, 71 | 60.778, 63 |
| 13,85 (Abstieg) | 97.077, 79 | 81.625, 54 |

Abweichungen vom roten Test (beide vor der Umsetzung festgelegt, dann korrigiert):
- Sprungtest: 10 m pro Bild war dreimal schneller als die schnellste Wiedergabe (60×), jetzt 4 m pro Bild und höchstens 20 m Kamerabewegung pro Bild
- Gewicht: Die Paketfassung (voll ab 250 m) passte nicht zum eigenen Rahmen ab 300 m. Danach zeigte die Sichtprüfung bei km 13,9 den Läufer hinter Häusern und am Handy hinter dem Sheet: Ende des Moments darum am Wahrzeichen statt 100 m danach. Der Rahmen-Test rechnete zuerst mit der ganzen Leinwand und war grün, obwohl HUD und Sheet Läufer und Kreuz verdeckten. Jetzt mit den freien Flächen, daraus folgt der Abstand aus dem Blickwinkel statt fester 320 m

Offen:
- **Zeichenaufrufe über 60** im Moment: Desktop bis 89, Handy bis 67, rund eine Minute lang beim echten Lauftempo. Dreiecke bleiben unter 120.000. Die Stadt sieht aus der flachen Kamera mehr Kacheln. Grobe Kacheln (400 m) machen es schlimmer (bis 141), kürzere Sicht würde die Kirche am Handy in den Nebel legen. Entscheidung für Dima, Messung auf seinem Handy in Schritt 15
- Am Handy bei km 13,75 verdecken Häuser den Läufer, nur sein Label ist zu sehen (`k13.75-handy-light.jpg`): Die Kamera steht 670 m entfernt und rund 90 m hoch, die Linie zum Läufer läuft unter den Dächern dazwischen
- Am Desktop steht der Läufer unten am Rand der Leinwand, die Leiste unten auf der Seite liegt darüber (bestand schon vorher)

## Review
Dima, 02.12.: Zeichenaufrufe im Moment (Desktop bis 89, Handy bis 67) bleiben so, bis die Messung auf seinem Handy in Schritt 15 zeigt, ob es flüssig läuft.
