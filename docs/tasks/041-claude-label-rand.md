# 041 Labels am Rand nicht abschneiden
Besitzer: claude
Status: erledigt
Branch: claude/041-label-rand (von `phase-2`)
Roadmap: Phase 2, Schritt 10 (Labels)

## Worum es geht
Befund aus Paket 039: Steht der Läufer nah am linken Rand, wird sein Label abgeschnitten, am Handy bei km 21 in der Übersicht und in der Draufsicht ("MA 21,0 km" statt "DIMA 21,0 km"). Das Label sitzt immer mittig über seinem Anker, auch wenn es dann über den Rand ragt. Spot-Labels haben denselben Fehler.

## Entscheidungen
- **Waagrecht ins Bild schieben**, mindestens 8 px Abstand zum Rand. In der Höhe bleibt das Label über seinem Anker und bewegt sich weiter im selben Bild mit der Figur
- **Anker außerhalb des Bildes:** keine Änderung, `placeLabels` lässt das Label weg wie bisher
- **Breiter als die Ansicht:** mittig
- Der Check "Labels kleben" (e2e) rechnet den Schub mit, sonst bleibt er bei 1 px

## Auftrag
1. Test zuerst, rot: `keepInside` für Mitte, linken und rechten Rand, Anker außerhalb, zu breites Label
2. Einbau in `createLabels` vor `placeLabels`, damit auch die Überdeckung mit der verschobenen Box geprüft wird
3. e2e-Messung anpassen
4. Sichtprüfung am Handy bei km 21 in Übersicht und Draufsicht, Desktop wie vorher

## Erlaubte Dateien
- `src/lib/view3d/labels.ts`, `tests/labels.test.ts`, `e2e/labels.e2e.ts`
- diese Datei, `docs/decisions/2026-12-02-label-rand/`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün
- Läufer-Label am Handy bei km 21 vollständig zu sehen

## Nicht Teil des Pakets
Labels unter dem HUD (Befund aus Paket 011), Labels am oberen oder unteren Rand.

## Rückfragen

## Ergebnis
Umgesetzt:
- `keepInside(x, w, width)` und `EDGE_PX = 8` in `labels.ts`. In `createLabels` werden alle Boxen vor `placeLabels` waagrecht ins Bild geschoben, also auch die Überdeckung mit der verschobenen Box geprüft. Gilt für Läufer, Spots und km-Marken
- `e2e/labels.e2e.ts` rechnet den Schub in der Abweichung mit

Geprüft:
- Test zuerst rot (4 Fälle), dann grün. `npm run check` 0 Fehler, `npm test` 451 grün, `npm run build` grün, `npm run e2e` 9 grün, "Labels kleben" weiter höchstens 1 px
- Sichtprüfung in `docs/decisions/2026-12-02-label-rand/`: km 20,96 mit Spots, Übersicht und Draufsicht, hell und dunkel, Desktop und Handy. Am Handy jetzt "DIMA 21,0 km · 4:49 /km" ganz zu sehen, 8 px vom linken Rand. Desktop unverändert

Offen:
- Ob das Label beim schnellen Drehen am Rand flackert, nur über den e2e-Check abgedeckt, nicht von Hand angesehen

## Review
