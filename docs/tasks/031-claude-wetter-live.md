# 031 Wetter live über Supabase
Besitzer: claude
Status: erledigt
Branch: claude/031-wetter-live
Roadmap: Phase 2, Schritt 12, Wetter vor dem Start und live (VISION 4)

## Worum es geht
030 zeigt das Wetter im Replay aus einer festen Datei. Vor dem Start und am Renntag braucht es aktuelle Werte. Dima hat am 25.11. entschieden: Ein Server holt sie bei Open-Meteo und legt sie in Supabase ab, die Seite liest sie von dort. Der Browser der Zuschauer spricht nie direkt mit dem Anbieter (keine IP-Weitergabe, gleiche Linie wie selbst gehostete Fonts).

Welches Wetter in welchem Zustand:
- Vor dem Start: Vorhersage für die Startzeit, ab zwei Tage vor dem Start (Fenster der Funktion). Davor fehlt die Karte
- Live: Wert von jetzt. Älter als 45 min: Karte ausblenden. Das Alter wird nicht angezeigt
- Im Ziel: keine Werte aus der Tabelle, auf der eigenen Strecke übernimmt die Datei aus 030
- Probelauf auf einer anderen Strecke (Barcelona mit Hamburger Daten): zeigt die echte Vorhersage für den eigenen Start. Das weicht von 030 ab, dort fehlte die Karte, weil es nur die Datei gab

## Auftrag
1. Migration: Tabelle `weather` (Rennen, Zeitpunkt, Werte wie in `WeatherSeries`, Modell, Abrufzeit). Lesen für alle, Schreiben nur mit Service-Rolle. Fall in `tests/rls.test.ts`: anonym und als Gast nicht schreibbar, lesbar für alle
2. Edge Function `weather` (Deno): für Rennen im Fenster "2 Tage vor dem Start bis 6 Stunden nach dem Start" Open-Meteo abfragen und die nächsten Stunden in `weather` schreiben. Reine Logik (Fenster, Umwandlung) in `src/lib/live/weather.ts` mit Tests, die Funktion nutzt sie
3. Zeitplan alle 15 min (pg_cron plus pg_net oder Supabase Scheduler). Einrichten und Deploy macht Dima, Anleitung hier im Paket
4. Die Rennseite lädt die Zeilen und zeigt sie in der HUD-Karte aus 030, wenn kein Replay auf der eigenen Strecke läuft

## Erlaubte Dateien
- `supabase/migrations/<neu>_weather.sql`, `tests/rls.test.ts` (nur neuer Fall)
- `supabase/functions/weather/index.ts` (neu)
- `src/lib/live/weather.ts`, `supabase/functions/_shared/weather.ts` (neu, die Logik zieht dorthin um), `tests/weather.test.ts`, `tests/fixtures/open-meteo-barcelona-best-match-2026-11-25.json` (neu)
- `tsconfig.json` (nur `supabase/functions` ausschließen, Deno-Code gehört nicht in `astro check`)
- `src/components/live-stage.ts`, `src/components/LiveStage.astro`
- diese Datei, `AGENTS.md`, `docs/ROADMAP.md`

## Prüfpunkt
- `npm run check`, `npm test` grün, RLS-Fall erst rot, dann grün
- Nach Dimas Deploy: eine Zeile in `weather` für Barcelona, sobald der Start im Fenster liegt. Bis dahin per Testaufruf mit einem vorgezogenen Fenster
- Sichtprüfung vor dem Start, live (vorgestellte Uhr wie in 029) und mit veralteten Werten

## Nicht Teil des Pakets
Der LiveTrack-Poller aus Phase 2b. Beide Funktionen sollen später denselben Zeitplan nutzen können, das wird dort entschieden.

## Rückfragen

