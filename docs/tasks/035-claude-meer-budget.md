# 035 Strecke am Meer, Wasserstellen per Konfig, Budget
Besitzer: claude
Status: erledigt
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
Umgesetzt:
- Basislinie: `new-race.ts` mit der Barcelona-Konfig erzeugte die eingecheckte JSON bis auf `"runner": "Dima"`. Das Feld war später von Hand in die JSON gekommen und fehlte in der Konfig, der nächste Lauf hätte es gelöscht. Jetzt in der Konfig, Lauf bytegleich
- `kmNearLines` in `src/lib/course.ts`: 3 Tests mit künstlicher Küste, erst rot ("kmNearLines is not a function"), dann grün
- `scripts/sea-km.ts`: Abschnitte aus dem OSM-Cache. Barcelona bei 300 m: km 23,38 bis 24,75 (Port Vell), 26,93 bis 30,10 (Barceloneta bis Fòrum), 38,57 bis 39,12 (Port Olímpic). Drei statt einem, Grenze nicht angepasst, siehe `docs/decisions/2026-11-25-meer-abschnitt.md`
- `new-race.ts` reicht `waterKm` und `seaKm` aus der Konfig durch, Schema um `seaKm` ergänzt. Wasserstellen für Barcelona leer, im Repo gibt es dafür keine Quelle
- FAQ: "Wo läuft die Strecke am Meer?" in der Ich-Form wie die anderen Antworten, 2 Tests erst rot, dann grün. Datentest: Barcelona hat einen Abschnitt über km 27 bis 30
- Budget gemessen. Dateien mit `gzip -9`: `scene.json` 442 kB, `trees.json` 138 kB. Code aus `npm run build`: three, live-stage und scene zusammen 164 kB gzip, mit Supabase 222 kB. Dreiecke über `__live.view.stats()` auf `/barcelona-2027` bei 1280 × 800: Übersicht 382.055. Folgemodus mit `seek` alle 300 s, km aus `#hud-km` abgelesen, 44 Stellen von km 0,1 bis 42,2: 34.820 (km 29,1) bis 141.348 (km 40,5)
- **Budget im Folgemodus verfehlt** an drei Stellen: km 21,0 mit 133.993, km 40,5 mit 141.348, km 41,4 mit 122.142. Grenze 120.000. Eine erste Messung hatte Zeit und km falsch zugeordnet (`km × 273 s`), die Werte daraus sind verworfen. Beheben ist nicht Teil dieses Pakets, Roadmap-Punkt bleibt offen

Abweichungen:
- Anzeige nur im FAQ, Band in 3D und 2D zurückgestellt (Entscheidung mit Alternativen)

Geprüft:
- `npm test` 427 grün, `npm run check` 0 Fehler, `npm run e2e` 8 grün, 1 rot: `pinch.e2e.ts` "Zoom mit zwei Fingern", größter Schritt 6,50 bis 6,51 statt unter 5, bei jedem Lauf gleich. Derselbe Commit 692be31 war um 16:10 grün und ist um 17:03 rot, ebenso `phase-2` (fbfc989) ohne dieses Paket. Ursache liegt also nicht im Code, sondern in Umgebung oder Uhrzeit, noch ungeklärt. Nicht angefasst, gemeldet
- Sichtprüfung des neuen FAQ-Eintrags auf `/barcelona-2027`, hell und dunkel, Handy 390 px und Desktop 1280 px
- Nicht geprüft: 60 Bilder pro Sekunde auf Dimas Handy


## Review
