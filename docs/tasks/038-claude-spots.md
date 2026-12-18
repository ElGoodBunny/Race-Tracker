# 038 Spots fertig: Zuschauer, mehrere Konfetti, Name beim Antippen
Besitzer: claude
Status: erledigt
Branch: claude/038-spots (von `phase-2`)
Roadmap: Phase 2, Schritt 11 (Spots) und der offene Punkt "Spot-Namen in der Übersicht beim Antippen" unter Schritt 10

## Worum es geht
Von Schritt 11 steht das meiste schon: Passieren mit dem Check "Spots werden wirklich passiert" (`tests/events.test.ts`), Pins, Konfetti, Meldung, "Als Nächstes" (Pakete 012, 015, 025). Es fehlen drei Dinge aus `docs/decisions/2026-11-13-3d-konzept.md`:
- Avatare der Freunde am Spot (VISION 2). `createSpectator` gibt es in `figures.ts`, in der Szene steht noch keiner
- Mehrere Konfetti gleichzeitig. Heute gibt es eins: Wer mit 60× über drei Spots springt, sieht nur das letzte
- Spot-Name in der Übersicht beim Antippen

## Entscheidungen
- **Eine Figur pro Spot, nicht vier.** Ein Spot ist der Platz eines Gasts. Wie viele Leute dort stehen, weiß die Seite nicht, vier feste Figuren würden etwas behaupten. Spots, die höchstens 50 m auseinander liegen, bilden ein Grüppchen am Fuß des ersten Pins. So entsteht ein Grüppchen genau dann, wenn sich Freunde wirklich zusammen aufstellen. Höchstens 4 Figuren pro Grüppchen
- **Aussehen aus der Spot-id**, nicht aus der Reihenfolge: Löscht jemand einen Spot, ändern sich die anderen Figuren nicht. Die Pinfarben bleiben wie sie sind
- **Nur im Folgemodus und nur in der Nähe**: Grüppchen höchstens 600 m vor oder hinter dem Läufer, höchstens 8 Figuren in der Szene. In der Übersicht wären sie kleiner als ein Pixel
- **Budget**: Eine Figur wird aus 12 Meshes auf 2 zusammengefasst (Schatten, Körper). Die Arme sind dafür fest hochgerissen
- **Kleiner als der Läufer**: Figur mit 0,8 × `figureScale`, rund 27 statt 38 Einheiten hoch
- **Hüpfen nur mit Bewegung**: Bei reduzierter Bewegung stehen sie still. Sie halten die Schleife nicht wach (`busy` bleibt beim Konfetti)
- **Konfetti**: bis zu 3 gleichzeitig, jedes am eigenen Pin
- **Antippen**: Ein Tipp höchstens 24 px neben einem Pin zeigt dessen Namen und km als Label für 4 s, auch in der Übersicht, vor dem Label des Läufers. In der Draufsicht der Rennseite setzt derselbe Tipp weiter den eigenen Spot (Paket 034), seit Paket 039 auf den km des Pins. Sonst geht der Pin vor der Strecke

## Auftrag
1. Tests zuerst, rot: Grüppchen bilden (Abstand, Höchstzahl, Nähe zum Läufer, nur Folgemodus), Aussehen aus der id, drei Konfetti bei einem Sprung über drei Spots, Treffer auf einen Pin
2. `createSpectator` mit zusammengefassten Meshes, `/dev/figures` sieht gleich aus
3. Einbau in `actors.ts`, Abbau mit den Pins
4. Mehrere Konfetti in `actors.ts`
5. Antippen in `live-stage.ts`
6. Messen: Barcelona Folgemodus an km 21,0, 40,5 und 41,4 mit 30 Spots, davon mehrere nahe beieinander. Grenze 120.000 Dreiecke und 60 Zeichenaufrufe aus Paket 036
7. Sichtprüfung hell und dunkel, Desktop und Handy, gegen `docs/reference/munich-video/frame-04.jpg`

