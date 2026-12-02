# 047 Kamera am Wahrzeichen
Besitzer: claude
Status: in Arbeit
Branch: claude/047-kamera-wahrzeichen (von `phase-2`)
Roadmap: Phase 2, Schritt 14, offener Punkt "Im Folgemodus sind die Türme nicht zu sehen"

## Worum es geht
Im Folgemodus schaut die Kamera mit 30° auf einen Punkt am Boden. Die Türme der Sagrada Família (172,5 m) ragen oben aus dem Bild, das Modell aus 043 sieht man beim Vorbeilaufen nie. Dima hat am 02.12. zugestimmt: Kurz vor dem Wahrzeichen wird die Kamera flacher, zeigt die Türme und kehrt danach zurück.

## Entscheidungen
- **Wann:** abhängig vom km des Läufers, nicht von der Zeit. Gewicht 0 bis 350 m vor dem Wahrzeichen, steigt bis 250 m davor auf 1, bleibt 1 bis zum Wahrzeichen, fällt bis 100 m danach auf 0. Der km des Wahrzeichens ist der Punkt der Strecke, der seiner Mitte am nächsten liegt
- **Wie:** die Kamera dreht sich in Richtung Wahrzeichen, wird flach (wenige Grad über dem Boden), schaut auf einen Punkt über dem Boden und geht weiter weg. Alles mit dem Gewicht gemischt, das Drehen gedämpft wie bisher (höchstens 60° pro Sekunde)
- **Wo nicht:** bei reduzierter Bewegung, in der Übersicht, in 2D und bei freier Kamera ändert sich nichts. Zoomt Dima weiter heraus als der Moment, bleibt sein Abstand
- **Rahmen:** von 300 bis 150 m vor dem Wahrzeichen sind Läufer und Spitze des Jesusturms beide im Bild, quer und hochkant. Näher dran darf die Spitze oben herausragen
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
- Budget an km 13,7 unter 120.000 Dreiecken

## Nicht Teil des Pakets
Kamera an Wahrzeichen ohne Modell, Hamburg, Fassadenfiguren, eigene Animation am Wahrzeichen.

## Rückfragen

## Ergebnis

## Review
