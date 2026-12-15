# 072 Handy als Quelle (Backup zu LiveTrack)
Besitzer: claude
Status: erledigt
Branch: claude/072-handy-quelle (von `phase-2`)
Roadmap: Phase 2b, Poller und Client (zweite Quelle `source = 'phone'`)

## Worum es geht
Fällt Garmin, der LiveTrack-Dienst oder unser Poller aus, soll Dimas iPhone die Position liefern. Eine Webseite reicht als Sender nicht: iOS stoppt die Ortung bei gesperrtem Bildschirm. Eine eigene App braucht ein bezahltes Apple-Konto. Deshalb sendet eine fertige Tracker-App, **Overland** (Open Source, aaronpk/Overland-iOS), an eine eigene Edge Function. Das Schema hat `phone` schon als Quelle, der Client liest Zeilen ohne `km` schon (Projektion auf die Strecke wie beim Replay).

Overland laut Doku (overland.p3k.app/api, Stand 02.12.):
- `POST` mit JSON `{ "locations": [Feature, ...], "current"?: Feature, "trip"?: {...} }`
- Feature: `geometry.coordinates = [lng, lat]`, `properties.timestamp` (ISO 8601 mit Offset, z. B. `2015-10-01T08:00:00-0700`), `altitude`, `speed` (m/s), `horizontal_accuracy`, `battery_level` (0 bis 1), `device_id` und weitere
- Auth: Header `Authorization: Bearer <token>`
- Erfolg nur bei Antwort `{"result":"ok"}`, sonst behält die App die Punkte und schickt sie später nochmal (Duplikate sind normal)
- Ob Overland gerade im App Store ist, ist offen. Dima prüft das. Fällt Overland weg, ist OwnTracks (HTTP-Modus, ein Objekt pro POST, `lat`, `lon`, `tst` in Unix-Sekunden, eigene Header) die Alternative: dann nur den Parser tauschen

## Auftrag
1. **Parser** `supabase/functions/_shared/phone.ts`, rein und mit Vitest-Tests wie `weather.ts`: Overland-Body zu Zeilen für `telemetry` (`source = 'phone'`, `recorded_at` als UTC, `lat`, `lng`, `altitude`, `km` leer). Kaputte Features einzeln verwerfen, nicht den ganzen Batch. `current` nicht doppelt speichern.
2. **Datenschutz serverseitig (Pflicht).** `telemetry` ist öffentlich lesbar. Läuft Overland vor oder nach dem Rennen weiter, darf keine Position von Dima landen. Verwerfen:
   - Punkte außerhalb des Rennfensters: vor `actual_start` (ohne `actual_start` vor `planned_start` minus 10 min) und nach `finished_at`. Ohne gesetzten Start alles verwerfen, wenn `planned_start` mehr als 10 min entfernt ist
   - Punkte weiter als 300 m von der Strecke. Streckendaten aus `src/content/races/<slug>.json` in die Function mitnehmen, Abstand im reinen Modul
   - Punkte mit Zeitstempel mehr als 60 s in der Zukunft
   - Punkte mit `horizontal_accuracy` über 100 m
   Trotzdem `{"result":"ok"}` antworten, sonst schickt die App verworfene Punkte endlos neu.
3. **Ausdünnen:** höchstens ein Punkt pro 3 s je Rennen. Batch auf 500 Features begrenzen (mehr: 413, die App teilt dann über "Locations per Batch").
4. **Edge Function** `supabase/functions/phone/index.ts`, Muster wie `weather/index.ts`:
   - Token aus Secret `PHONE_TOKEN`, Vergleich in konstanter Zeit, falsch oder fehlend: 401. Ohne Secret: 503
   - Rennen aus Query `?race=<slug>`, gegen `races` prüfen. Unbekannt: 404
   - Upsert auf `(race_slug, source, recorded_at)` mit `ignoreDuplicates`
   - Deploy mit `verify_jwt = false`. Overland schickt den eigenen Token als Bearer, das Supabase-Gateway würde ihn sonst als ungültiges JWT ablehnen. Der Token-Check in der Function ersetzt das
   - Antwort bei Erfolg exakt `{"result":"ok"}`
   - Nie den Token oder Koordinaten loggen
