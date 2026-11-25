# 036 Feinere Kacheln im Folgemodus
Besitzer: claude
Status: in Arbeit
Branch: claude/036-kacheln (auf `claude/035-meer`)
Roadmap: Phase 3, Performance-Budget an Barcelona

## Worum es geht
Paket 035 hat gemessen: Im Folgemodus liegt Barcelona an mehreren Stellen über 120.000 Dreiecken (km 21,0 mit 133.993, km 40,5 mit 141.348). Bis zu 109.000 davon sind Gebäude in 15 bis 16 großen Kacheln von 400 m. Eine Kachel wird ganz gezeichnet, sobald ein Zipfel im Bild liegt. Kacheln von 200 m kommen im Folgemodus auf höchstens 88.256, brauchen in der Übersicht aber 612 statt höchstens 200 Zeichenaufrufe. 300 m: 108.805 und 308. Nebel ab 1.100 statt 1.400 m allein: 124.333.

## Auftrag
1. Basislinie: Übersicht (Dreiecke, Zeichenaufrufe) auf der Rennseite mit 400 m messen, Folgemodus dicht (alle 150 m) über die ganze Strecke, Desktop und Handy, dazu Hamburg
2. Größe der Gebäudepuffer loggen, bevor eine zweite Stufe Speicher kostet
3. Test zuerst: Die 200-m-Zellen teilen jede 400-m-Kachel auf, jedes Gebäude genau einmal, gleiche Dreieckssumme
4. Zwei Stufen: 400 m für die Übersicht wie bisher, 200-m-Zellen im Folgemodus, Wechsel in `setDistance` nach gemessener Kameraentfernung
5. Neu messen wie in 1. Übersicht muss gleich bleiben. Reicht es im Folgemodus nicht für höchstens 60 Zeichenaufrufe, melden und die Grenze in `docs/decisions/` entscheiden, nicht an Größen drehen

## Erlaubte Dateien
- `src/lib/view3d/geometry.ts`, `src/lib/view3d/scene.ts`, `tests/geometry.test.ts`
- `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), diese Datei, `AGENTS.md`, `docs/ROADMAP.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün (bis auf den Pinch-Befund aus 035, Wert vorher und nachher vergleichen)
- Folgemodus Barcelona und Hamburg höchstens 120.000 Dreiecke und 60 Zeichenaufrufe an jeder gemessenen Stelle, Übersicht unverändert
- Sichtprüfung: kein Aufpoppen von Gebäuden beim Wechsel der Stufe, hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
60 Bilder pro Sekunde auf Dimas Handy. Der Pinch-Befund.

## Rückfragen

## Ergebnis

## Review
