# 052 Replay-Schreiber: Aufzeichnung in Echtzeit nach `telemetry`
Besitzer: claude
Status: in Arbeit
Branch: claude/052-replay-schreiber-e9eb86 (von `phase-2`)
Roadmap: Phase 2b, Generalprobe mit Abbruch ("Ohne Lauf testen", `docs/decisions/2026-11-12-architektur.md`, Abschnitt 5)

## Worum es geht
Die Live-Kette (Zeilen in `public.telemetry`, Realtime, `rowsToPoints`, Live-Quelle, HUD) lässt sich bisher nur mit Testzeilen von Hand prüfen. Ein Skript soll eine Aufzeichnung so schreiben, wie es später der Poller tut: Takt für Takt, mit `source = 'replay'`, mit Ausfall auf Wunsch. Dann lässt sich die ganze Kette samt Abbruch proben, ohne dass Dima läuft.

## Auftrag
1. Reines Modul mit Vitest-Tests: aus Aufzeichnung, Zielstrecke und Optionen einen Plan aus Takten mit Zeilen machen.
2. `scripts/replay-to-telemetry.ts`: Optionen Rennen, Aufzeichnung, Startzeit (Standard jetzt), Beschleunigung, Takt (Standard 5 s), Ausfall von a bis b mit oder ohne Nachlieferung, `--dry-run`, `--set-start`, `--cleanup`.
3. Upsert auf `(race_slug, source, recorded_at)`. Rohwerte wie ein Poller: `lat`, `lng`, `hr`, `cadence`, `altitude`, `distance_m`, `km` bleibt leer.
4. Zugang nur über `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY` aus der Umgebung. Ohne Key Abbruch mit klarem Text. Der Key wird nie ausgegeben.
5. Nicht gegen das echte Projekt ausführen, nur `--dry-run` und Tests. Befehl für die Generalprobe ins Ergebnis.

## Erlaubte Dateien
`docs/tasks/052-claude-replay-schreiber.md` (neu), `scripts/lib/replay-telemetry.ts` (neu), `scripts/replay-to-telemetry.ts` (neu), `tests/replay-telemetry.test.ts` (neu)

## Prüfpunkt
- Test: Rundweg über `rowsToPoints` mit der Barcelona-Strecke bei 1×, 10× und 60×. km steigt und passt zur Aufzeichnung
- Test: Zeilen erfüllen die Checks der Tabelle (`hr` 30 bis 240, `cadence` 0 bis 260, `km` leer)
- Test: Ausfall ohne Nachlieferung lässt die Zeilen weg, mit Nachlieferung kommen sie gesammelt im ersten Takt danach
- Test: Gleicher Start ergibt dieselben Schlüssel, ein doppelter Lauf schreibt also nichts doppelt
- `--dry-run` für Barcelona läuft ohne Key

## Nicht Teil des Pakets
Poller, Edge Function, Ausführen gegen das echte Projekt, `races.finished_at` setzen, Eintrag in `package.json`.

## Rückfragen
Keine.

## Ergebnis

## Review