5. **Quellenwahl im Client** (`src/lib/live/telemetry.ts`, Freigabe für dieses Paket). Heute gilt die Quelle der neuesten Zeile. Schreiben LiveTrack und Handy gleichzeitig, springt die Quelle bei jeder Zeile. Neu: feste Rangfolge `livetrack` vor `connectiq` vor `phone` vor `replay`. Eine Quelle gilt, solange ihre neueste Zeile jünger als `LIVE_STALE_S` ist. Sonst die nächste frische, sonst wie bisher die neueste. Wechsel nur über das vorhandene Überblenden (kein Rückschritt, höchstens 1,5× Läufertempo). Erst roter Test in `tests/live-telemetry.test.ts`, dann Fix. `telemetry-status.ts` prüfen: zeigt der Status die Quelle, muss er zur Wahl passen.
6. **Anleitung für Dima** in `docs/decisions/2026-12-02-handy-quelle.md`: Entscheidung mit Begründung, dann Schritte. Overland installieren, Ortung "Immer", Receiver Endpoint `https://msgwsxheifvxxatepxeo.supabase.co/functions/v1/phone?race=barcelona-2027`, Access Token setzen. Empfohlene Einstellungen (Desired Accuracy Best, Activity Type Fitness, Pause Updates Automatically aus, Min Time Between Points 5 s, Locations per Batch klein, z. B. 20, Background Location Indicator Always). Secret setzen mit `supabase secrets set PHONE_TOKEN=...` in Dimas eigenem Terminal, Token selbst erzeugen mit `openssl rand -hex 32`.

## Erlaubte Dateien
`docs/tasks/072-claude-handy-quelle.md` (neu), `supabase/functions/_shared/phone.ts` (neu), `supabase/functions/phone/index.ts` (neu), Streckendaten-Kopie oder Import für die Function unter `supabase/functions/phone/` (neu), `tests/phone-ingest.test.ts` (neu), `src/lib/live/telemetry.ts`, `src/lib/live/telemetry-status.ts` (nur falls nötig), `tests/live-telemetry.test.ts`, `docs/decisions/2026-12-02-handy-quelle.md` (neu), `docs/ROADMAP.md` (Phase 2b), `AGENTS.md` (Paketliste)

## Prüfpunkt
- Tests: Parser mit echtem Overland-Beispiel aus der Doku, kaputtes Feature, Zeitzonen-Offset, `current` doppelt
- Tests: Datenschutz, jede Regel aus Punkt 2 einzeln, plus ein Punkt genau auf der Strecke im Fenster kommt durch
- Tests: Quellenwahl. LiveTrack frisch und Handy frisch: LiveTrack. LiveTrack älter als `LIVE_STALE_S`: Handy. LiveTrack kommt zurück: wieder LiveTrack, ohne Rückschritt im km
- Test: Handy-Zeilen ohne `km` auf der Barcelona-Strecke ergeben steigende km (Projektion), auch an Stellen, wo die Strecke sich nahe kommt
- `npm run check`, `npm test`, `npm run e2e` grün
- Function lokal oder per `deno check` typgeprüft. **Nicht deployen**, das macht der Lead nach dem Review per Connector

## Nicht Teil des Pakets
Deploy der Function, Secret setzen, Overland einrichten (Dima), eigene iOS-App, PWA, LiveTrack-Poller (nach 037), `LIVE_DELAY_S` und `LIVE_STALE_S` ändern, Migrationen (Schema reicht).

## Rückfragen

## Ergebnis
Branch `claude/072-handy-quelle`, Commits `0a18505` (Quellenwahl), `647de37` (Function, Parser, Anleitung), dazu dieser.

