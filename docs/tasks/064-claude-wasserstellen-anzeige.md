# 064 Wasserstellen sichtbar
Besitzer: claude
Status: in Arbeit
Branch: claude/064-wasserstellen-anzeige-836011
Roadmap: Phase 3, Wasserstellen per Konfig (Folge von 035 und 061)

## Worum es geht
Paket 061 hat die 15 Verpflegungsstellen für Barcelona in `waterKm` eingetragen. Die Seite nennt sie bisher nur im FAQ, und dort reiht der Satz Dezimalkommas mit Listenkommas ("bei km 5,0, 7,5, 10,0, …"). Die Stellen sollen in der 2D-Karte und in der 3D-Ansicht zu sehen sein.

## Auftrag
1. FAQ (Entscheidung Lead zu Rückfrage 061/3): Liste mit Semikolon trennen, ganze km ohne ",0": "bei km 5; 7,5; 10; …; 37,5 und 40". Einzelwert ebenso ("bei km 5"). Seestrecken-Satz: gleiche Zahlenregel prüfen. Test zuerst
2. 2D-Karte (Ersatz ohne WebGL): Wasserstellen als kleine Marker an der Strecke, Token-Farben, hell und dunkel
3. 3D: Wasserstellen dezent an der Strecke, passend zu `docs/VISION.md` und den Referenzbildern. Instancing, Folgemodus höchstens 120.000 Dreiecke. Beschriftung nur, wenn sie zur Label-Logik passt (008, 041)
4. Optional: "Als Nächstes" nennt die nächste Wasserstelle, nur ohne neue Felder und wenn klein, sonst Rückfrage

Nur `waterKm` aus den Rennendaten, nichts erfinden.

## Erlaubte Dateien
- `src/lib/live/faq.ts`, `tests/faq.test.ts`
- `src/components/CourseMap.astro`, `src/components/course-map.ts`
- `src/lib/view3d/` (neue Datei für die Wasserstellen, `view.ts` zum Einhängen, `geometry.ts` falls nötig), Tests dazu in `tests/`
- Durchreichen von `waterKm` wie bei `seaKm`: `src/pages/[race].astro`, `src/pages/dev/live.astro`, `src/components/LiveStage.astro`, eine Typzeile in `src/components/live-stage.ts`
- `docs/decisions/<datum>-wasserstellen-anzeige.md` und Ordner mit Screenshots, diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün
- Sichtprüfung `/barcelona-2027` und `/dev/live`: Screenshots hell und dunkel, Desktop und Handy, JPEG Q80 höchstens 1200 px in `docs/decisions/<datum>-wasserstellen-anzeige/`

## Nicht Teil des Pakets
- Art der Stelle (Basis, Komplett, Gel, Obst): braucht ein Schemafeld (Rückfrage 061/2)
- Änderungen an `waterKm` selbst

## Rückfragen

## Ergebnis

## Review
