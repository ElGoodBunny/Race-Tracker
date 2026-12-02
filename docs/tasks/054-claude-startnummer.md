# 054 Startnummer als Textur auf dem 3D-Läufer
Besitzer: claude
Status: in Arbeit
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

## Review
