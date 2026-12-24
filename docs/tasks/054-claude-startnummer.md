# 054 Startnummer als Textur auf dem 3D-Läufer
Besitzer: claude
Status: erledigt
Branch: claude/054-startnummer-9eaa96
Roadmap: Phase 2, Schritt 9, Unterpunkt "Startnummer als Textur (Hamburg)"

## Worum es geht
Das Feld auf Brust und Rücken des Läufers ist leer (Befund 5 in `docs/decisions/2026-11-24-sichtpruefung-live.md`, offen laut `docs/decisions/2026-11-24-nachpruefung-live.md`). In `frame-04.jpg` trägt die Figur eine Startnummer. `figures.ts` nimmt schon eine Textur an, `/dev/figures` zeichnet sie per Canvas, nur die 3D-Ansicht der Live-Seite gibt keine mit.

## Auftrag
1. Die Nummer kommt aus den Rennendaten: `bib` aus `src/content/races/*.json`, auf der Rennseite gewinnt `races.bib` aus Supabase, sobald es gesetzt ist (Regel in `docs/decisions/2026-11-12-architektur.md`). Nie erfunden
2. Ohne Nummer gibt es kein Startnummer-Feld auf dem Shirt (Barcelona hat keine)
3. Textur per Canvas, Ziffern in Geist Mono 600 (`--pressed-ink` als Grund, `--ink` als Ziffern wie in `docs/decisions/2026-11-12-figuren.md`). Erst nach dem Laden der Schrift zeichnen
4. Bei Themenwechsel, neuer Nummer und `dispose()` die alte Textur freigeben
5. Ändert sich die Nummer zur Laufzeit (Einstellungen, Realtime über `watchRace`), neu zeichnen

## Erlaubte Dateien
- `src/lib/figures.ts`, `src/lib/view3d/actors.ts`, `src/lib/view3d/view.ts`, neu `src/lib/view3d/bib.ts`
- `src/components/live-stage.ts`, `src/pages/dev/figures.astro`
- `tests/actors.test.ts`, `tests/figures.test.ts`, neu `tests/bib.test.ts`
- diese Datei, `docs/decisions/2026-12-02-startnummer/` (Screenshots)

## Prüfpunkt
- Tests für Nummer aus den Daten, kein Feld ohne Nummer, Neuzeichnen und Freigeben der Textur
- `npm run check`, `npm test`, `npm run e2e` grün, Bundle-Wächter und Dreiecksgrenzen unverändert eingehalten
- Sichtprüfung im Folgemodus nah am Läufer auf `/dev/live`, Hamburg und Barcelona, hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
Die Zeile "Startnummer" im HUD bleibt beim Wert aus der Rennendatei. Laufanimation und Tempo.

## Rückfragen

## Ergebnis
Umgesetzt:
- Neu `src/lib/view3d/bib.ts`: `raceBib(datei, supabase)` gibt die Nummer zurück (Supabase gewinnt, sobald gesetzt, leer zählt als keine), `drawBib` zeichnet sie auf ein Canvas 256 × 160 (Seitenverhältnis des Felds auf dem Shirt), `bibTexture` macht daraus die Textur. Schrift `600 96px "Geist Mono Variable"`, lange Nummern werden kleiner gezeichnet
- `createRunner` baut das Feld auf Brust und Rücken nur noch mit Textur. Ohne Nummer gibt es kein Feld, vorher war es leer
- `createActors` hat `setBib(text | null)`: baut den Läufer mit der neuen Textur neu und gibt die alte frei. Auch bei Themenwechsel und `dispose()`, denn Materialien geben ihre `map` nicht selbst frei. Gleiche Nummer zeichnet nicht neu. `View.setBib` reicht das durch
- `live-stage.ts`: Nummer aus `race.bib`, gesetzt erst nach `document.fonts.load(BIB_FONT)` (bei Fehler trotzdem, dann mit der Ersatzschrift). Auf der Rennseite aus `watchRace` neu berechnet, sobald sich `races.bib` ändert. Nach `remount()` wieder gesetzt
- `/dev/figures` nimmt dieselbe Funktion statt ihrer eigenen Kopie und zeigt ohne Nummer ebenfalls kein Feld

Geprüft:
- `npm run check` 0 Fehler, 0 Warnungen (1 Hinweis, schon vorher da: ungenutzter Import `Object3D` in `figures.ts`)
- `npm test` 42 Dateien, 513 grün. Neu: `tests/bib.test.ts` (Nummer aus den Daten, Supabase gewinnt, keine Nummer, Schrift und Gewicht, Verkleinern), `tests/actors.test.ts` (kein Feld ohne Nummer, Farben aus der Palette, Neuzeichnen bei neuer Nummer und Themenwechsel, alte Textur freigegeben, Freigabe bei `dispose()`), `tests/figures.test.ts` (Feld nur mit Textur, auf Brust und Rücken)
- `npm run e2e` 18 grün, darunter Bundle-Wächter, Datenschutz und Themenwechsel. Der erste Lauf brach ab, weil Port 4331 von einer anderen Session belegt war, der zweite lief durch
- Budget: Hamburg hat dieselbe Geometrie wie vorher (das Feld war schon da, nur leer; aus dem Code, Dreiecke nicht neu gemessen), dazu genau eine Textur: gemessen `stats().textures` 3 in Hamburg, 2 in Barcelona. Barcelona hat 2 Meshes mit zusammen 40 Dreiecken weniger (kein Feld). Nach zwei Nummernwechseln bleibt es bei 3 Texturen, die alte wird also freigegeben
- Geist Mono Variable auf `/dev/live` geladen (`document.fonts`, Status `loaded`)
- Sichtprüfung in `docs/decisions/2026-12-02-startnummer/`, Folgemodus nach zweimal Heranzoomen bei 30 % des Replays: Hamburg und Barcelona, hell und dunkel, Desktop 1200 × 800 und Handy 390 × 844. Hamburg zeigt `14821` auf dem Rücken, lesbar, nicht gespiegelt, hell dunkle Ziffern auf hellem Feld, dunkel umgekehrt wie in `docs/decisions/2026-11-12-figuren.md`. Barcelona ohne Feld. Nahaufnahmen `hamburg-nah-*` mit doppelter Auflösung, `hamburg-nah-neue-nummer.jpg` nach `view.setBib("2207")` zur Laufzeit. Skript in `.cache/054/shots.mjs` (nicht im Repo)

Nicht geprüft:
- Die Brust mit Nummer ist nur in Unit-Tests belegt, die Folgekamera zeigt den Rücken
- Wechsel über die Einstellungen auf der Rennseite mit echtem Supabase. Geprüft ist nur der Weg ab `view.setBib`, `raceBib` per Unit-Test

Offen:
- Die Zeile "Startnummer" im HUD zeigt weiter die Nummer aus der Rennendatei, auch wenn Supabase eine andere hat. Hero und Shirt nehmen die aus Supabase. Kleines Folgepaket

## Review
