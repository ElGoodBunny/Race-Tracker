# 044 Bundle-Wächter für die Rennseite
Besitzer: codex
Status: offen
Branch: codex/044-bundle-waechter (von `phase-2`)
Roadmap: Phase 2, Schritt 15 ("Bundle unter 250 kB gzip aus dem Build")

## Worum es geht
Die Rennseite lädt erst ein kleines Skript und die 3D-Ansicht (three.js und eigener Code) erst, wenn sie ins Bild kommt. Gemessen in Paket 017: Skript der Rennseite 1,2 kB gzip, nachgeladen zusammen 165 kB gzip. Grenze aus der Roadmap: 250 kB gzip. Heute misst das niemand automatisch. Ein Test soll rot werden, wenn das Nachladen kaputtgeht (three.js im ersten Skript) oder der 3D-Code über die Grenze wächst.

Lies vorher:
- `AGENTS.md` (Spielregeln, gelten ganz)
- `playwright.config.ts` und `e2e/race-page.e2e.ts`: wie die Rennseite getestet wird, wie das Scrollen zur 3D-Ansicht geht
- `docs/tasks/017-claude-einbau-rennseite.md`, Abschnitt "Ergebnis"

## Auftrag
1. Neue Datei `e2e/bundle.e2e.ts`. Für `/barcelona-2027` und `/hamburg-2026`:
2. Alle JavaScript-Antworten mitschneiden (`page.on("response")`, Typ `script` oder URL auf `.js`). Größe gzip mit `node:zlib` (`gzipSync`) aus dem Body berechnen, nicht aus Headern.
3. Phase "Laden": Seite öffnen, nicht scrollen, `networkidle` plus 1 s. Summe gzip höchstens 20 kB. Kein geladenes Skript enthält `WebGLRenderer` (sonst ist three.js im ersten Skript).
4. Phase "3D": wie in `e2e/race-page.e2e.ts` zur 3D-Ansicht scrollen, warten bis sie gezeichnet hat. Summe gzip aller Skripte aus beiden Phasen höchstens 250 kB.
5. Die gemessenen Werte pro Seite mit `console.log` ausgeben (kB mit einer Nachkommastelle), damit sie im Ergebnis stehen können.
6. Grenzen als Konstanten oben in der Datei, mit Kommentar und Verweis auf Roadmap und Paket 017.

## Erlaubte Dateien
- `e2e/bundle.e2e.ts` (neu)
- diese Datei: Status und Ergebnis

## Prüfpunkt
1. `npm run e2e` grün, mit allen vorhandenen Tests. Gemessene Werte ins Ergebnis.
2. Gegenprobe, nicht committen: in `src/pages/[race].astro` im zweiten `<script>` (der mit dem Kommentar "three.js and the scene load only when …") als erste Zeile `import "three";` einfügen, sodass three.js im ersten Skript landet. Nicht in `live-stage.ts`: das wird schon nachgeladen, dort bliebe der Test grün. Der Test muss rot werden und sagen, warum. Danach zurücknehmen, `git diff src/` muss leer sein. Fehlermeldung ins Ergebnis.
3. `npm run check` und `npm test` grün.

## Nicht Teil des Pakets
Bilder, Fonts, `scene.json` (Paket 045), Änderungen am Build oder an Komponenten, neue Abhängigkeiten.

## Rückfragen

## Ergebnis

## Review
