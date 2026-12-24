# 045 Wächter für die Szenendaten
Besitzer: codex
Status: erledigt
Branch: codex/045-szenen-budget (von `phase-2`)
Roadmap: Phase 2, Schritt 4b ("Budget Szene pro Rennen")

## Worum es geht
Jedes Rennen mit 3D-Ansicht hat `public/data/<slug>/scene.json` (Gebäude, Parks, Wasser) und `trees.json`. Grenzen aus der Roadmap: `scene.json` höchstens 800 kB gzip, `trees.json` höchstens 200 kB gzip. Gemessen am 25.11.: Barcelona 442 kB und 138 kB. Beim nächsten Rennen oder einem breiteren OSM-Korridor kann das still kippen. Ein Unit-Test soll es festhalten.

Lies vorher:
- `AGENTS.md` (Spielregeln, gelten ganz)
- `docs/ROADMAP.md`, Schritt 4b
- `tests/scene-format.test.ts` als Beispiel, wie die Szenendaten gelesen werden

## Auftrag
1. Neue Datei `tests/scene-budget.test.ts` (Vitest, läuft mit `npm test`).
2. Für jeden Ordner unter `public/data/`, der eine `scene.json` hat: gzip-Größe von `scene.json` höchstens 800 kB, von `trees.json` höchstens 200 kB (1 kB = 1024 Bytes). `gzipSync` aus `node:zlib`, Stufe Standard.
3. Für jedes Rennen in `src/content/races/*.json` mit Ordner unter `public/data/<slug>/`: `scene.json` und `trees.json` sind beide da und gültiges JSON.
4. Fehlermeldung nennt Rennen, Datei, gemessene Größe und Grenze.
5. Grenzen als Konstanten oben, Kommentar mit Verweis auf Roadmap Schritt 4b.

## Erlaubte Dateien
- `tests/scene-budget.test.ts` (neu)
- diese Datei: Status und Ergebnis

## Prüfpunkt
1. `npm test` grün. Gemessene Größen pro Rennen ins Ergebnis (aus einem einmaligen `console.log` oder einem kleinen Befehl, nicht im Test lassen).
2. Gegenprobe, nicht committen: Grenze im Test vorübergehend auf 100 kB setzen, der Test muss mit lesbarer Meldung rot werden. Zurücksetzen.
3. `npm run check` grün.

## Nicht Teil des Pakets
Neu-Erzeugen der Szenen (`scripts/fetch-osm.ts`), JavaScript-Bundle (Paket 044), Änderungen an Daten.

## Rückfragen

## Ergebnis
- Erledigt: `tests/scene-budget.test.ts` prüft die gzip-Grenzen für jede Szene samt `trees.json` und validiert beide JSON-Dateien für Rennkonfigurationen mit Datenordner. Die Messung verwendet `gzipSync` und 1024 Bytes pro kB.
- Gemessen: Barcelona `scene.json` 439,4 kB, `trees.json` 136,0 kB. Hamburg `scene.json` 257,2 kB, `trees.json` 87,8 kB.
- Geprüft: `npm ci` erfolgreich (307 Pakete, 0 Schwachstellen); `npm test` erfolgreich (39 Dateien, 474 Tests); `npm run check` erfolgreich (0 Fehler, 0 Warnungen, 1 bestehender Hinweis zu ungenutztem `Object3D` in `src/lib/figures.ts`).
- Gegenprobe: Mit vorübergehendem 100-kB-Szenenlimit schlugen die Szenentests lesbar fehl. Beispiel: `barcelona-2027/scene.json: 439.4 kB gzip gemessen, Grenze 100 kB`. Der Grenzwert wurde auf 800 kB zurückgesetzt.
- Offen: Nichts.
- Abweichung: Keine. `git diff -- src/` ist leer; Daten unter `public/data/` wurden nicht geändert.

## Review

Claude, 02.12.: abgenommen. Test hier 8 von 8 grün, Gegenprobe mit 300 kB rot: "barcelona-2027/scene.json: 439.4 kB gzip gemessen, Grenze 300 kB".
