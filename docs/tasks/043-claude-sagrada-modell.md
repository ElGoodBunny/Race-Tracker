# 043 Sagrada Família, Modell mit Gaudís Formen
Besitzer: claude
Status: in Arbeit
Branch: claude/043-sagrada-modell (von `phase-2`)
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)

## Worum es geht
Das Modell aus Paket 042 steht richtig und hat die richtige Höhe, sieht aber billig aus: glatte achteckige Kegel auf weißen Kästen. Dima: "es sollte schon cool aussehen und nicht billig". Der Moment beim Vorbeilaufen (Kamera) ist das nächste Paket.

## Entscheidungen
- **Türme rund mit Gaudís Kontur:** unten fast zylindrisch, oben eine gebogene, spitz zulaufende Kuppe (Drehkörper mit 16 Seiten statt 8 Ecken)
- **Turmspitzen:** Apostel bunt, in den Farben der Fahnen (`--flag-1` bis `--flag-4`), so wie die Mosaik-Spitzen am Original bunt sind. Jesusturm mit Kreuz, Marienturm mit Stern (laut Wikipedia 12 Spitzen, 7 m), beide hell
- **Farbe Stein:** neuer Token `--landmark`, Sand, hell und dunkel. OSM hat `building:colour=tan`. Hebt die Kirche von den weißen Häusern ab, ohne laut zu sein
- **Dächer und Fassaden:** Hauptschiff und Querschiff mit Satteldach statt flach, Vierung und Apsis rund, an Geburts- und Passionsfassade ein steiler Giebel zwischen den Türmen
- **Ein Zeichenaufruf:** alles ein Mesh mit Farben pro Ecke, Farben aus den Tokens bei jedem Themenwechsel
- **Budget:** höchstens 8.000 Dreiecke für das Modell

## Auftrag
1. Test zuerst, rot: Farben pro Ecke, bunte Spitzen auf 8 Apostel-Türmen, Kreuz und Stern, höchste Stelle weiter 172,5 m, höchstens 8.000 Dreiecke
2. Modell in `landmarks.ts` umbauen
3. Token `--landmark` in `tokens.css`, Regel in `docs/DESIGN.md`
4. Sichtprüfung in `/dev/view3d` (flach, von Süden) hell und dunkel, gegen die Bilder aus 042. Budget an km 13,8

## Erlaubte Dateien
- `src/lib/view3d/landmarks.ts`, `tests/sagrada.test.ts`
- `src/styles/tokens.css`, `src/lib/view3d/view.ts` (Token-Liste), `src/pages/dev/view3d.astro`
- `docs/DESIGN.md` (Farbe der Stadt), `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), `docs/decisions/2026-12-02-sagrada-modell/`, diese Datei, `docs/ROADMAP.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün
- Sichtprüfung mit Bildern, erkennbar als Sagrada Família, nicht als Kegel auf Kästen
- Folgemodus an km 13,8 weiter unter 120.000 Dreiecken, Zeichenaufrufe gleich wie mit 042

## Nicht Teil des Pakets
Kamera beim Vorbeilaufen (nächstes Paket), Fassadenfiguren, Licht in der Nacht, Glorienfassade.

## Rückfragen

## Ergebnis

## Review
