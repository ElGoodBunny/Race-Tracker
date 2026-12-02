# 042 Sagrada Família als Wahrzeichen
Besitzer: claude
Status: erledigt
Branch: claude/042-sagrada (von `phase-2`)
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)

## Worum es geht
Die Sagrada Família steht in der Szene als OSM-Klotz von 30 m (Pauschale für Kirchen, OSM kennt keine Höhe und keine Gebäudeteile). Damit ist sie nicht höher als das Eixample. Prüfpunkt aus der Roadmap: ein Gebäude, kein doppeltes. Die Strecke führt bei km 13,9 in 73 m Abstand vorbei.

## Befund
- In OSM ist sie die Relation 9194723 (`building=church`, Multipolygon). Ihre äußeren Ringe werden in `scene.json` zu 9 Gebäuden mit 30 m: die Kirche (119 × 103 m), 6 Stützen an der Passionsfassade im Südwesten und 2 kleine Teile im Osten
- Der Rohdaten-Cache von `scripts/fetch-osm.ts` liegt im Hauptordner unter `.cache/osm/barcelona-2027/`. Die Szene lässt sich daraus ohne Netz neu bauen

## Entscheidungen
- **OSM-Klotz beim Bauen der Szene auslassen**, wie im Konzept vorgesehen (`osmToScene`, Liste von OSM-ids). Die Szene wird aus dem Cache neu gebaut, ohne Overpass
- **Nur Rennen mit Modell:** Hamburg hat einen Eintrag `landmark3d.elbphilharmonie` ohne Modell. Dort fällt nichts weg
- **Modell klein halten:** Grundriss aus dem OSM-Umriss der Kirche, darauf die Türme, alles in einem Mesh mit der Gebäudefarbe aus den Tokens. Kein allgemeines System für Wahrzeichen
- **Zahlen aus einer Quelle:** Höhen und welche Türme am Renntag stehen, aus einem Abruf (Wikipedia), mit Datum in der Entscheidung. Lage der Türme aus den Achsen des Umrisses, als Näherung gekennzeichnet

## Auftrag
1. Ein Abruf der Turmhöhen (Wikipedia, Artikel "Sagrada Família"). Kein weiteres Netz
2. Test zuerst, rot: `osmToScene` lässt die ausgeschlossene Relation mit allen Ringen aus. Szene Barcelona hat genau 9 Gebäude weniger, Hamburg gleich viele
3. Szene aus dem Cache neu bauen, Unterschied prüfen
4. Modell in `scene.ts` oder eigener Datei unter `src/lib/view3d/`, Test auf Höhe und Lage
5. Sichtprüfung: Folgemodus an km 13,9, Übersicht, 2D, hell und dunkel, Desktop und Handy. Budget vorher und nachher

## Erlaubte Dateien
- `src/lib/osm.ts`, `scripts/fetch-osm.ts`, `src/lib/view3d/` (neue Datei für das Modell, Einbau in `scene.ts`/`view.ts`)
- `src/content/races/barcelona-2027.json` (Eintrag `landmark3d`), `public/data/barcelona-2027/scene.json`
- `tests/` (neue Fälle)
- diese Datei, `docs/ROADMAP.md`, `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), `docs/decisions/2026-12-02-sagrada/`
- `.cache/osm/` in diesem Ordner (Kopie des Caches, nicht im Repo)
- nachträglich: `tests/geometry.test.ts` (festgeschriebene Zahl der Gebäude), `src/pages/dev/view3d.astro` (Wahrzeichen und flache Ansicht, nur Entwicklung)

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün
- Sichtprüfung: ein Gebäude, kein doppeltes. Höher als das Eixample
- Budget im Folgemodus an km 13,9 unter 120.000 Dreiecken, Zeichenaufrufe vorher und nachher

## Nicht Teil des Pakets
Elbphilharmonie (Hamburg, später), Details wie Fassadenfiguren, Kreuze, Farben der Turmspitzen.

## Rückfragen

## Ergebnis
Umgesetzt:
- `osmToScene` lässt Wahrzeichen mit Modell aus (`LANDMARK_OSM`, `landmarkOsm` in `osm.ts`) und legt den größten Umriss unter `landmarks` in die Szene. `packScene` und `unpackScene` tragen das Feld mit. `fetch-osm.ts` nimmt die Wahrzeichen aus `course.features.landmark3d`
- `barcelona-2027.json` hat `landmark3d.sagrada-familia`. `scene.json` aus dem Cache neu gebaut: 22.480 statt 22.489 Gebäude
- Modell in `src/lib/view3d/landmarks.ts` (`sagradaParts`, `sagradaGeometry`, `createLandmarks`), als Ebene in `view.ts`. Auch in `/dev/view3d`, dort mit der Ansicht "Sagrada Família flach"
- Zahlen, Quelle und Näherungen im Nachtrag 02.12. in `docs/decisions/2026-11-13-3d-konzept.md`

Geprüft:
- Tests zuerst rot (Ausschluss, Daten Barcelona, Modell), dann grün. `npm run check` 0 Fehler, `npm test` 462 grün, `npm run build` grün, `npm run e2e` 9 grün
- Neubau ohne Netz: alle 5 Teile aus dem Cache, ohne Änderung byte-gleich, mit Änderung 9 Gebäude weniger. Hamburg unverändert (Test)
- Budget Folgemodus km 13,8: Desktop 78.607 Dreiecke, 58 Aufrufe (vorher 77.251, 57). Handy 64.437, 41 (vorher 62.956, 40)
- Sichtprüfung in `docs/decisions/2026-12-02-sagrada/`: von der Seite und von Süden ein Gebäude, kein doppeltes, hell und dunkel, die Farben folgen dem Thema

Offen:
- Im Folgemodus auf der Rennseite sieht man die Türme nicht: Die Kamera schaut 30° nach unten, die Türme ragen oben aus dem Bild. Bei km 13,85 liegt die Kirche am Desktop unter dem Panel. In der Übersicht ist der Jesusturm ein feiner Strich, in der Draufsicht steht der Läufer davor. Ob die Kamera an Wahrzeichen anders schauen soll, ist eine Entscheidung für Dima
- Höhen von Apostel-, Evangelisten- und Marienturm sind geschätzt, Wikipedia nennt sie nicht
- Elbphilharmonie (Hamburg) hat weiter kein Modell

## Review
