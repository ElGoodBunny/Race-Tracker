# 035 Strecke am Meer, Wasserstellen per Konfig, Budget
Besitzer: claude
Status: in Arbeit
Branch: claude/035-meer
Roadmap: Phase 3, alle drei Punkte

## Worum es geht
Phase 3 der Roadmap: Ein neues Rennen soll in 10 Minuten stehen, Barcelona soll ins Budget passen, und der Abschnitt am Meer (laut Roadmap km 27 bis 30) soll sichtbar sein. Basis ist `claude/pakete-abschluss`, das vorher nach `phase-2` gehört.

## Auftrag
1. Basislinie: `scripts/new-race.ts` mit der unveränderten Barcelona-Konfig erzeugt genau die eingecheckte Rennen-JSON
2. Meer-Abschnitte: reine Funktion in `src/lib/course.ts`, Test zuerst mit einer künstlichen Küstenlinie. Gemessen gegen die rohen `coastline`-Wege aus dem OSM-Cache, nicht gegen die Meerfläche in `scene.json` (die ist am Rand des Ladebereichs geschlossen). Grenze 300 m, Zahlen melden statt die Grenze anzupassen
3. Die Abschnitte landen über die Konfig in `scripts/races/` in der Rennen-JSON, sonst löscht sie der nächste Lauf
4. Wasserstellen: `waterKm` aus der Konfig durchreichen. Für Barcelona gibt es im Repo keine Quelle, deshalb bleibt die Liste leer
5. Anzeige: kleinste Lesart von "hervorheben", Alternativen in `docs/decisions/`
6. Budget neu messen: `scene.json` und `trees.json` gzip (800 und 200 kB), 3D-Bundle (250 kB), Dreiecke in Übersicht und Folgemodus (400.000 und 120.000)

## Erlaubte Dateien
- `src/lib/course.ts`, `tests/course.test.ts`, `src/content.config.ts`
- `scripts/new-race.ts`, `scripts/races/barcelona-2027.json`, `scripts/sea-km.ts` (neu)
- `src/content/races/barcelona-2027.json`
- Anzeige: Dateien in `src/components/`, die die Rennen-JSON zeigen
- `docs/decisions/<neu>-meer-abschnitt.md`, diese Datei, `AGENTS.md`, `docs/ROADMAP.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün, neuer Test erst rot, dann grün
- Meer-Abschnitt für Barcelona mit Zahlen im Ergebnis
- Budgetwerte mit Messweg im Ergebnis
- Sichtprüfung hell und dunkel, Desktop und Handy, falls sich etwas Sichtbares ändert

## Nicht Teil des Pakets
- 60 Bilder pro Sekunde auf Dimas Handy (geht nur am Gerät)
- Sagrada Família und weiterer 3D-Feinschliff (bis zum Live-Einsatz zurückgestellt)
- Neuer Overpass-Abruf

## Rückfragen

## Ergebnis

## Review
