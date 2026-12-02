# 072 Handy als Quelle (Backup zu LiveTrack)
Besitzer: claude
Status: in Arbeit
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

## Review
