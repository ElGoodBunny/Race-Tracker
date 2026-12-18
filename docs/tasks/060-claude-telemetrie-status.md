# 060 Telemetrie-Status in den Einstellungen
Besitzer: claude
Status: erledigt
Branch: claude/060-telemetrie-status-f713f4 (von `phase-2`)
Roadmap: Phase 2b, "Sichtbar scheitern" (`docs/decisions/2026-11-12-architektur.md`, Abschnitt 5)

## Worum es geht
Vor dem Start und während des Rennens soll Dima in den Einstellungen sehen, ob Telemetrie ankommt. Sonst merkt er erst an der Rennseite, dass der Poller (Edge Function oder Skript auf dem Mac) nichts schreibt. Die Architekturnotiz schlug Felder an `races` oder eine Statustabelle vor. Hier reicht die Tabelle `telemetry` selbst: Sie ist öffentlich lesbar, und was dort steht, ist genau das, was die Zuschauer sehen. Ein eigener Poller-Status in der Datenbank kommt später, falls Fehlertexte des Pollers gebraucht werden.

## Auftrag
1. Reines Modul `src/lib/live/telemetry-status.ts` mit Vitest-Tests: aus der neuesten Zeile und der Zahl der Zeilen der letzten 10 Minuten einen Zustand machen ("kommt an", "seit … nichts", "noch nichts", "nicht abrufbar") und die Texte dazu.
2. Abfrage im selben Modul: neueste Zeile (`recorded_at`, `source`) und Zahl der Zeilen seit 10 Minuten, beide über den Index `(race_slug, recorded_at desc)`.
3. Kleine Komponente `src/components/TelemetryStatus.astro`, in `Settings.astro` im Admin-Block eingebunden (wenige Zeilen, Paket 057 ändert dort parallel das Login-Formular). Zeigt Zustand, Quelle, Zeitpunkt der neuesten Zeile, Alter und Zeilen der letzten 10 Minuten. Zahlen in Geist Mono.
4. Lesen: Abfrage alle 30 s, nur solange der Block sichtbar ist. Begründung im Ergebnis.
5. Dev-Hook `__telemetryStatus` für gefälschte Zeilen, damit sich die Anzeige ohne Supabase prüfen lässt.
6. `npm run check`, `npm test`, `npm run e2e`, Sichtprüfung hell und dunkel, Desktop und Handy.

## Erlaubte Dateien
`docs/tasks/060-claude-telemetrie-status.md` (neu), `src/lib/live/telemetry-status.ts` (neu), `tests/telemetry-status.test.ts` (neu), `src/components/TelemetryStatus.astro` (neu), `src/components/telemetry-status.ts` (neu), `src/components/Settings.astro` (nur Einbindung), `e2e/telemetry-status.e2e.ts` (neu)

## Prüfpunkt
- Test: keine Zeile ergibt "noch nichts", frische Zeile "kommt an", alte Zeile "seit … nichts", Fehler "nicht abrufbar"
- Test: Grenze für "kommt an" ist dieselbe wie auf der Rennseite (`LIVE_DELAY_S + LIVE_STALE_S`), danach zeigt die Seite "geschätzt"
- Test: Texte ohne Ausrufezeichen, Quelle mit lesbarem Namen, Alter in s, min, h
- e2e: mit gefälschten Zeilen zeigt der Block die drei Zustände
- Sichtprüfung hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
Statusfelder oder Statustabelle für den Poller, Fehlertexte von Garmin, Änderungen an `src/lib/live/telemetry.ts` und `live-stage.ts` (Paket 058), Migrationen.

## Rückfragen

