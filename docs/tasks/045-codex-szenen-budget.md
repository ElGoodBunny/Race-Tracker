# 045 Wächter für die Szenendaten
Besitzer: codex
Status: in Arbeit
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

## Review
