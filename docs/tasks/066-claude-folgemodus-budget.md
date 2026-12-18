# 066 Folgemodus im Budget
Besitzer: claude
Status: erledigt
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
**Schon erledigt durch Paket 036.** Der Auftrag ging von der Messung vom 25.11. (Paket 035) aus. Danach hat 036 (Commit `c830de1`, in `phase-2`) im Folgemodus 200-m-Zellen statt ganzer 400-m-Kacheln eingeführt. Die Messung heute auf Stand `9cd9410` zeigt keine Stelle über 120.000. Deshalb keine Änderung am Code, Entscheidung in `docs/decisions/2026-12-02-folgemodus-budget.md`.

Messweg: `/barcelona-2027`, gebauter Stand (`astro preview`), Chrome headless mit Metal, 1280 × 800, `__live.pause()`, `setMode("follow")`, `__live.seek(t)`, 1,8 s warten, `view.render()`, `view.stats()`.

Messung (vorher gleich nachher, kein Code geändert), alle 300 s wie in 035:

| t (s) | km | Dreiecke | Aufrufe |
| --- | --- | --- | --- |
| 0 | 0,00 | 63.664 | 54 |
| 300 | 1,01 | 68.992 | 56 |
| 600 | 1,97 | 70.468 | 49 |
| 900 | 2,95 | 62.537 | 55 |
| 1200 | 3,95 | 61.159 | 53 |
| 1500 | 4,95 | 58.128 | 44 |
| 1800 | 5,93 | 61.806 | 56 |
| 2100 | 6,93 | 61.037 | 54 |
| 2400 | 7,96 | 72.975 | 55 |
| 2700 | 8,96 | 55.369 | 52 |
| 3000 | 9,97 | 47.270 | 44 |
| 3300 | 11,04 | 68.291 | 47 |
| 3600 | 12,05 | 69.499 | 54 |
| 3900 | 13,06 | 44.378 | 54 |
| 4200 | 14,07 | 78.613 | 54 |
| 4500 | 15,02 | 61.115 | 53 |
| 4800 | 16,02 | 47.936 | 50 |
| 5100 | 17,01 | 63.210 | 52 |
| 5400 | 17,97 | 65.905 | 52 |
| 5700 | 18,94 | 86.696 | 56 |
| 6000 | 19,96 | 59.267 | 51 |
| 6300 | 20,95 | 82.260 | 53 |
| 6600 | 21,99 | 54.329 | 41 |
| 6900 | 23,00 | 45.025 | 40 |
| 7200 | 24,01 | 53.983 | 50 |
| 7500 | 25,03 | 41.131 | 48 |
| 7800 | 26,03 | 74.673 | 54 |
| 8100 | 27,04 | 43.162 | 34 |
| 8400 | 28,04 | 42.534 | 39 |
| 8700 | 29,01 | 32.537 | 36 |
| 9000 | 29,99 | 30.716 | 49 |
| 9300 | 30,95 | 44.709 | 50 |
| 9600 | 31,93 | 69.463 | 54 |
| 9900 | 32,89 | 84.318 | 55 |
| 10200 | 33,87 | 64.065 | 51 |
| 10500 | 34,78 | 40.676 | 43 |
| 10800 | 35,77 | 47.636 | 47 |
| 11100 | 36,74 | 66.321 | 51 |
| 11400 | 37,69 | 64.974 | 50 |
| 11700 | 38,57 | 49.357 | 36 |
| 12000 | 39,49 | 78.633 | 49 |
| 12300 | 40,42 | 88.088 | 53 |
| 12600 | 41,33 | 70.204 | 56 |

Weitere Messungen:
- Alle 45 s, 286 Stellen: 26.481 bis 89.642 (km 13,87), keine über 120.000. Die drei Stellen von damals: km 20,95 76.263, km 40,51 89.015, km 41,33 70.204
- Moment vor der Sagrada Família (Paket 047), km 13,2 bis 14,03 alle 10 s mit 5 s Wartezeit, Kamera bis 378 m (Desktop) und 672 m (Handy): Desktop bis 92.661 und 84 Aufrufe, Handy 390 × 844 bis 65.021 und 62 Aufrufe
- Handy 390 × 844, alle 150 s, 86 Stellen: bis 70.325, bis 60 Aufrufe
- Übersicht 1280 × 800: 387.387 Dreiecke, 188 Aufrufe (035: 382.055, Zuwachs durch das Sagrada-Modell)

Ursache damals: ganze 400-m-Kacheln im Bild, nicht Hochhäuser oder Bäume (Bäume nur bis 300 m Kameraabstand, höchstens 1.600).

Wächter: `e2e/follow-budget.e2e.ts` prüft km 21,0, 40,5, 41,4 und 13,83 (Moment) auf höchstens 120.000. Lauf: 75.987, 88.018, 68.117, 92.195. Gegenprobe mit Grenze 70.000 rot: "km 21: 75987 Dreiecke, Grenze 70000", zurückgesetzt.

Bilder (Stand heute, kein Vorher/Nachher, da kein Code geändert): `docs/decisions/2026-12-02-folgemodus-budget/`, km 21 und 40,5, hell und dunkel.

Abweichungen: Punkt 3 (Änderung) entfällt, weil die Grenze schon gehalten wird.

Geprüft: `npm test` 587 grün, `npm run check` 0 Fehler. `npm run e2e` 22 grün, darin der neue Wächter.

Nicht geprüft: 60 Bilder pro Sekunde auf Dimas Handy.

## Review
Claude, 02.12.: abgenommen. Im gemeinsamen e2e mit echter `.env`: km 21 77.247, km 40,5 89.278, km 41,4 69.377, km 13,83 93.455 Dreiecke.