## Ergebnis
Umgesetzt:
- Migration `20261125000000_weather.sql`: Tabelle `weather` (ein Eintrag pro Rennen und 15-Minuten-Schritt, Werte mit Grenzen), Lesen für alle, keine Schreib-Policy, also schreibt nur die Service-Rolle. `races` bekommt `weather_lat` und `weather_lng`, setzen darf nur der Admin
- 3 RLS-Fälle, erst rot (Tabelle fehlt), dann grün: alle lesen, anonym, Gast und Admin schreiben nicht (Insert verweigert, Update und Delete ändern nichts), doppelter Schritt und Werte außerhalb der Grenzen scheitern, nur der Admin setzt den Punkt
- `weather.ts`: `inFetchWindow` (2 Tage vor bis 6 Stunden nach dem Start), `toRows`, `liveWeather` (vor dem Start die Vorhersage für die Startzeit, höchstens 3 Stunden alt, im Rennen der Wert von jetzt, höchstens 45 min alt, nach dem Ziel nichts). 5 neue Tests, erst rot, dann grün
- Edge Function `supabase/functions/weather/index.ts`: nur mit Header `x-cron-secret`, holt für jedes Rennen im Fenster die 15-Minuten-Werte des Renntags (`best_match`) und schreibt sie per Upsert. Die Logik liegt in `supabase/functions/_shared/weather.ts`, weil die Supabase-Doku geteilten Code dort vorsieht ("Development tips", am 25.11. gelesen) und Importe von außerhalb nicht zusagt. `src/lib/live/weather.ts` exportiert sie nur weiter
- Rennseite: lädt die Zeilen alle 5 min (keine Realtime, die Werte ändern sich nur alle 15 min). Karte heißt vor dem Start "Zum Start", sonst "Wetter". "Wetter am Start" brach auf dem Handy um und lief in die Kamera-Leiste. Auf dem Handy sind Überschrift und Zustand einzeilig und werden notfalls mit "…" gekürzt. Neue Zeilen setzen die angezeigte Stufe zurück, sonst bliebe vor dem Start die erste Vorhersage stehen Quellenangabe mit Link wie in 030, Text jetzt "Modellwerte" ohne DWD, weil `best_match` in Spanien andere Modelle nimmt

Abweichungen:
- Keine Realtime über `subscribeRace`, sondern ein Laden alle 5 min direkt in `live-stage.ts`. Hält die Datenschicht unverändert
- `tsconfig.json` ergänzt (siehe Erlaubte Dateien)

Geprüft:
- `npm run check` 0 Fehler, `npm test` 386 grün
- Genau die Anfrage der Funktion für Barcelona (41.3986/2.1843, alle sieben Felder, `best_match`, 25.11.) einmal echt gestellt: 96 Schritte, keine Lücke. Als Fixture gespeichert, die daraus gebauten Zeilen gehen im RLS-Test per `json_populate_recordset` in `public.weather`, alle Grenzen halten
- Karte ohne Supabase geprüft: Zeilen über `__live.weatherRows` eingespielt, auf `/dev/live` Barcelona. "Zum Start" mit 14 °C überwiegend klar und, mit vorgestellter Uhr 40 min nach dem Start, "Wetter" mit 15 °C leichter Regen. Hell 375 px, dunkel 1280 px
- Nicht geprüft: Die Edge Function lief nie, weder Deno noch die Supabase CLI sind auf diesem Rechner. Ebenso fehlt eine Prüfung mit echten Zeilen aus dem Projekt

Für Dima, in dieser Reihenfolge (Keys und Dashboard nur du). Schritt 1 vor oder mit dem Merge: Sobald das Paket in `phase-2` ist, fragt jede Rennseite die Tabelle `weather` ab. Fehlt sie, bleibt die Karte nur leer, Fehler gibt es keinen sichtbaren, aber jeder Aufruf läuft ins Leere:
1. Migration `supabase/migrations/20261125000000_weather.sql` im SQL Editor ausführen, in einem leeren Tab wie bei den anderen (README). Die Tabellenrechte kommen über "Grant API access to new tables automatically"
2. Punkt pro Rennen setzen (Mitte der Streckengrenzen aus den Rennen-JSONs), im SQL-Editor:
   `update public.races set weather_lat = 41.3986, weather_lng = 2.1843 where slug = 'barcelona-2027';`
