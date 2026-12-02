# 059 Laufanimation passt zum Tempo
Besitzer: claude
Status: in Arbeit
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

## Ergebnis

## Review
