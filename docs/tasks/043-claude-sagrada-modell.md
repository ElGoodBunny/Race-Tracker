# 043 Sagrada Família, Modell mit Gaudís Formen
Besitzer: claude
Status: erledigt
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
Umgesetzt:
- `sagradaModel` und `paintModel` in `landmarks.ts`: Türme als Drehkörper mit 16 Seiten, Apostel mit bunter Knospe (Fahnenfarben 1 bis 4 reihum), Jesusturm mit Kreuz nach vier Seiten (oben 172,5 m), Marienturm mit Stern aus 12 Spitzen. Hauptschiff und Querschiff mit steilem Satteldach, Vierung und Apsis rund, Giebel an Passions- und Geburtsfassade. Die mittleren Apostel jeder Fassade 8 m höher als die äußeren
- Ein Mesh mit Farben pro Ecke, ein Material, beim Themenwechsel aus den Tokens neu gemalt. 6.224 Dreiecke
- Token `--landmark` in `tokens.css` (hell `#D9C29B`, dunkel `#6E6252`), in `VIEW_TOKENS` und in `/dev/view3d`. Regel in `docs/DESIGN.md`, Nachtrag im 3D-Konzept

Geprüft:
- Test zuerst rot (Commit 7c74a86), dann grün. `npm run check` 0 Fehler, `npm test` 465 grün, `npm run build` grün, `npm run e2e` 9 grün
- Budget `/dev/live` Folgemodus km 13,8: Desktop 1200 × 900 83.263 Dreiecke, 58 Aufrufe (042: 78.607, 58). Handy 390 × 844 68.911, 41 (042: 64.437, 41). Zeichenaufrufe gleich, unter 120.000
- Sichtprüfung in `docs/decisions/2026-12-02-sagrada-modell/`: flach aus 600 m und von Süden aus 420 m, hell und dunkel. Erkennbar als Sagrada Família: spitze runde Türme, bunte Spitzen, Kreuz über allem. Erster Wurf hatte ein flaches Dach (12 m) und wirkte wie ein Haus. Jetzt 28 m über dem Gewölbe, steil wie ein gotisches Dach

Offen:
- Im Folgemodus sieht man die Türme weiter nicht ganz, das löst das nächste Paket (Kamera beim Vorbeilaufen)
- Rennseite `/dev/live` am Handy (390 × 844) bei km 13,6 im Folgemodus, hell und dunkel, Themenwechsel auf der Seite (`live-handy-*.jpg`): Die Seite läuft mit dem neuen Token. Die Kirche selbst ist dort nicht im Bild (Kamera schaut nach unten, siehe unten). Dass die Rennseite das Modell malt, sichert ein Test: Alle Farben des Modells stehen in `VIEW_TOKENS` (Gegenprobe: ohne `landmark` rot)
- Kreuz und Stern sind im dunklen Thema nicht hell: `--building` ist dort `#434343`, dunkler als der Stein. Vor dem schwarzen Himmel bleiben sie sichtbar. Ein eigener Token wäre möglich, wenn Dima das will
- Budget-Messung 1200 × 900 und 1280 × 900 ergeben dieselben Werte (83.263, 58)

## Review
