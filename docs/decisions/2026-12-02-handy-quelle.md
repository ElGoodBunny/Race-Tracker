# Handy als zweite Live-Quelle (Overland)

Datum: 2026-12-02, Paket 072

## Entscheidung
Fällt Garmin, LiveTrack oder unser Poller aus, liefert Dimas iPhone die Position. Sender ist die Open-Source-App **Overland** (aaronpk/Overland-iOS). Sie schickt Positionen in Paketen an die Edge Function `phone`, die schreibt nach `telemetry` mit `source = 'phone'`.

Die Seite folgt einer festen Rangfolge: `livetrack` vor `connectiq` vor `phone` vor `replay`. Eine Quelle gilt, solange ihre neueste Zeile höchstens `LIVE_DELAY_S + LIVE_STALE_S` (heute 90 s) alt ist, also im angezeigten Moment jünger als `LIVE_STALE_S`. Ist keine frisch, gilt wie bisher die Quelle der neuesten Zeile. Der Telemetrie-Status in den Einstellungen nennt dieselbe Quelle. Puls und Splits rechnen mit allen Quellen: Das Handy füllt dort nur Lücken der Uhr über 90 s (Paket 074).

## Warum
- **Keine Webseite als Sender.** iOS stoppt die Ortung im Browser, sobald der Bildschirm gesperrt ist.
- **Keine eigene App.** Dauerhaft installieren geht nur mit bezahltem Apple-Konto.
- **Overland** läuft im Hintergrund, schickt an einen frei wählbaren Endpunkt mit eigenem Token und puffert, wenn das Netz weg ist.
- **Feste Rangfolge statt neueste Zeile.** Schreiben Uhr und Handy gleichzeitig, sprang die Quelle bisher bei jeder Zeile. Die Uhr misst genauer, das Handy ist Ersatz.
- **Filter auf dem Server.** `telemetry` ist öffentlich lesbar. Was die Function nicht verwirft, sieht jeder. Der Browser filtert nichts nach.

## Was die Function verwirft
Immer mit Antwort `{"result":"ok"}`, sonst schickt die App die verworfenen Punkte endlos neu.

- vor dem gedrückten Start und nach dem Ziel (`actual_start`, `finished_at`)
- mehr als 7 h nach dem gedrückten Start, auch ohne Ziel
- ohne gedrückten Start alles, was mehr als 10 min vor oder mehr als 7 h nach `planned_start` liegt (seit dem 23.12.2026, vorher 10 min in beide Richtungen, siehe `2026-12-23-start-ohne-knopf.md`)
- ohne Start und ohne geplanten Start alles, ebenso bei einem Rennen ohne Streckenkopie in der Function
- weiter als 300 m von der Strecke
- mehr als 60 s in der Zukunft
- Genauigkeit über 100 m, ohne Angabe oder negativ (so meldet iOS eine ungültige Position)
- mehr als ein Punkt in 3 s (auch gegen schon gespeicherte Punkte)

**Folge:** Vergisst du den Start oder drückst ihn spät, gehen keine Punkte verloren. Die Seite rechnet bis dahin ab dem geplanten Start.

Vergisst du "Im Ziel", schließt das Fenster 7 h nach dem Start. Overland nach dem Lauf trotzdem stoppen, das schont den Akku.

## Einrichten
1. Token erzeugen, in deinem eigenen Terminal:
   ```bash
   openssl rand -hex 32
   ```
2. Secret setzen, ebenfalls in deinem Terminal:
   ```bash
   supabase secrets set PHONE_TOKEN=<token>
   ```
3. Function deployen mit `verify_jwt = false`. Overland schickt den eigenen Token als Bearer, das Supabase-Gateway würde ihn sonst als ungültiges JWT ablehnen. Der Token-Vergleich in der Function ersetzt diese Prüfung. Das macht der Lead nach dem Review.
4. Overland installieren. Ortung auf "Immer" stellen.
5. In Overland unter Settings:
   - Receiver Endpoint: `https://msgwsxheifvxxatepxeo.supabase.co/functions/v1/phone?race=barcelona-2027`
   - Access Token: der Token aus Schritt 1
   - Desired Accuracy: Best
   - Activity Type: Fitness
   - Pause Updates Automatically: aus
   - Min Time Between Points: 5 s
   - Locations per Batch: 20
   - Background Location Indicator: Always
6. Probe: mit gesetztem Start ein paar Minuten an der Strecke gehen, dann in den Einstellungen der Rennseite den Telemetrie-Status ansehen. Ohne Start und außerhalb der Zeit um das geplante Rennen kommt absichtlich nichts an.

## Wenn Overland nicht im App Store ist
OwnTracks im HTTP-Modus schickt ein Objekt pro Anfrage (`lat`, `lon`, `tst` in Unix-Sekunden). Dann nur `fromOverland` in `supabase/functions/_shared/phone.ts` gegen einen Parser für OwnTracks tauschen. Filter, Ausdünnen und Rangfolge bleiben.
