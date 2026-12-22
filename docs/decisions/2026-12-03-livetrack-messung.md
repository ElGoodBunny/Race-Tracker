# LiveTrack im echten Lauf gemessen, Uhr als Quelle (03.12.2026)

Roadmap Phase 2b, erster Punkt, Auftrag aus Paket 037. Gemessen hat Claude statt Gemini, bei einem Lauf in Köln, auf dem Mac im Browser und mit `curl`. Links, Session-IDs, Tokens, Geräte-IDs und Koordinaten stehen bewusst nicht hier.

## Ergebnis
**Ein Poller außerhalb der LiveTrack-Seite bekommt keine Daten.** Der Poller aus VISION 6 wird nicht gebaut. Live-Puls ist Pflicht (Video München), deshalb wird die Uhr selbst zur Quelle: ein Connect-IQ-Datenfeld (Paket 073). Das Handy mit Overland bleibt Ersatz für die Position (`docs/decisions/2026-12-02-handy-quelle.md`).

## Beobachtet
- **Link:** Die Connect-App teilt `https://gar.mn/<kurz>`. Der leitet per 301 auf `https://livetrack.garmin.com/session/<id>/token/<token>` weiter. `set_livetrack_link` nimmt nur `livetrack.garmin.com` an und würde den geteilten Link so ablehnen.
- **Schnittstellen, die die Seite aufruft:**
  - `GET /api/v2/sessions/<id>?token=<token>`: Start, Ende (`end`), Name, letzte Position, `sessionType`, `postTrackPointFrequency: 15`, `privacyLevels`
  - `GET /api/sessions/<id>/track-points/common?token=<token>&begin=<ISO-Zeit>`: Punkte ab `begin`
- **Abruf ohne die Seite:** Dieselben URLs mit `curl` vom Mac geben 403, auch mit Browser-Kennung. Ein `fetch` aus der Konsole der offenen Seite gibt ebenfalls 403. Die Seite schickt eigene Header mit, die nicht untersucht wurden. Wir bauen sie nicht nach: Das umgeht Garmins Sperre und kann jederzeit brechen.
- **Felder pro Punkt:** `dateTime`, `reportedTime`, `position` (lat/lon), `speed`, `speedMetersPerSec`, `altitude`, `heartRateBeatsPerMin`, `pointStatus` (`MOVING`/`STATIONARY`), `eventTypes`. Strecke und Kadenz kamen in den gelesenen Punkten nicht vor.
- **Sitzung umfasst mehr als das Rennen:** LiveTrack zeigte am Ende 8,98 km in 0:56:37. Gelaufen waren 7,01 km in 42:44. Der Rest war Zeit davor und danach, auch ein Teststart zehn Minuten vorher lief in derselben Sitzung.
- **Text auf der Seite:** "Sitzung abgeschlossen" stand im DOM, während die Werte noch live kamen.

## Nur eingeschränkt belegt
- **Takt und Verzögerung:** von Hand aus einem abgeschnittenen Antwortausschnitt gelesen, nur Punkte von etwa zehn Minuten vor dem Start. Dort ein Punkt alle 10 s, `reportedTime` 1 bis 12 s nach `dateTime`, Bündel etwa alle 15 s. Fest ist nur `postTrackPointFrequency: 15`.
- **`speed`:** vor dem Start Werte bis 14, passt eher zu km/h als zu m/s, trotz `speedMetersPerSec`. Ungeklärt.
- **`end` als Zeichen für "läuft":** Die Session-Antwort wurde nur nach dem Ziel gelesen. Annahme.
- **Ein Link für mehrere Aktivitäten:** gesehen ist eine durchgehende Sitzung von etwa einer Stunde. Spätere Aktivität am selben Tag nicht getestet.

## Was daraus folgt, unabhängig von der Quelle
- Rennstand nie aus Summen der Quelle übernehmen. Der Tracker wertet nur Punkte im Rennfenster aus und bestimmt die km über die Strecke (`src/lib/course.ts`).
- Das Alter des letzten Punkts entscheidet über "gemessen" oder "geschätzt", nicht ein Status-Text der Quelle.

## Warum ein Connect-IQ-Datenfeld
- **Garmin-APIs und Garmin-MCPs** liefern erst nach dem Sync: Health und Activity API ([Activity API](https://developer.garmin.com/gc-developer-program/activity-api/)), Community-MCPs auf Basis von `python-garminconnect` (z. B. [garmin_mcp](https://github.com/Taxuspt/garmin_mcp)).
- **Companion SDK** streamt live in eine Handy-App, braucht aber eine Partnerfreigabe von Garmin ([Health SDK](https://developer.garmin.com/health-sdk/overview/)).
- **Strava Beacon und Whoop** helfen nicht: Beacon ist wie LiveTrack ein Link zum Anschauen, die Strava-API liefert Läufe nach dem Upload. Whoop sendet Puls per Bluetooth, empfangen könnte ihn nur eine eigene iPhone-App.
- **Datenfeld:** Die Uhr ist eine Forerunner 970 mit API-Level 6.0 ([kompatible Geräte](https://developer.garmin.com/connect-iq/compatible-devices/)). `Toybox.Communications` ist für Datenfelder im Vordergrund ab API 5.0.0 freigegeben ([Communications](https://developer.garmin.com/connect-iq/api-docs/Toybox/Communications.html)). Das Datenfeld läuft im normalen Garmin-Laufprofil mit, Aufzeichnung und LiveTrack bleiben. Es sendet über die Connect-App auf dem iPhone, denselben Weg, den LiveTrack heute eine Stunde lang mit dem Handy in der Tasche genutzt hat. Keine zusätzliche App auf dem iPhone.
- **Offen bis zum Testlauf:** wie oft gesendet werden kann, ob es bei gesperrtem iPhone durchgeht, Akku, Einheit von `currentCadence` beim Laufen (Doku sagt "rpm").
