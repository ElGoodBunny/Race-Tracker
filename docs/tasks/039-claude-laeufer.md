# 039 Läufer in der Übersicht: 40 px und vor dem Streckenband
Besitzer: claude
Status: review
Branch: claude/039-laeufer (auf `claude/038-spots`)
Roadmap: Phase 2, Schritt 9 (Läufer)

## Worum es geht
Zwei Befunde aus Paket 011, beide gegen den Prüfpunkt von Schritt 9 ("In der Übersicht ist der Läufer mindestens 40 px hoch und fällt zuerst auf"):
- Der Läufer war in der Übersicht von Fuß bis Scheitel 26 bis 27 px hoch statt 40
- Das Streckenband lag in der Übersicht über dem Läufer

## Ursachen
- **Größe:** `figureScale` rechnet 40 px für eine Figur, die man von der Seite sieht. In der Übersicht schaut die Kamera mit 50° von oben, eine stehende Figur wird dadurch um cos(50°) = 0,64 kürzer: 40 × 0,64 = 26 px
- **Band:** three.js sortiert nach der Reihenfolge der innersten `Group`. Die Figuren-Ebene hatte 6, der Läufer selbst ist aber eine eigene `Group` mit 0. Damit kam er vor dem Band (4,5) dran, das aus der Ferne ohne Tiefentest gezeichnet wird. Pins und Zuschauer hatten denselben Fehler. Nachgesehen in der Renderliste von three.js

## Auftrag
1. Tests zuerst, rot: Größe auf dem Bildschirm bei der Neigung der Übersicht, Reihenfolge aller Gruppen der Figuren
2. `figureScale` bekommt die Neigung. Steiler als die Übersicht bleibt es bei der Größe der Übersicht, beim Blick senkrecht von oben würde er sonst endlos groß
3. Alle Gruppen in den Figuren bekommen die Reihenfolge der Ebene
4. Messen und Sichtprüfung

## Erlaubte Dateien
- `src/lib/view3d/camera.ts`, `src/lib/view3d/view.ts`, `src/lib/view3d/actors.ts`
- `tests/camera.test.ts`, `tests/actors.test.ts`
- diese Datei, `docs/ROADMAP.md`, `docs/decisions/2026-12-02-laeufer/`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün
- Läufer in der Übersicht an jeder gemessenen Stelle mindestens 40 px, Desktop und Handy
- Sichtprüfung: Band unter dem Läufer, Folgemodus unverändert

## Nicht Teil des Pakets
Startnummer als Textur (nur Hamburg hat eine), Pins in der Übersicht (bleiben bei 24 px nach `pinScale`, von oben gesehen kleiner, der Läufer soll ohnehin zuerst auffallen).

## Rückfragen

## Ergebnis
Umgesetzt:
- `figureScale(dist, viewportH, tilt)` teilt durch cos(Neigung), höchstens durch cos(50°). Im Folgemodus bleibt es bei 0,55
- `ordered` in `actors.ts` setzt die Reihenfolge 6 auf jede Gruppe in Läufer, Pins und Zuschauern

Geprüft:
- Beide Tests zuerst rot, dann grün. `npm run check` 0 Fehler, `npm test` 445 grün, `npm run build` grün, `npm run e2e` 9 grün
- Gemessen auf `/dev/live` Barcelona in der Übersicht, Länge der Figur von Fuß bis Scheitel auf dem Bildschirm: Desktop 1280 × 800 an km 1, 6, 12, 18, 21, 25, 30, 36, 41 zwischen 40,0 und 44,1 px, Handy 390 × 844 an km 1, 12, 21, 30, 41 zwischen 41,0 und 43,1 px. Vorher 26 bis 27 px (Paket 011)
- Am Bildrand steht die Figur perspektivisch schräg, nur die Höhe gemessen ergab dort 37,7 px bei 40,1 px Länge. Eine zusätzliche Korrektur über die echte Projektion habe ich gebaut, gemessen, dass sie nie greift, und wieder entfernt
- Renderliste in three.js nachgesehen: vorher Läufer mit Gruppenreihenfolge 0 vor dem Band, jetzt 6 danach
- Sichtprüfung in `docs/decisions/2026-12-02-laeufer/`: km 12 Folgemodus und Übersicht, hell und dunkel, Desktop und Handy. Band liegt unter dem Läufer, der Läufer fällt in der Übersicht als Erstes auf. Folgemodus wie vorher

Offen:
- Startnummer als Textur auf dem Shirt (Hamburg)
- "Laufanimation passt zum Tempo" nicht neu geprüft, unverändert aus der Kadenz
- Pins stehen in der Übersicht etwas weiter neben der Strecke, weil ihr Abstand vom größeren Läufer abhängt (`pinOffset`)

## Review
