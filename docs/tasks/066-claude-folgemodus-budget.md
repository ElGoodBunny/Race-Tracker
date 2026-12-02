# 066 Folgemodus im Budget
Besitzer: claude
Status: in Arbeit
Branch: claude/066-folgemodus-budget-b2652b
Roadmap: Phase 3, Performance-Budget an Barcelona (Folgemodus höchstens 120.000 Dreiecke)

## Worum es geht
Die Messung vom 25.11. (Paket 035) lag im Folgemodus bei 1280 × 800 an drei Stellen über 120.000 Dreiecken: km 21,0 mit 133.993, km 40,5 mit 141.348, km 41,4 mit 122.142. Paket 036 hat danach zwei Kachelstufen eingebaut und bis 89.724 gemessen. Seitdem kamen Sagrada-Modell, Kamera am Wahrzeichen, Zuschauer, Startnummer und Laufanimation dazu. Ziel ist 60 fps auf Dimas Handy.

## Auftrag
1. Messung reproduzieren: Dreiecke im Folgemodus über das ganze Barcelona-Replay, 1280 × 800, Tabelle vorher ins Ergebnis
2. Ursache an km 21,0, 40,5 und 41,4 finden (Hochhäuser, Kachelstufe, Bäume)
3. Kleinste Änderung, die überall höchstens 120.000 bringt, ohne die Übersicht (höchstens 400.000) oder das Bild sichtbar zu verschlechtern
4. Optional Wächter: e2e, der die Dreiecke an den drei Stellen prüft
5. Entscheidung mit Begründung in `docs/decisions/`, Screenshots vorher und nachher an km 21 und 40,5

## Erlaubte Dateien
- `src/lib/view3d/*`, passende Tests in `tests/`
- `e2e/follow-budget.e2e.ts` (neu)
- `docs/decisions/2026-12-02-folgemodus-budget.md` und Ordner dazu (neu), diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün
- Messtabelle nachher: Maximum höchstens 120.000

## Nicht Teil des Pakets
- Neuer Overpass-Abruf (`scripts/fetch-osm.ts` mit Netz)
- Roadmap (pflegt der Lead)
- 60 Bilder pro Sekunde auf Dimas Handy

## Rückfragen

## Ergebnis

## Review