3. Für die Edge Function brauchst du einmal die Supabase CLI, weil die Funktion Code aus `supabase/functions/_shared/` mitnimmt: `brew install supabase/tap/supabase`, dann im Hauptordner `supabase login` und `supabase link --project-ref <projekt>`
4. Geheimnis erzeugen und setzen: `supabase secrets set WEATHER_CRON_SECRET=<zufällig, z. B. openssl rand -hex 24>`
5. Deploy ohne JWT-Prüfung, die Funktion prüft selbst das Geheimnis: `supabase functions deploy weather --no-verify-jwt`
6. Probe: `curl -s -H "x-cron-secret: <geheimnis>" https://<projekt>.supabase.co/functions/v1/weather`. Außerhalb des Fensters ist der Bericht leer, das ist richtig. Ohne Header kommt 403
7. Zeitplan alle 15 min (Erweiterungen `pg_cron` und `pg_net` im Dashboard einschalten, Geheimnis im Vault als `weather_cron_secret` ablegen), im SQL-Editor:
   ```
   select cron.schedule('weather', '*/15 * * * *', $$
     select net.http_get(
       url := 'https://<projekt>.supabase.co/functions/v1/weather',
       headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'weather_cron_secret'))
     ) $$);
   ```
8. Ab 12.03.2027 (zwei Tage vor Barcelona) füllt sich `weather`. Dann Sichtprüfung der Karte "Wetter am Start" auf `/barcelona-2027`


## Review
Review am 25.11. (Branch `claude/031-wetter-merge`, `claude/031-wetter-live` plus aktuelles `phase-2`):
- `phase-2` hereingeholt, einziger Konflikt war die Paketliste in `AGENTS.md`
- Geprüft: RLS ohne Schreib-Policy, Funktion nur mit `x-cron-secret`, Fenster und Grenzen der Werte. Keine Einwände
- Behoben: Der Kommentar zu `seek` stand nach dem Einbau über `weatherRows`
- `npm test` 421 grün, `npm run check` 0 Fehler, `npm run e2e` 9 grün
- Sichtprüfung auf `/barcelona-2027` mit Zeilen aus der Fixture, auf den 14.03.2027 verschoben und über `__live.weatherRows` eingespielt: "Zum Start 13 °C bedeckt", Handy 390 px hell und Desktop 1280 px dunkel, Quellenangabe mit "Modellwerte"
- Weiter offen: Die Edge Function lief noch nie. Nach dem Merge die Schritte 1 bis 7 oben, Schritt 1 vor oder mit dem Merge

Einspielen am 25.11. (Claude über die Supabase-Anbindung, Geheimnis von Dima):
- Schritte 1, 2 und 5: Migration `weather` (Inhalt gleich `20261125000000_weather.sql`), Punkt für Barcelona 41.3986/2.1843, Funktion `weather` v1 ohne JWT-Prüfung. Die Supabase CLI war dafür nicht nötig
- Schritt 4 ohne CLI: Dima hat das Geheimnis im Dashboard unter Edge Functions, Secrets (`WEATHER_CRON_SECRET`) und im Vault (`weather_cron_secret`) angelegt
- Schritt 7: `pg_cron` und `pg_net` eingeschaltet, Job `weather` alle 15 min. Beides nur im Projekt, nicht als Migration im Repo, weil PGlite in den Tests diese Erweiterungen nicht hat
- Probe: ohne Geheimnis 403, über `net.http_get` mit dem Geheimnis aus dem Vault 200 mit leerem Bericht (Barcelona liegt noch außerhalb des Fensters)
- Advisor: keine Meldung zu `weather`
- Live-Test 25.11., mit Dimas Zustimmung: Testrennen `zz-wettertest` mit Start in einer Stunde und dem Punkt von Barcelona angelegt, Funktion über `net.http_get` mit dem Geheimnis aus dem Vault aufgerufen. 96 Zeilen für den 25.11. von 0:00 bis 23:45 UTC, Modell `best_match`, keine Temperatur fehlt, zur Startzeit 12,2 °C, Code 0, Wind 27 km/h. Danach Testrennen gelöscht, die Wetterzeilen gingen mit (`on delete cascade`), `weather` wieder leer, in `races` nur Barcelona und Hamburg
- Offen: Ab 12.03.2027 `select count(*) from public.weather` für Barcelona prüfen, dann Sichtprüfung auf `/barcelona-2027`