## Ergebnis
Erledigt:
- `src/lib/live/telemetry-status.ts`: reines Modul. `telemetryStatus` macht aus neuester Zeile und Zeilenzahl einen Zustand (`arriving`, `stale`, `none`, `error`), `describeStatus` die Texte, `loadTelemetrySnapshot` die Abfrage, `snapshotFromRows` dasselbe aus Zeilen im Speicher für den Dev-Hook
- `src/components/TelemetryStatus.astro` und `telemetry-status.ts`: Block "Telemetrie" im Admin-Block unter dem LiveTrack-Link. Pill mit Zustand ("Kommt an.", "Seit 09:15 Uhr kommt nichts mehr.", "Noch nichts angekommen.", "Lässt sich gerade nicht abrufen."), darunter Quelle, Neueste Zeile, Alter, Zeilen in 10 min. Zahlen in Geist Mono, Punkt in `--good`, `--warn`, `--bad` oder `--muted`, der Text sagt dasselbe in Worten
- `Settings.astro`: zwei Zeilen (Import und Einbindung)
- Dev-Hook `window.__telemetryStatus.set(rows | null, nowMs?)`: gefälschte Zeilen, `null` zeigt die fehlgeschlagene Abfrage. Öffnet die versteckten Einstellungen bis zum Block
- `tests/telemetry-status.test.ts` (14 Tests), `e2e/telemetry-status.e2e.ts` (alle vier Zustände im Build)

Lesen: Abfrage alle 30 s statt Realtime. Gründe: Die Zahl der Zeilen über ein gleitendes Fenster von 10 Minuten braucht ohnehin eine Abfrage. Der Status soll zeigen, was in der Tabelle steht, unabhängig davon, ob Realtime liefert (sonst sähe ein Realtime-Ausfall aus wie ein Poller-Ausfall). Bei einer Zeile pro Sekunde wären das sonst bis zu 60 Nachrichten pro Minute nur für diese Anzeige. Abgefragt wird nur, solange der Block auf dem Bildschirm ist (IntersectionObserver) und der Tab sichtbar ist. Zwei kleine Abfragen über den Index `(race_slug, recorded_at desc)`: neueste Zeile mit `limit 1`, Zahl mit `count: exact, head: true`. Das Alter zählt zwischen den Abfragen jede Sekunde weiter, die Pill ist eine Live-Region und ändert ihren Text nur beim Zustandswechsel.

Annahmen und Lesarten:
- "Kommt an" gilt bis `LIVE_DELAY_S + LIVE_STALE_S` (90 s) nach `recorded_at`, dieselbe Grenze, ab der die Rennseite "geschätzt" zeigt. Der Status passt damit zu dem, was die Zuschauer sehen. Ändert Paket 037 die Werte, wandert die Grenze mit
- Alter und Fenster rechnen mit `recorded_at`, nicht mit `created_at` (Eingang in der Datenbank). Liefert Garmin mit mehr als 90 s Verzögerung, steht also "seit … nichts", obwohl der Poller schreibt. Das ist gewollt, weil die Seite dann auch schätzt. `created_at` hat keinen Index
- Quelle ist die der neuesten Zeile, wie in `rowsToPoints`. Namen: Garmin LiveTrack, Connect IQ, Handy, Replay (Probe)
- Liegt die neueste Zeile nicht am selben Tag (Zeitzone des Rennens), steht der Wochentag mit Datum davor

Geprüft:
- `npm run check`: 0 Fehler, 0 Warnungen
- `npm test`: 46 Dateien, 564 Tests grün
- `npm run e2e`: 21 grün. Im ersten vollen Lauf hing der neue Test in `waitForFunction` (Standard über requestAnimationFrame), allein lief er grün. Mit `polling: 200` lief danach der volle Lauf grün. Ursache vermutlich die 3D-Ansicht auf derselben Seite, nicht bewiesen
- Sichtprüfung mit dem Dev-Hook auf `/barcelona-2027`: dunkel Desktop ("Kommt an."), hell Desktop ("Seit 09:15 Uhr …"), hell Handy 375 px (Zeile von einem anderen Tag, Pill bricht in zwei Zeilen um), dunkel Handy. Kein waagrechtes Scrollen. Mit echtem Supabase nicht geprüft (kein Projekt im Worktree)

Offen:
- Prüfung gegen das echte Projekt mit dem Replay-Schreiber (052), sobald Dima angemeldet ist
- Fehlertexte des Pollers (Garmin 403, 429) zeigt der Block nicht, dafür bräuchte es doch Felder oder eine Statustabelle

## Review
Claude, 02.12.: abgenommen. `select("id")` mit `head: true` passt, `telemetry.id` existiert.