**Erledigt**
- Parser `supabase/functions/_shared/phone.ts`, ohne Imports wie `weather.ts`: `fromOverland` (Features einzeln verwerfen, `[lng, lat]`, Offset ohne Doppelpunkt selbst gelesen statt `Date.parse`, über 500 Features `"too many"`), `keepPublic` (alle Regeln aus Punkt 2), `thin` (3 s, auch gegen gespeicherte Zeilen), `toRows` (`source = 'phone'`, UTC, `km` leer). Höhe über 100 km gilt als fehlend, damit keine Zeile den ganzen Upsert kippt.
- Function `supabase/functions/phone/index.ts`: ohne `PHONE_TOKEN` 503, falscher oder fehlender Bearer 401 (Vergleich über SHA-256 und XOR, konstante Zeit), nur POST, kaputtes JSON 400, über 500 Features 413, unbekanntes Rennen 404, Upsert auf `race_slug,source,recorded_at` mit `ignoreDuplicates`, Antwort `{"result":"ok"}`. Datenbankfehler geben 500, damit die App nochmal schickt. Logs nur Slug und Zahlen, keine Fehlerdetails von Postgres (die könnten Koordinaten enthalten).
- Streckenkopie `supabase/functions/phone/routes.ts` (alle Rennen, nur `course.route`). Test schlägt fehl, wenn sie von `src/content/races/*.json` abweicht.
- Quellenwahl in `src/lib/live/telemetry.ts`: `pickNewest` und `SOURCE_RANK`, `rowsToPoints` folgt der gewählten Quelle. Status in `telemetry-status.ts` nimmt dieselbe Wahl (`snapshotFromRows` und `loadTelemetrySnapshot`).
- Anleitung und Entscheidung `docs/decisions/2026-12-02-handy-quelle.md`, Roadmap Phase 2b, Paketliste in `AGENTS.md`.

**Lesarten und Abweichungen**
- "Frisch" heißt: neueste Zeile der Quelle höchstens `LIVE_DELAY_S + LIVE_STALE_S` (90 s) alt nach Wanduhr, also im angezeigten Moment jünger als `LIVE_STALE_S`. Dieselbe Grenze wie `FRESH_S` im Status.
- `rowsToPoints` hat einen vierten Parameter `nowMs = Date.now()`. So bleibt `src/components/live-stage.ts` (nicht erlaubt) unverändert. Die Wahl läuft bei jeder neuen Zeile, das reicht: fällt LiveTrack aus, lösen die Handy-Zeilen den Wechsel aus, kommt LiveTrack zurück, die LiveTrack-Zeilen.
- `loadTelemetrySnapshot` macht eine dritte kleine Abfrage (Zeilen der letzten 90 s). Die zwei bestehenden Abfragen sind unverändert, `tests/telemetry-status.test.ts` musste nicht angefasst werden.
- Ohne gedrückten Start strenge Lesart: nur Punkte höchstens 10 min vor oder nach `planned_start`. Folge: wer den Start später drückt, verliert die Handy-Punkte davor. Steht so in der Anleitung.
- Ohne Rennen in der Streckenkopie wird alles verworfen. Punkte ohne `horizontal_accuracy` auch.
- `current` laut Doku: neuester Punkt, wenn die App hinterherhängt, kommt später nochmal im Batch. Wird gespeichert, wenn seine Zeit nicht schon im Batch steht. Die spätere Kopie fällt durch das Ausdünnen und `ignoreDuplicates`.
- Neue Tests für die Quellenwahl und den Status stehen in `tests/live-telemetry.test.ts`, nicht in `tests/telemetry-status.test.ts` (nicht erlaubt).
- Das Doku-Beispiel ließ sich nicht wörtlich übernehmen (Seite nur über einen Abruf-Agenten erreichbar). Das Test-Feature hat Aufbau, Feldnamen und Zeitformat wie das Beispiel auf overland.p3k.app/api.

