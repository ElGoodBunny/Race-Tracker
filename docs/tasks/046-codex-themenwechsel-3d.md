# 046 Themenwechsel in der 3D-Ansicht
Besitzer: codex
Status: in Arbeit
Branch: codex/046-themenwechsel-3d (von `phase-2`)
Roadmap: Phase 2, Schritt 5 (Farben der Stadt aus den Tokens, hell und dunkel)

## Worum es geht
Die 3D-Ansicht nimmt ihre Farben aus den Design-Tokens in `src/styles/tokens.css` (`--ground`, `--water`, `--park`, `--building` und weitere). Wechselt das System zwischen hell und dunkel, ruft die Seite `view.setColors()` auf (`src/components/live-stage.ts`, `matchMedia("(prefers-color-scheme: dark)")`). Heute prüft das nur das Auge. Ein Browser-Test soll rot werden, wenn eine Ebene beim Wechsel ihre alte Farbe behält.

Boden, Wasser und Parks sind flache Ebenen ohne Licht: Ein Pixel dort hat genau die Farbe des Tokens. Darauf baut der Test.

Lies vorher:
- `AGENTS.md` (Spielregeln, gelten ganz)
- `playwright.config.ts`, `e2e/free-area.e2e.ts` und `e2e/labels.e2e.ts`: wie `/dev/live` getestet wird, was `window.__live` anbietet (`view.setMode`, `view.screenOf`, `track`)
- `src/styles/tokens.css`: Werte von `--water` und `--ground` hell und dunkel

## Auftrag
1. Neue Datei `e2e/theme.e2e.ts`, Seite `/dev/live?race=barcelona-2027`, Übersicht (`view.setMode("overview")`), warten bis die Kamera steht.
2. Einen Punkt im Meer wählen (Wasser, kein Gebäude, kein Band, kein Pin, kein HUD darüber) und einen auf freiem Boden. Bildschirmposition über `view.screenOf(x, y)` in Szenen-Metern. Die Punkte als Konstanten mit Kommentar, wie sie gefunden wurden.
3. Farbe eines Pixels über `page.screenshot({ clip })` lesen und dekodieren (PNG, ohne neue Abhängigkeit; z. B. über eine Canvas im Browser oder `drawImage` auf den Screenshot als Data-URL).
4. Ablauf: hell starten, beide Pixel gleich den hellen Token-Werten (Toleranz 3 je Kanal). `page.emulateMedia({ colorScheme: "dark" })`, kurz warten, beide Pixel gleich den dunklen Werten. Zurück auf hell, wieder hell.
5. Die Token-Werte zur Laufzeit aus `getComputedStyle(document.documentElement)` lesen, nicht im Test fest eintragen.
6. Fehlermeldung nennt Ebene, Thema, erwartete und gelesene Farbe.

## Erlaubte Dateien
- `e2e/theme.e2e.ts` (neu)
- diese Datei: Status und Ergebnis

## Prüfpunkt
1. `npm run e2e` grün, mit allen vorhandenen Tests.
2. Gegenprobe, nicht committen: in `src/lib/view3d/scene.ts` in `setColors` die Zeile für `water` auskommentieren. Der Test muss rot werden und Wasser nennen. Zurücknehmen, `git diff src/` muss leer sein. Meldung ins Ergebnis.
3. `npm run check` und `npm test` grün.

## Nicht Teil des Pakets
Gebäude und Figuren (Licht verändert ihre Farbe), Wahrzeichen, Änderungen an `src/`, neue Abhängigkeiten.

## Rückfragen
Findest du keinen Punkt, an dem nur Wasser oder nur Boden zu sehen ist, oder weicht die Farbe auch ohne Wechsel mehr als 3 ab (zum Beispiel durch Nebel): anhalten, Messwerte hier eintragen, Status `blockiert`.

## Ergebnis

## Review
