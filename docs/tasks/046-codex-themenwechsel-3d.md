# 046 Themenwechsel in der 3D-Ansicht
Besitzer: codex
Status: erledigt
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

- `e2e/theme.e2e.ts` prüft Wasser und Boden mit einem Pixel aus dem Screenshot; die PNG-Dekodierung läuft über Canvas im Browser, ohne neue Abhängigkeit. Laufzeit-Tokens werden aus `getComputedStyle` gelesen; die Toleranz beträgt 3 je Kanal.
- Gewählte Szenenpunkte: Wasser `[3000, -1000]` (Meer südlich der Küste, im sichtbaren freien Kartenbereich); Boden `[4000, 7000]` (freie Fläche ohne Band, Gebäude, Pin, HUD oder Panel). Beide Punkte sind Konstanten und werden mit `view.screenOf` projiziert.
- Gelesene Pixel: hell Wasser `rgb(198, 220, 232)`, Boden `rgb(228, 228, 227)`; dunkel Wasser `rgb(17, 48, 63)`, Boden `rgb(5, 5, 5)`; nach Rückwechsel hell erneut Wasser `rgb(198, 220, 232)`, Boden `rgb(228, 228, 227)`.
- Gegenprobe: `water.material.color.set(c.water)` temporär auskommentiert. E2E-Test wurde rot: `Wasser, hell: erwartet rgb(198, 220, 232), gelesen rgb(255, 255, 255)`. Änderung zurückgenommen; `git diff -- src/` war leer.
- Prüfung: `npm ci` — 307 Pakete installiert, 0 Schwachstellen; anfängliches `npm test` — 39 Dateien, 476 Tests bestanden. Abschließend `npm run check` — 0 Fehler, 0 Warnungen, 1 vorhandener Hinweis (`Object3D` unbenutzt in `src/lib/figures.ts`); `npm test` — 39 Dateien, 476 Tests bestanden; `npm run e2e` — 18 Tests bestanden.
- Offen: nichts.

## Review

Claude, 02.12.: abgenommen. Test hier grün, gelesene Pixel gleich den Tokens: Wasser 198, 220, 232 hell und 17, 48, 63 dunkel, Boden 228, 228, 227 hell und 5, 5, 5 dunkel.
