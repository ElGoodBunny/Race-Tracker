# 067 Elbphilharmonie
Besitzer: claude
Status: in Arbeit
Branch: claude/067-elbphilharmonie-c2d3d3 (von `phase-2`)
Roadmap: Phase 2, offener Punkt "Hamburg-Wahrzeichen (später, optional)"

## Worum es geht
In Hamburg steht an der Kaispitze heute ein OSM-Klotz von 110 m Höhe (Weg 24981342, `height=110`). Das Legacy-Artifact hatte eine eigene Elbphilharmonie: Backsteinsockel mit welligem Glasaufbau. Nach dem Muster der Sagrada Família (Pakete 042, 043, 047) bekommt Hamburg sein Wahrzeichen als Modell, der Klotz fällt weg. Dazu der Roadmap-Punkt zu den Gebäude-Relationen mit den Rollen `outline` und `part` (Kunsthalle).

## Auftrag
1. Elbphilharmonie aus `legacy/hamburg-2026.html` (`buildLandmarks`) nach `src/lib/view3d/landmarks.ts` portieren, Form erhalten, Abweichungen im Ergebnis. Eingeschaltet über `features.landmark3d`
2. OSM-Klotz an der Stelle aus der Szene nehmen, sein Umriss wird Grundriss des Modells (wie `LANDMARK_OSM` bei der Sagrada)
3. Gebäude-Relationen mit `outline`/`part` (u. a. Kunsthalle) übernehmen, falls die Daten das hergeben. Neuer Overpass-Lauf höchstens einmal, Budget `scene.json` ≤ 800 kB gzip
4. Kamera am Wahrzeichen wie Paket 047, soweit generisch vorhanden

## Erlaubte Dateien
- `src/lib/view3d/landmarks.ts`, `src/lib/view3d/moment.ts`, `src/lib/osm.ts`, `src/styles/tokens.css` (Farben des Modells)
- `public/data/hamburg-2026/scene.json`, `public/data/hamburg-2026/trees.json` (neu erzeugt)
- `src/content/races/hamburg-2026.json` nur falls nötig
- Tests in `tests/`, `docs/decisions/2026-12-02-elbphilharmonie/`, diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün, inklusive Szenen-Budget
- Sichtprüfung `/hamburg-2026` und `/dev/live`, hell und dunkel, Desktop und Handy, Screenshots in `docs/decisions/2026-12-02-elbphilharmonie/`
- Dreiecke der Übersicht Hamburg vorher und nachher

## Nicht Teil des Pakets
- `docs/ROADMAP.md` (pflegt der Lead)
- Weitere Hamburger Wahrzeichen (Michel, Rathaus)

## Rückfragen

## Ergebnis

## Review