## Erlaubte Dateien
- `src/lib/figures.ts`, `src/lib/view3d/actors.ts`, `src/lib/view3d/labels.ts`, `src/components/live-stage.ts`
- `tests/actors.test.ts`, `tests/figures.test.ts`, `tests/labels.test.ts`
- `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), diese Datei, `docs/ROADMAP.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün
- Budget aus Schritt 6 eingehalten, Werte im Ergebnis
- Sichtprüfung mit Bildern

## Nicht Teil des Pakets
Echte Avatare (Foto, Initialen), Spot ändern, km-Marken, Läufer (Schritt 9).

## Rückfragen

## Ergebnis
Umgesetzt:
- `crowds` und `spectatorLook` in `actors.ts`: eine Figur pro Spot, Gruppen bis 50 m, höchstens 4 pro Gruppe, nur im Folgemodus, höchstens 600 m vom Läufer, höchstens 8 in der Szene. Aufbau und Abbau mit den Pins und beim Farbwechsel
- `createSpectator` in `figures.ts` fasst alle Teile zu einem Mesh mit Farben pro Ecke zusammen (`bakeStatic`): 2 Meshes statt 12. Arme fest oben, die Figur hüpft
- Bis zu 3 Konfetti gleichzeitig, jedes am eigenen Pin. Ohne fliegende Stücke unsichtbar
- `pinAt` und `tap` in `labels.ts`, in `live-stage.ts` vor dem Setzen eines Spots per Tipp. Name und km für 4 s, auch in der Übersicht. In der Draufsicht der Rennseite setzt der Tipp auf einen Pin zusätzlich den eigenen Spot wie bisher, seit Paket 039 auf den km des Pins
- Dev-Hook `__live.setSpots` zum Messen mit vielen Spots

Geprüft:
- Tests zuerst rot (14 Fälle in `actors`, `figures`, `labels`), dann grün. `npm run check` 0 Fehler, `npm test` 443 grün, `npm run build` grün, `npm run e2e` 9 grün, 3D-Code weiter etwa 164 kB gzip
- **Prüfpunkt 60 Zeichenaufrufe verfehlt.** Ungünstiger Fall, zwei volle Gruppen vor dem Läufer: bis 108.138 Dreiecke (unter 120.000), aber 69 bis 81 Zeichenaufrufe statt 54 bis 57. Vorschlag in `docs/decisions/2026-11-13-3d-konzept.md`, Nachtrag 02.12.: 60 für die Stadt, Spots dazu, Entscheidung über die Messung auf Dimas Handy. Von Dima am 02.12. angenommen: die 60 gelten für die Stadt, Spots kommen dazu
- Sichtprüfung in `docs/decisions/2026-12-02-spots/`: km 21 im Folgemodus und Übersicht, hell und dunkel, Desktop 1280 × 900 und Handy 390 × 844. Figuren stehen hinter den Pins neben der Strecke, kleiner als der Läufer, in der Übersicht keine. Antippen per Playwright: vorher nur "Dima", nach dem Tipp "Deniz 21,3 km", nach 4,5 s wieder "Dima"
- Mit Bewegung, 60× über vier Spots: Meldungen "Ben passiert", "Carla passiert", "Deniz passiert" jeweils beim Überschreiten, Konfetti am Pin, keine Konsolenfehler. Ein Bild mit Konfetti in der Mitte des Fluges geprüft. Figuren beim Auftauchen in 600 m Entfernung nicht gesehen, die Kamera dreht bei 60× in Kurven nach
- `/dev/figures` nach dem Zusammenfassen (`dev-figures-hell.jpg`): Gesichter, Frisuren und Farben wie vorher, die Arme sind jetzt fest oben statt winkend
- Tipp auf einen Pin in der Draufsicht der Rennseite: in Paket 039 per Playwright nachgeprüft
- Erster Versuch stellte die Figuren außen neben den Pin, dort standen sie im Häuserblock und waren nicht zu sehen

Offen:
- Am Handy liegen Pins und Figuren bei km 21 teils unter der HUD-Leiste (Befund aus Paket 011, nicht Teil dieses Pakets)
- Aus Kameraposition hinter dem Läufer verdecken sich die Figuren einer Gruppe in der Reihe teilweise
- 60 Bilder pro Sekunde auf Dimas Handy mit Spots (Schritt 15)

## Review
