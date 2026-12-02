# 053 Abschnitte am Meer im Streckenband
Besitzer: claude
Status: in Arbeit
Branch: claude/053-meer-band-7a8135
Roadmap: Phase 3, "Strecke am Meer", Rest "Offen: Band in 3D und 2D"

## Worum es geht
Paket 035 hat die Abschnitte am Meer gemessen (`seaKm` in der Rennen-JSON, Barcelona: km 23,38 bis 24,75, 26,93 bis 30,10, 38,57 bis 39,12) und nur im FAQ genannt. Die Alternative aus `docs/decisions/2026-11-25-meer-abschnitt.md` war ein eigener Ton im Streckenband in 3D und 2D. Das Band trägt schon zwei Farben (gelaufen, offen), deshalb darf die Markierung die Bandfarbe nicht ersetzen.

## Auftrag
1. Reine Funktion in `src/lib/view3d/geometry.ts`, die die Strecke an den `seaKm`-Grenzen genau schneidet (Grenzen liegen zwischen Routenpunkten). Test zuerst
2. 3D: eigene Ebene für die Markierung unter dem Band, gleiche Mindestbreite auf dem Bildschirm und gleicher Wechsel "über den Häusern" wie das Band. Farbe nur über `setColors`, Token in `VIEW_TOKENS`
3. `seaKm` bis zur Ansicht durchreichen: `[race].astro`, `LiveStage.astro`, `live-stage.ts`, `dev/live.astro`, `dev/view3d.astro`
4. 2D: dieselbe Form und Farbe in `CourseMap.astro`, statisch beim Build
5. Gestaltung mit Begründung in `docs/decisions/`, keine erfundenen Labels, hell und dunkel
6. Budget: Bundle- und Dreieckswächter bleiben grün

## Erlaubte Dateien
- `src/lib/view3d/geometry.ts`, `src/lib/view3d/scene.ts`, `src/lib/view3d/view.ts`
- `tests/geometry.test.ts`, `tests/scene.test.ts`, neue Tests in `tests/`
- `src/components/CourseMap.astro`, `src/components/LiveStage.astro`, `src/components/live-stage.ts`
- `src/pages/[race].astro`, `src/pages/dev/live.astro`, `src/pages/dev/view3d.astro`
- `src/styles/tokens.css` nur nach Freigabe (siehe Rückfragen)
- `docs/decisions/2026-12-02-meer-band.md` (neu) mit Bildern in `docs/decisions/2026-12-02-meer-band/`
- diese Datei

## Prüfpunkt
- Geometrietest erst rot, dann grün: Grenzen genau bei `seaKm`, Länge passt, Bereiche werden auf die Strecke begrenzt, leeres `seaKm` gibt nichts
- Kontrasttest: Markierung mindestens 3:1 gegen den Boden in 3D und gegen Land und Wasser in 2D, hell und dunkel
- `npm run check`, `npm test`, `npm run e2e` grün (inkl. `theme.e2e.ts`, Bundle-Wächter), `tests/scene-budget.test.ts` grün
- Dreiecke im Folgemodus bei km 38,6 bis 39,1 gemessen
- Sichtprüfung `/dev/live?race=barcelona-2027` und `/barcelona-2027`, hell und dunkel, Desktop und Handy, gegen `docs/reference/munich-video/`

## Nicht Teil des Pakets
- Ortsangabe im Panel, Eintrag in "Als Nächstes"
- Änderungen an `docs/DESIGN.md` (Vorschlag steht im Ergebnis, der Lead trägt ihn ein)
- Budget im Folgemodus an anderen Stellen (Paket 035)

## Rückfragen

## Ergebnis

## Review