**Geprüft**
- Rot vor dem Fix: 6 neue Tests in `tests/live-telemetry.test.ts` schlugen fehl (`pickNewest is not a function`, Quelle der neuesten Zeile statt LiveTrack). Danach grün.
- Barcelona-Projektion: Handy-Zeilen alle 5 s mit etwas GPS-Rauschen, km steigend und höchstens 100 m neben dem echten Wert über die ganze Strecke. War schon vor dem Fix grün, `projectOnCourse` reicht.
- LiveTrack weg und zurück über `createLiveSource`: Handy dazwischen, danach wieder LiveTrack, kein Rückschritt, nie schneller als 10 m/s, obwohl das Handy 40 m voraus liegt.
- `npm test`: 53 Dateien, 645 Tests grün. `npm run check`: 0 Fehler, 0 Warnungen (ein alter Hinweis in `src/lib/figures.ts`).
- `npm run e2e`: 16 grün, 7 rot, alle durch Zeitüberschreitung (Chrome-Start über 180 s, Lauf 1,1 h, Load-Average um 30 durch andere Sitzungen). Wiederholung der vier betroffenen Specs mit einem Worker: Build-Server startet nicht in 180 s. `e2e/telemetry-status.e2e.ts` war unter den grünen.

**Offen**
- e2e erneut laufen lassen, wenn der Rechner frei ist: `bundle`, `free-area`, `pinch`, `privacy`.
- `deno check` nicht gelaufen: Deno ist nicht installiert. Ersatz: `tsc --strict` auf `index.ts` mit kleinem Stub für `Deno` und `jsr:@supabase/supabase-js@2` (auf das npm-Paket gelegt), ohne Fehler. Der Stub liegt nicht im Repo. Ob Deno die `jsr:`-Auflösung genauso sieht, zeigt erst der Deploy.
- Deploy mit `verify_jwt = false`, Secret `PHONE_TOKEN`, Overland einrichten (Dima, Lead).

## Review
Änderungswunsch vom Lead (03.12.): Mit Start, aber ohne Ziel blieb das Fenster unbegrenzt offen. Vergisst Dima den Zielknopf, landen Handy-Punkte im 300-m-Streifen um die Strecke öffentlich, auch Tage später.

Umgesetzt: `MAX_RACE_MS = 7 * 3600_000` in `supabase/functions/_shared/phone.ts`, `raceWindow` endet bei `Math.min(finished, actual + MAX_RACE_MS)`. Erst roter Test in `tests/phone-ingest.test.ts` (Start gesetzt, kein Ziel, Punkt 8 h nach dem Start: verworfen, 7 h: bleibt), dann der Fix. `npm test` 646 grün, `npm run check` 0 Fehler, 0 Warnungen. e2e nicht wiederholt, das macht der Lead. Anleitung in `docs/decisions/2026-12-02-handy-quelle.md` angepasst.

Abnahme am 15.12.: Durchsicht vom Lead und ein zweites Review ohne Vorwissen, nichts Kritisches.

- **Behoben:** iOS meldet eine ungültige Position mit negativer Genauigkeit. `keepPublic` prüfte nur die Obergrenze und ließ `-1` durch. Jetzt fällt alles unter 0 weg, Test in `tests/phone-ingest.test.ts` war vorher rot.
- **e2e nachgeholt:** 23 von 23 grün in 2 Minuten, gelaufen auf `claude/073-connectiq-datenfeld` (enthält dieses Paket, ohne den Fix oben). Die 7 roten vom 03.12. waren Zeitüberschreitungen unter Last.
- **Offen, vor dem Deploy von `phone` lösen:** Ist keine Quelle mehr frisch, gilt die mit der neuesten Zeile. Nach dem Ziel ist das meist das Handy, weil es bis "Im Ziel" weiter sendet. Wer die Seite dann neu lädt, sieht keinen Puls mehr. Nachgestellt: Uhr bis 3600 s, Handy bis 3700 s, eine Stunde später 370 Punkte, 0 mit Puls. Dieselbe Ursache während des Laufs: Nach einem Wechsel zählen in der Statistik nur die Zeilen der neuen Quelle. Das entspricht dem Auftrag (Punkt 5), der Auftrag war hier zu kurz gedacht.
- **Offen:** Ob Overland nach einer Antwort 413 kleinere Pakete schickt, ist nicht belegt. Mit 20 Punkten pro Paket (Anleitung) kommt der Fall nicht vor.
- **Nicht geprüft:** `deno check`, Deno fehlt weiter. Zeigt sich beim Deploy.
